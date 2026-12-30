import { z } from "zod";

// The same rules the backend and Cognito enforce, so mistakes show before anything is sent
export const usernameRule = z
  .string()
  .regex(/^[A-Za-z0-9_]{3,20}$/, "Use 3 to 20 letters, numbers or underscores");
export const passwordRule = z.string().min(10, "Use at least 10 characters");
export const emailRule = z.email("Enter an email address, like name@example.com");
