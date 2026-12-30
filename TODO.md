# scoretrack backend to-do

## 1. Finish the Parameter Store change
- [x] Rotate the Meta app secret (it was pasted into a chat), then update the parameter
- [x] Delete `APP_SECRET`, `VERIFY_TOKEN` and `WHATSAPP_TOKEN` from `.env`

## 2. Reliability
- [x] CloudWatch alarm with an email when the dead letter queue is not empty
- [x] Set log retention on both Lambdas
- [x] Turn on point-in-time recovery for the scores table
- [x] Throw at synth time if `ALLOWED_NUMBERS` or `PHONE_NUMBER_ID` is missing
- [x] Rename the log message "could not parse message" to "could not process message"

## 3. Code quality
- [x] Unit tests for the three parsers (valid, invalid, edge cases)
- [x] Tests for the webhook signature check and duplicate handling
- [x] `typecheck` and `test` scripts in `package.json`
- [x] Type the webhook event instead of `any`
- [x] Tests for phone linking, user sign-up and every API route
- [ ] README: what it does, architecture diagram, how to deploy
- [x] GitHub Actions: typecheck, test and `cdk synth` on each push

## 4. New features needed before the front end
- [x] Users table (`userId` key, index on `phone`)
- [x] Cognito sign-up and sign-in
- [x] Link a phone number by sending a one-time code on WhatsApp
- [x] Replace `ALLOWED_NUMBERS` with the users table
- [x] Index on `gameKey` for leaderboards
- [x] Read API (never returns phone numbers)
- [x] Choose a unique username (`PUT /username`)

## 5. With the front end
- [ ] Allow the website to call the API (CORS): `localhost:3000` is allowed, the CloudFront address still needs adding
- [x] Sign-up form asks for a username and saves it after the email is confirmed
- [x] Website in `web/` (Next.js): sign up, log in, link phone, Today, Leaderboard, My scores, Account
- [x] Points leaderboard API (`GET /board`)
- [ ] Host the website on S3 and CloudFront (CDK)

## Later
- [ ] Read receipts: permanent System User token, check blue ticks, timeout on the `markRead` fetch
- [ ] Per-message confirmation (reaction or reply; check Meta pricing)
- [ ] WorDyl parser
- [x] Censorship on names and usernames nothing offensive as this will be on leaderboard (usernames are filtered; real names are never shown)
- [x] rate limiter on messages that can be sent via webhook (20 text messages per number per hour)

## Before going live
- [ ] Get a real phone number for the bot (still on Meta's test number)
- [ ] Wipe test scores and test accounts
- [ ] Remove the `adminUserPassword` sign-in flow, which is only there for terminal testing
- [ ] Remove `localhost:3000` from the API's CORS list, or give development its own stack
- [ ] Send Cognito emails through SES (the built-in sender has a low daily limit)
