"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Action } from "@/components/action";
import { Field, FormError } from "@/components/field";
import { authMessage, signIn } from "@/lib/auth";

const schema = z.object({
  identifier: z.string().trim().min(1, "Enter your username, email or phone number"),
  password: z.string().min(1, "Enter your password"),
});

export default function LogIn() {
  const router = useRouter();
  const client = useQueryClient();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { identifier: "", password: "" } });
  const logIn = useMutation({
    mutationFn: ({ identifier, password }: z.infer<typeof schema>) => signIn(identifier, password),
    onSuccess: () => {
      client.clear(); // nothing from the last person who used this browser
      router.replace("/");
    },
  });
  const { errors } = form.formState;

  return (
    <form noValidate onSubmit={form.handleSubmit((values) => logIn.mutate(values))} className="flex flex-col gap-4">
      <h2 className="text-[26px] font-extrabold">Log in</h2>
      <Field
        label="Username, email or phone number"
        autoComplete="username"
        autoCapitalize="none"
        hint="Phone numbers need the country code, like +44."
        error={errors.identifier?.message}
        {...form.register("identifier")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Action variant="link" asChild className="self-start text-sm">
        <Link href="/reset/">Forgot password?</Link>
      </Action>
      <FormError message={logIn.error ? authMessage(logIn.error) : undefined} />
      <Action type="submit" disabled={logIn.isPending}>
        Log in
      </Action>
      <Action variant="link" asChild>
        <Link href="/signup/">Create an account</Link>
      </Action>
    </form>
  );
}
