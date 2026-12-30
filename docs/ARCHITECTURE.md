# Scorebrew system architecture

How Scorebrew turns a WhatsApp message into a place on a leaderboard. For setup, see the [README](../README.md).

- [Goals and constraints](#goals-and-constraints)
- [System overview](#system-overview)
- [Components](#components)
- [Request flows](#request-flows)
- [Data model](#data-model)
- [API](#api)
- [Security](#security)
- [Reliability](#reliability)
- [Design decisions](#design-decisions)
- [Known limits](#known-limits)

## Goals and constraints

- **Cheap when idle.** Everything is pay-per-use, with no servers to keep running.
- **No app to install.** People already share results in WhatsApp, so that is the way in.
- **Untrusted input.** Anyone can text a phone number, and anyone can edit a share message before sending it.
- **A small concurrency budget.** The AWS account allows 10 Lambdas at once, shared by the bot and the website.

The whole system is one CDK stack, [`lib/infra-stack.ts`](../lib/infra-stack.ts).

## System overview

```mermaid
flowchart TB
    player(["Player"])
    whatsapp["WhatsApp Cloud API"]

    subgraph web ["Website"]
        cf["CloudFront"] --> s3[("S3<br/>static export")]
    end

    subgraph ingest ["Score ingestion"]
        webhook["Webhook Lambda<br/>Function URL"] --> queue[["Scores queue"]]
        queue --> parser["Parser Lambda"]
        queue -. "after 3 failures" .-> dlq[["Dead letter queue"]]
        dlq -.-> alarm["CloudWatch alarm<br/>and SNS email"]
    end

    subgraph accounts ["Accounts"]
        cognito["Cognito user pool"] --> pre["Pre sign-up Lambda"]
        cognito --> post["Post confirmation Lambda"]
    end

    subgraph backend ["Web API"]
        api["API Gateway HTTP API<br/>JWT authorizer"] --> handlers["API Lambdas"]
    end

    db[("DynamoDB")]

    player --> whatsapp
    whatsapp --> webhook
    player --> cf
    player --> cognito
    player --> api
    webhook --> db
    parser --> db
    parser --> cognito
    parser -. "read receipt" .-> whatsapp
    post --> db
    handlers --> db
    handlers --> cognito
```

## Components

| Component | What it does | Code |
|---|---|---|
| Webhook | Verifies Meta's signature, rate limits, queues text messages | [`lambda/webhook.ts`](../lambda/webhook.ts) |
| Parser | Links phones, validates results, saves scores | [`lambda/parser/`](../lambda/parser) |
| Game parsers | One per game: recognise the message and check it adds up | [`lambda/parser/games/`](../lambda/parser/games) |
| API handlers | One Lambda for each route | [`lambda/api/`](../lambda/api) |
| Sign-up triggers | Refuse duplicates, then create the user's row | [`pre-sign-up.ts`](../lambda/pre-sign-up.ts), [`post-confirmation.ts`](../lambda/post-confirmation.ts) |
| Website | Next.js, exported to static files | [`web/src/`](../web/src) |

A CloudFront function rewrites `/login/` to `/login/index.html`, because S3 only serves exact file names.

## Request flows

### A shared result

```mermaid
sequenceDiagram
    actor Player
    participant WA as WhatsApp
    participant Webhook
    participant Queue as SQS
    participant Parser
    participant DB as DynamoDB

    Player->>WA: shares a result
    WA->>Webhook: signed POST
    Webhook->>Webhook: check the HMAC signature
    Webhook->>DB: count the message against this number
    Webhook->>Queue: queue it
    Webhook-->>WA: 200
    Queue->>Parser: batch of up to 10
    Parser->>DB: find the account for this number
    Parser->>Parser: parse and validate
    Parser->>DB: save if not already saved
    Parser->>WA: mark as read
```

Messages that aren't game results, and results from unlinked numbers, are ignored. A message that looks like a result but fails its check ends up in the dead letter queue.

Each parser checks the message against itself:

| Game | Check |
|---|---|
| Wordle | rows are five squares, their count matches the score, and a solved grid ends all green |
| Connections | rows are four squares, a solved colour never returns, and the game actually finished |
| Krillion | seven answers whose emoji points add up to the stated score |

This catches mistakes and careless edits. It can't prove a result is genuine, since a share message is plain text.

### Signing up

```mermaid
sequenceDiagram
    actor Player
    participant Site
    participant Cognito
    participant API
    participant DB as DynamoDB

    Player->>Site: name, username, email, password
    Site->>Cognito: sign up
    Cognito->>Cognito: pre sign-up trigger checks email and username
    Cognito-->>Player: emails a code
    Player->>Site: code
    Site->>Cognito: confirm
    Cognito->>DB: post confirmation trigger creates the user
    Site->>API: PUT /username
    API->>Cognito: claim the username
    API->>DB: save the display name
```

Cognito's own username can never change, so it is a random ID. The chosen name is stored as `preferred_username`, which can.

### Linking a phone

```mermaid
sequenceDiagram
    actor Player
    participant Site
    participant API
    participant Parser
    participant Cognito
    participant DB as DynamoDB

    Site->>API: POST /link-code
    API->>DB: store a code for 10 minutes
    API-->>Site: LINK and an 8 character code
    Player->>Parser: sends it on WhatsApp (via webhook and queue)
    Parser->>DB: use up the code
    Parser->>Cognito: remove the number from any other account
    Parser->>Cognito: add it to this one, verified
    Parser->>DB: update the user rows
    Site->>API: GET /me every 5 seconds until linked
```

Sending the code proves who holds the phone, so the newest link wins.

### Deleting an account

```mermaid
sequenceDiagram
    actor Player
    participant Site
    participant Cognito
    participant API
    participant DB as DynamoDB

    Site->>Cognito: send a code to the account's email
    Cognito-->>Player: code
    Player->>Site: code
    Site->>API: DELETE /account
    API->>Cognito: verify the code
    API->>DB: delete scores, then the user row
    API->>Cognito: delete the login
```

The code is checked in the Lambda, not the browser, so it can't be skipped. The login is deleted last, so a failed deletion can be retried.

## Data model

DynamoDB, all on-demand. Cognito holds email addresses and passwords; DynamoDB never stores either.

| Table | Key | Index | Holds | Lifetime |
|---|---|---|---|---|
| Scores | `player` (user ID), `gameKey` (such as `wordle#2019`) | `game-index`: `gameKey`, `score` | score, grid, when it was sent | kept, point-in-time recovery |
| Users | `userId` | `phone-index`: `phone` | name, display name, phone, created date | kept, point-in-time recovery |
| Link codes | `code` | | user ID and Cognito username | valid for 10 minutes |
| Rate limit | `id` (number and hour) | | message count | expires after about 2 hours |

The scores key allows one result per player per puzzle. A conditional write refuses a second one, which also makes redelivered messages harmless.

### Points

| Game | Points for a day |
|---|---|
| Wordle | 100, 90, 75, 60, 45, 30 for one to six guesses; 10 if unsolved |
| Connections | 100, 80, 60, 40 for zero to three mistakes; 10 for four |
| Krillion | the score out of 700, divided by 7 |

Only a player's first result for each game on each day counts, so sending a backlog of old puzzles earns nothing extra. Days follow UK time and weeks start on Monday.

## API

Every route needs a Cognito access token. Who you are always comes from the token, never from the request.

| Route | Returns or does |
|---|---|
| `GET /me` | your name, username, and whether a phone is linked |
| `GET /scores` | your results |
| `GET /board?period=today\|week\|month\|all` | points by player, and today's results |
| `GET /leaderboard/{game}/{puzzle}` | the top 50 for one puzzle (not yet used by the site) |
| `POST /link-code` | a one-time code to link a phone |
| `PUT /username` | changes your username |
| `DELETE /account` | deletes your account, given the emailed code |

The webhook is separate: a Lambda Function URL that Meta calls, protected by its signature.

No response includes a phone number or another player's user ID.

## Security

- **Webhook:** requests are rejected unless the HMAC-SHA256 signature matches, compared in constant time.
- **Secrets:** Meta's secrets are encrypted in Parameter Store and read at run time.
- **Input:** message length is checked before parsing and the puzzle number after it, and the typed text never reaches the database.
- **Abuse:** 20 messages per number per hour, and the API is throttled to 10 requests a second, with bursts of 20.
- **Usernames:** 3 to 20 letters, numbers or underscores, with a profanity filter.
- **Least privilege:** each Lambda can reach only the tables it needs, and only the Cognito actions it calls.
- **Website:** the S3 bucket is private and reachable only through CloudFront, over HTTPS.

## Reliability

- A failed message is retried alone, without repeating the rest of its batch.
- After three attempts it moves to a dead letter queue, kept for 7 days, and an alarm sends an email.
- If the rate limit counter itself fails, the message is let through rather than lost.
- A failed read receipt never fails the message, since the score is already saved.
- Logs are kept for one month.

## Design decisions

| Decision | Reason | Cost |
|---|---|---|
| A queue between webhook and parser | Meta gets a quick reply, and failures can be retried | results appear a moment later |
| Parser limited to 2 at a time | leaves concurrency for the website | slower through a burst |
| Static site on S3 | nothing to run, and very cheap | no server rendering |
| Accounts linked by WhatsApp code | proves ownership of the number without paying for SMS | one extra step at sign-up |
| Cognito for accounts | password storage and email codes aren't built by hand | its rules shape the sign-up flow |
| Points worked out when read | scoring rules can change without rewriting data | every request reads all scores |

## Known limits

- **The points board scans the whole scores table.** This is fine for a group of friends. A date index or stored totals would come first if it grew.
- **The bot uses Meta's test number**, which only works with a few registered phones.
- **Cognito's built-in email** has a low daily limit. Amazon SES would replace it.
- **Two people signing up at once** can pick the same username. The second is asked to choose again.
- **Changes made in the AWS console** to Cognito users aren't copied to DynamoDB.
- **Adding a game** means a new parser plus updates to the points rules and website.
