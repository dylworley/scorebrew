# Scorebrew

Send your Wordle, Connections or Krillion result to a WhatsApp number and see how your friends did on a shared leaderboard.

Group chats fill up with coloured squares and nobody keeps score. Scorebrew reads each shared result, checks that it adds up, and ranks everyone by day, week, month and all time. It runs serverless on AWS with a Next.js website.

[![CI](https://github.com/dylworley/scoretrack/actions/workflows/ci.yml/badge.svg)](https://github.com/dylworley/scoretrack/actions/workflows/ci.yml)

**Live site:** [scorebrew.dylworley.com](https://scorebrew.dylworley.com). The bot is still on Meta's test number, so new visitors can't link their phone yet. To look around, [run the demo](#try-it-without-aws).

<p align="center">
  <img src="docs/screenshots/today.jpg" width="250" alt="Today screen: your Wordle, Connections and Krillion results above today's points table">
  <img src="docs/screenshots/leaderboard.jpg" width="250" alt="Weekly leaderboard with points for each game and an overall total">
  <img src="docs/screenshots/link-phone.jpg" width="250" alt="Link your phone screen in dark mode, showing a one-time code to send on WhatsApp">
</p>

## What it does

- **Reads share messages** as they come, with no typing or forms.
- **Rejects results that don't add up**, such as a grid that disagrees with its score.
- **Links a phone to an account** with a one-time code sent over WhatsApp.
- **Ranks players** on points, with only the first result per game per day counting.
- **Keeps accounts unique** by email, username and phone number.
- **Deletes an account** and its data after an emailed code.
- Works on phone and desktop, in light and dark.

## How it works

```mermaid
flowchart LR
    player(["Player"])
    player -- shares a result --> whatsapp["WhatsApp Cloud API"]
    whatsapp -- signed webhook --> webhook["Webhook Lambda"]
    webhook --> queue[["SQS queue"]]
    queue --> parser["Parser Lambda"]
    parser --> db[("DynamoDB")]
    player -- uses --> site["CloudFront and S3<br/>Next.js site"]
    player -- signs in --> cognito["Cognito"]
    player -- requests with a token --> api["API Gateway<br/>and Lambdas"]
    api --> db
```

The webhook does as little as possible (check the signature, apply a rate limit, queue the message) so that Meta gets an answer quickly. Parsing happens behind the queue, where a failure can be retried without losing the message.

The full design, with data model, request flows and trade-offs, is in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

**Built with:** TypeScript, AWS CDK, Lambda, API Gateway, SQS, DynamoDB, Cognito, S3, CloudFront, Next.js, Tailwind CSS, Vitest and GitHub Actions.

## Try it without AWS

You need [Node.js](https://nodejs.org) 24 or later and [pnpm](https://pnpm.io).

```bash
git clone https://github.com/dylworley/scoretrack.git
cd scoretrack
pnpm install
pnpm --filter web demo
```

Open http://localhost:3000. The demo uses made-up data and never talks to AWS.

## Deploy your own

You also need an AWS account with the [AWS CLI](https://aws.amazon.com/cli/) signed in, and a [Meta developer app](https://developers.facebook.com/) with WhatsApp added. Run everything from the repository root.

### 1. Store the WhatsApp secrets

They go in Parameter Store, in the region you will deploy to. Replace each placeholder.

```bash
aws ssm put-parameter --type SecureString --name /scoretrack/app-secret --value 'YOUR_APP_SECRET'
aws ssm put-parameter --type SecureString --name /scoretrack/verify-token --value 'ANY_PHRASE_YOU_CHOOSE'
aws ssm put-parameter --type SecureString --name /scoretrack/whatsapp-token --value 'YOUR_ACCESS_TOKEN'
```

### 2. Create `.env`

```bash
PHONE_NUMBER_ID=your_whatsapp_phone_number_id
ALERT_EMAIL=you@example.com
```

### 3. Deploy the back end

```bash
pnpm cdk bootstrap   # once per account and region
pnpm cdk deploy
```

Note the outputs. Then confirm the alert subscription that AWS emails to you.

### 4. Build and deploy the website

Copy `web/.env.example` to `web/.env.local` and fill it in from the outputs. Then:

```bash
pnpm --filter web build
pnpm cdk deploy
```

The `SiteUrl` output is your site.

### 5. Connect WhatsApp

In the Meta app's WhatsApp configuration, set the callback URL to the `WebhookUrl` output and the verify token to the phrase from step 1. Subscribe to the `messages` field.

### Configuration

| Setting | File | Required | Purpose |
|---|---|---|---|
| `PHONE_NUMBER_ID` | `.env` | yes | Meta's ID for the bot's number |
| `ALERT_EMAIL` | `.env` | yes | Told when a message can't be processed |
| `MAIL_DOMAIN` | `.env` | no | Domain verified in Amazon SES, to send branded emails from |
| `SITE_DOMAIN` | `.env` | no | Your own domain for the site |
| `SITE_CERT_ARN` | `.env` | with `SITE_DOMAIN` | Certificate for that domain, issued in `us-east-1` |
| `NEXT_PUBLIC_API_URL` | `web/.env.local` | yes | `ApiUrl` output |
| `NEXT_PUBLIC_USER_POOL_ID` | `web/.env.local` | yes | `UserPoolId` output |
| `NEXT_PUBLIC_USER_POOL_CLIENT_ID` | `web/.env.local` | yes | `UserPoolClientId` output |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | `web/.env.local` | no | The bot's number, for the "Open WhatsApp" button |

For a custom domain, also point a CNAME record for it at the CloudFront address.

`pnpm cdk destroy` keeps the user pool, users table and scores table, so that accounts and history aren't lost by accident.

## Development

```bash
pnpm typecheck && pnpm test                # back end
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web test
pnpm --filter web build
```

GitHub Actions runs these, plus `cdk synth`, on every push and pull request.

```
bin/, lib/     CDK app and stack
lambda/        webhook, parser, API handlers and sign-up triggers
tests/         back-end tests
web/           Next.js website, with its own tests
docs/          architecture and screenshots
```

## Acknowledgements

The colours and letter-tile style are inspired by [daily-games-scoreboard](https://github.com/M4TT156/daily-games-scoreboard).

Scorebrew isn't affiliated with The New York Times, the makers of Wordle and Connections, or with Krillion.
