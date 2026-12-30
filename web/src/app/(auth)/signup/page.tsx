"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Action } from "@/components/action";
import { Field, FormError } from "@/components/field";
import { authMessage, signUp } from "@/lib/auth";
import { emailRule, passwordRule, signUpRefusal, usernameRule } from "@/lib/rules";

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100, "That name is too long"),
  username: usernameRule,
  email: emailRule,
  password: passwordRule,
});

export default function SignUp() {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: "", username: "", email: "", password: "" },
  });
  const create = useMutation({
    mutationFn: signUp,
    onSuccess: () => router.push("/confirm/"),
    onError: (error) => {
      const refusal = signUpRefusal(error);
      if (refusal) form.setError(refusal.field, { message: refusal.message }, { shouldFocus: true });
    },
  });
  const { errors } = form.formState;
  const otherError = create.error && !signUpRefusal(create.error) ? create.error : null;

  return (
    <form noValidate onSubmit={form.handleSubmit((values) => create.mutate(values))} className="flex flex-col gap-4">
      <h2 className="text-[26px] font-extrabold">Create your account</h2>
      <Field label="Name" autoComplete="name" hint="Only you see this." error={errors.name?.message} {...form.register("name")} />
      <Field
        label="Username"
        autoComplete="username"
        autoCapitalize="none"
        hint="Shown on the leaderboard. You can change it."
        error={errors.username?.message}
        {...form.register("username")}
      />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        hint="We send a code to confirm it."
        error={errors.email?.message}
        {...form.register("email")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters."
        error={errors.password?.message}
        {...form.register("password")}
      />
      <FormError message={otherError ? authMessage(otherError) : undefined} />
      <Action type="submit" disabled={create.isPending}>
        Create account
      </Action>
      <Action variant="link" asChild>
        <Link href="/login/">I already have an account</Link>
      </Action>
    </form>
  );
}
