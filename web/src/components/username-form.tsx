"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Action } from "./action";
import { Field } from "./field";
import { api } from "@/lib/api";
import { forgetWantedUsername, wantedUsername } from "@/lib/auth";
import { usernameRule } from "@/lib/rules";

const schema = z.object({ username: usernameRule });

/** Saves the name picked at sign up, or asks again if it was taken */
export function UsernameForm({ onSaved }: { onSaved?: () => void }) {
  const client = useQueryClient();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { username: "" } });
  const save = useMutation({
    mutationFn: api.setUsername,
    onSuccess: async () => {
      forgetWantedUsername();
      await client.invalidateQueries();
      onSaved?.();
    },
  });

  // Only on first sign in: try the name from the sign up form
  const tried = useRef(false);
  const { mutate } = save;
  const { setValue } = form;
  useEffect(() => {
    const wanted = wantedUsername();
    if (tried.current || onSaved || !wanted) return;
    tried.current = true;
    setValue("username", wanted);
    mutate(wanted);
  }, [mutate, setValue, onSaved]);

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(({ username }) => save.mutate(username))}
      className="mx-auto flex w-full max-w-sm flex-col gap-4 py-8"
    >
      <h1 className="text-[26px] font-extrabold">Choose a username</h1>
      <Field
        label="Username"
        autoComplete="username"
        autoCapitalize="none"
        hint="Shown on the leaderboard. You can change it."
        error={form.formState.errors.username?.message ?? save.error?.message}
        {...form.register("username")}
      />
      <Action type="submit" disabled={save.isPending}>
        Save username
      </Action>
    </form>
  );
}
