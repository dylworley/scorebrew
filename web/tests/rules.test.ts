import { describe, expect, it } from "vitest";
import { signUpRefusal } from "../src/lib/rules";

// How Cognito reports an error thrown by the pre sign up function
const refused = (code: string) => new Error(`PreSignUp failed with error ${code}.`);

describe("signUpRefusal", () => {
  it.each([
    ["EMAIL_TAKEN", "email"],
    ["USERNAME_TAKEN", "username"],
    ["USERNAME_NOT_ALLOWED", "username"],
  ])("puts %s under the %s box", (code, field) => {
    expect(signUpRefusal(refused(code))?.field).toBe(field);
  });

  it("leaves other errors alone", () => {
    expect(signUpRefusal(new Error("Network error"))).toBeUndefined();
  });
});
