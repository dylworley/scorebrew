import { z } from "zod";

// The same rules the backend and Cognito enforce, so mistakes show before anything is sent
export const usernameRule = z
  .string()
  .regex(/^[A-Za-z0-9_]{3,20}$/, "Use 3 to 20 letters, numbers or underscores");
export const passwordRule = z.string().min(10, "Use at least 10 characters");
export const emailRule = z.email("Enter an email address, like name@example.com");

// Why the back end turned a sign up down, and which box to say it under
const REFUSALS = {
  EMAIL_TAKEN: { field: "email", message: "That email already has an account. Log in instead." },
  USERNAME_TAKEN: { field: "username", message: "That username is taken. Try another." },
  USERNAME_NOT_ALLOWED: { field: "username", message: "Please choose a different username" },
} as const;

/** Cognito wraps the back end's word in its own sentence, so look for it inside */
export const signUpRefusal = (error: unknown) =>
  Object.entries(REFUSALS).find(([code]) => (error as Error).message?.includes(code))?.[1];
