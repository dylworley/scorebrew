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
- [ ] README: what it does, architecture diagram, how to deploy
- [x] GitHub Actions: typecheck, test and `cdk synth` on each push

## 4. New features needed before the front end
- [ ] Users table (`userId` key, index on `phone`)
- [ ] Cognito sign-up and sign-in
- [ ] Link a phone number by sending a one-time code on WhatsApp
- [ ] Replace `ALLOWED_NUMBERS` with the users table
- [ ] Index on `gameKey` for leaderboards
- [ ] Read API (never returns phone numbers)

## Later
- [ ] Read receipts: permanent System User token, check blue ticks, timeout on the `markRead` fetch
- [ ] Per-message confirmation (reaction or reply; check Meta pricing)
- [ ] WorDyl parser
- [ ] Censorship on names and usernames nothing offensive as this will be on leaderboard
- [ ] rate limiter on messages that can be sent via webhook
