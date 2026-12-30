"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useState, type FormEvent, type ReactNode } from "react";
import { Action } from "@/components/action";
import { CodeInput } from "@/components/code-input";
import { Field, FormError } from "@/components/field";
import { Segmented } from "@/components/segmented";
import { UsernameForm } from "@/components/username-form";
import { api } from "@/lib/api";
import { authMessage, changeEmail, confirmNewEmail, currentEmail, sendDeleteCode, signOut } from "@/lib/auth";
import { useMe } from "@/lib/queries";
import { emailRule } from "@/lib/rules";

const THEMES = [["light", "Light"], ["dark", "Dark"]] as const;

function Detail({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-4">
      <div className="min-w-0">
        <dt className="text-[13px] text-soft">{label}</dt>
        <dd className="font-semibold break-words">{value}</dd>
      </div>
      <dd className="ml-auto shrink-0">{children}</dd>
    </div>
  );
}

/** The new address only takes over once the code sent to it is typed in */
function EmailForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const send = useMutation({ mutationFn: changeEmail });
  const confirm = useMutation({ mutationFn: confirmNewEmail, onSuccess: onDone });
  const error = send.error ?? confirm.error;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!send.isSuccess) {
      if (emailRule.safeParse(email).success) send.mutate(email);
    } else if (code.length === 6) confirm.mutate(code);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {!send.isSuccess ? (
        <Field label="New email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      ) : (
        <>
          <p className="text-soft">Enter the 6-digit code we sent to {email}.</p>
          <CodeInput label="6-digit code" value={code} onChange={setCode} />
        </>
      )}
      <FormError message={error ? authMessage(error) : undefined} />
      <Action type="submit" disabled={send.isPending || confirm.isPending}>
        {send.isSuccess ? "Confirm email" : "Email me a code"}
      </Action>
      <Action variant="link" onClick={onDone}>
        Cancel
      </Action>
    </form>
  );
}

/** Needs a code from the account's email, so an unlocked phone or laptop isn't enough */
function DeleteAccount({ email, onCancel }: { email: string; onCancel: () => void }) {
  const [code, setCode] = useState("");
  const send = useMutation({ mutationFn: sendDeleteCode });
  const remove = useMutation({
    mutationFn: async (code: string) => {
      await api.deleteAccount(code);
      await signOut().catch(() => {}); // the account is gone; this only clears the browser
    },
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign("/signup/"),
  });
  const error = send.error ?? remove.error;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!send.isSuccess) send.mutate();
    else if (code.length === 6) remove.mutate(code);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4 rounded-xl border-[1.5px] border-destructive p-4">
      <h2 className="text-lg font-extrabold">Delete your account?</h2>
      <p>This removes your login, your scores and your linked number. It can&apos;t be undone.</p>
      {send.isSuccess && (
        <>
          <p className="text-soft">Enter the 6-digit code we sent to {email}.</p>
          <CodeInput label="6-digit code" value={code} onChange={setCode} />
        </>
      )}
      <FormError message={error ? authMessage(error) : undefined} />
      <Action
        type="submit"
        variant="outline"
        className="border-destructive text-destructive"
        disabled={send.isPending || remove.isPending || (send.isSuccess && code.length < 6)}
      >
        {send.isSuccess ? "Delete my account" : "Email me a code"}
      </Action>
      <Action variant="link" onClick={onCancel}>
        Keep my account
      </Action>
    </form>
  );
}

export default function Account() {
  const me = useMe();
  const email = useQuery({ queryKey: ["email"], queryFn: currentEmail });
  const { resolvedTheme, setTheme } = useTheme();
  const [editing, setEditing] = useState<"username" | "email" | "delete" | null>(null);
  const logOut = useMutation({
    mutationFn: signOut,
    // A full page load, so nothing of this account is left in memory
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign("/login/"),
  });

  const change = "min-h-11 px-4 text-sm";

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-6">
      <h1 className="text-[26px] leading-tight font-extrabold md:text-4xl">Account</h1>

      <dl>
        <Detail label="Username" value={me.data?.username ?? ""}>
          <Action variant="outline" className={change} onClick={() => setEditing("username")}>
            Change
          </Action>
        </Detail>
        <Detail label="Email" value={email.data ?? ""}>
          <Action variant="outline" className={change} onClick={() => setEditing("email")}>
            Change
          </Action>
        </Detail>
        <Detail label="Phone" value={me.data?.phoneLinked ? "Linked on WhatsApp" : "Not linked"}>
          <Action variant="outline" asChild className={change}>
            <Link href="/link/">{me.data?.phoneLinked ? "Change number" : "Link phone"}</Link>
          </Action>
        </Detail>
      </dl>

      {editing === "username" && <UsernameForm onSaved={() => setEditing(null)} />}
      {editing === "email" && (
        <EmailForm
          onDone={() => {
            setEditing(null);
            email.refetch();
          }}
        />
      )}

      <div className="flex flex-col items-start gap-2.5">
        <h2 className="font-semibold">Appearance</h2>
        <Segmented label="Appearance" value={(resolvedTheme ?? "light") as "light" | "dark"} options={THEMES} onChange={setTheme} />
      </div>

      {editing === "delete" ? (
        <DeleteAccount email={email.data ?? ""} onCancel={() => setEditing(null)} />
      ) : (
        <div className="flex flex-wrap gap-x-8">
          <Action variant="link" onClick={() => logOut.mutate()} disabled={logOut.isPending}>
            Log out
          </Action>
          <Action variant="link" className="text-destructive" onClick={() => setEditing("delete")}>
            Delete account
          </Action>
        </div>
      )}
    </div>
  );
}
