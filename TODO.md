# scoretrack backend to-do

## 1. Finish the Parameter Store change
- [x] Rotate the Meta app secret (it was pasted into a chat), then update the parameter
- [x] Delete `APP_SECRET`, `VERIFY_TOKEN` and `WHATSAPP_TOKEN` from `.env`

## 2. Reliability
- [x] CloudWatch alarm with an email when the dead letter queue is not empty
- [ ] Set log retention on both Lambdas
- [ ] Turn on point-in-time recovery for the scores table
- [ ] Throw at synth time if `ALLOWED_NUMBERS` or `PHONE_NUMBER_ID` is missing
- [ ] Rename the log message "could not parse message" to "could not process message"

## 3. Code quality
- [ ] Unit tests for the three parsers (valid, invalid, edge cases)
- [ ] Tests for the webhook signature check and duplicate handling
- [ ] `typecheck` and `test` scripts in `package.json`
- [ ] Type the webhook event instead of `any`
- [ ] README: what it does, architecture diagram, how to deploy
- [ ] GitHub Actions: typecheck, test and `cdk synth` on each push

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
