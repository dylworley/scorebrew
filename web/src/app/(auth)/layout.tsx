"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LogoStacked } from "@/components/logo";
import { useSession } from "@/components/use-session";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  // Someone already logged in has no use for these pages
  useEffect(() => {
    if (session === "in") router.replace("/");
  }, [session, router]);

  return (
    <main className="flex min-h-dvh flex-col items-center gap-7 px-5 py-8 lg:flex-row lg:justify-center lg:gap-30 lg:p-12">
      <div className="flex flex-col items-center gap-5">
        <LogoStacked />
        <p className="max-w-[34ch] text-center text-lg leading-normal text-soft">
          See how your friends did on today&apos;s Wordle, Connections and Krillion.
        </p>
      </div>
      <div className="flex w-full max-w-[380px] flex-col gap-4">
        {children}
        <p className="text-center text-xs text-soft">Not affiliated with the makers of Wordle, Connections or Krillion.</p>
      </div>
    </main>
  );
}
