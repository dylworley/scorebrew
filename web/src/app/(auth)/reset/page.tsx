"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Action } from "@/components/action";
import { CodeInput } from "@/components/code-input";
import { Field, FormError } from "@/components/field";
import { authMessage, requestPasswordReset, resetPassword } from "@/lib/auth";
import { passwordRule } from "@/lib/rules";

export default function Reset() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  const request = useMutation({ mutationFn: requestPasswordReset });
  const reset = useMutation({
    mutationFn: () => resetPassword(identifier, code, password),
    onSuccess: () => router.replace("/login/"),
  });
  const error = request.error ?? reset.error;
  const passwordProblem = password && !passwordRule.safeParse(password).success ? "Use at least 10 characters" : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!request.isSuccess) {
      if (identifier.trim()) request.mutate(identifier);
    } else if (code.length === 6 && passwordRule.safeParse(password).success) {
      reset.mutate();
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <h2 className="text-[26px] font-extrabold">Reset your password</h2>
      {!request.isSuccess ? (
        <>
          <Field
            label="Username, email or phone number"
            autoComplete="username"
            autoCapitalize="none"
            hint="We email a code to the address on your account."
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
          />
          <FormError message={error ? authMessage(error) : undefined} />
          <Action type="submit" disabled={request.isPending}>
            Email me a code
          </Action>
        </>
      ) : (
        <>
          <p className="text-soft">If that account exists, a 6-digit code is in its inbox.</p>
          <CodeInput label="6-digit code" value={code} onChange={setCode} />
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters."
            error={passwordProblem}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <FormError message={error ? authMessage(error) : undefined} />
          <Action type="submit" disabled={reset.isPending}>
            Save new password
          </Action>
        </>
      )}
      <Action variant="link" asChild>
        <Link href="/login/">Back to log in</Link>
      </Action>
    </form>
  );
}
