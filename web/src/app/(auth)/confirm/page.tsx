"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Action } from "@/components/action";
import { CodeInput } from "@/components/code-input";
import { FormError } from "@/components/field";
import { authMessage, confirmSignUp, pendingSignUp, resendSignUpCode } from "@/lib/auth";

const noChanges = () => () => {};

export default function Confirm() {
  const router = useRouter();
  const client = useQueryClient();
  const [code, setCode] = useState("");
  // Only the browser knows the address, so the prerendered page starts without it
  const email = useSyncExternalStore(noChanges, () => pendingSignUp()?.email ?? "", () => "");

  useEffect(() => {
    if (!pendingSignUp()) router.replace("/signup/"); // nothing is waiting to be confirmed
  }, [router]);

  const confirm = useMutation({
    mutationFn: confirmSignUp,
    onSuccess: (loggedIn) => {
      client.clear();
      router.replace(loggedIn ? "/link/" : "/login/");
    },
  });
  const resend = useMutation({ mutationFn: resendSignUpCode });
  const error = confirm.error ?? resend.error;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === 6) confirm.mutate(code);
      }}
      className="flex flex-col items-center gap-5 text-center"
    >
      <h2 className="text-[26px] font-extrabold">Check your email</h2>
      <p className="text-lg text-soft">Enter the 6-digit code we sent to {email}.</p>
      <CodeInput label="6-digit code" value={code} onChange={setCode} />
      <FormError message={error ? authMessage(error) : undefined} />
      <Action type="submit" disabled={code.length < 6 || confirm.isPending}>
        Confirm email
      </Action>
      <Action variant="link" onClick={() => resend.mutate()} disabled={resend.isPending}>
        {resend.isSuccess ? "New code sent" : "Send a new code"}
      </Action>
      <Action variant="link" asChild>
        <Link href="/signup/">Use a different email</Link>
      </Action>
    </form>
  );
}
