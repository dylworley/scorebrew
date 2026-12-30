import { Amplify } from "aws-amplify";
import * as cognito from "aws-amplify/auth";
import { config } from "./config";
import { normaliseIdentifier } from "./identifier";

if (!config.demo) {
  Amplify.configure({
    Auth: { Cognito: { userPoolId: config.userPoolId, userPoolClientId: config.userPoolClientId } },
  });
}

// Remembered between signing up and confirming the email, even if the page reloads
const PENDING = "scorebrew.pending";
const WANTED = "scorebrew.username";

export type Pending = { id: string; email: string };

export const pendingSignUp = (): Pending | null => JSON.parse(localStorage.getItem(PENDING) ?? "null");
export const wantedUsername = () => localStorage.getItem(WANTED);
export const forgetWantedUsername = () => localStorage.removeItem(WANTED);

export async function signedIn() {
  if (config.demo) return localStorage.getItem("scorebrew.demoSignedOut") !== "1";
  try {
    await cognito.getCurrentUser();
    return true;
  } catch {
    return false;
  }
}

/** Sent with every API call. Amplify swaps it for a fresh one when it runs out */
export async function accessToken() {
  const { tokens } = await cognito.fetchAuthSession();
  if (!tokens) throw new Error("Not signed in");
  return tokens.accessToken.toString();
}

export async function signUp(input: { name: string; username: string; email: string; password: string }) {
  // Cognito's own username can never change, so it gets a random one.
  // The name people choose is saved afterwards, and can be changed
  const id = crypto.randomUUID();
  if (!config.demo) {
    await cognito.signUp({
      username: id,
      password: input.password,
      options: {
        userAttributes: { email: input.email, name: input.name },
        // Not saved yet; sent so a taken username is refused now rather than later
        clientMetadata: { username: input.username },
        autoSignIn: true,
      },
    });
  }
  localStorage.setItem(PENDING, JSON.stringify({ id, email: input.email } satisfies Pending));
  localStorage.setItem(WANTED, input.username);
}

/** Returns true if the person is now logged in, false if they still need to */
export async function confirmSignUp(code: string) {
  const pending = pendingSignUp();
  if (!pending) throw new Error("Start again from the sign up page");
  if (!config.demo) await cognito.confirmSignUp({ username: pending.id, confirmationCode: code });
  localStorage.removeItem(PENDING);
  if (config.demo) return true;
  try {
    const result = await cognito.autoSignIn();
    return result.isSignedIn;
  } catch {
    return false; // the page was reloaded, so there is nothing to sign in with
  }
}

export async function resendSignUpCode() {
  const pending = pendingSignUp();
  if (pending && !config.demo) await cognito.resendSignUpCode({ username: pending.id });
}

export async function signIn(identifier: string, password: string) {
  if (config.demo) return localStorage.removeItem("scorebrew.demoSignedOut");
  const result = await cognito.signIn({ username: normaliseIdentifier(identifier), password });
  if (!result.isSignedIn) throw new Error("This account needs a step the website can't do yet");
}

export async function signOut() {
  localStorage.removeItem(WANTED);
  if (config.demo) return localStorage.setItem("scorebrew.demoSignedOut", "1");
  await cognito.signOut();
}

export async function requestPasswordReset(identifier: string) {
  if (!config.demo) await cognito.resetPassword({ username: normaliseIdentifier(identifier) });
}

export async function resetPassword(identifier: string, code: string, password: string) {
  if (config.demo) return;
  await cognito.confirmResetPassword({
    username: normaliseIdentifier(identifier),
    confirmationCode: code,
    newPassword: password,
  });
}

export async function currentEmail() {
  if (config.demo) return "ava@example.com";
  return (await cognito.fetchUserAttributes()).email ?? "";
}

/** The old address keeps working until the new one is confirmed with a code */
export async function changeEmail(email: string) {
  if (!config.demo) await cognito.updateUserAttributes({ userAttributes: { email } });
}

export async function confirmNewEmail(code: string) {
  if (!config.demo) await cognito.confirmUserAttribute({ userAttributeKey: "email", confirmationCode: code });
}

/** Emails a 6-digit code, which the back end checks before deleting the account */
export async function sendDeleteCode() {
  if (!config.demo) await cognito.sendUserAttributeVerificationCode({ userAttributeKey: "email" });
}

// Cognito's error names, in words that say what to do
const MESSAGES: Record<string, string> = {
  NotAuthorizedException: "Those details don't match. Check them and try again, or reset your password.",
  UserNotFoundException: "Those details don't match. Check them and try again, or reset your password.",
  UserNotConfirmedException: "Confirm your email before logging in.",
  CodeMismatchException: "That code isn't right. Check the email and try again.",
  ExpiredCodeException: "That code has expired. Ask for a new one.",
  AliasExistsException: "That email is already used by another account.",
  LimitExceededException: "Too many tries. Wait a few minutes, then try again.",
  TooManyRequestsException: "Too many tries. Wait a few minutes, then try again.",
};

export const authMessage = (error: unknown) => {
  const { name, message } = error as Error;
  return MESSAGES[name] ?? message ?? "Something went wrong. Try again.";
};
