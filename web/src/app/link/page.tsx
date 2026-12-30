"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Action } from "@/components/action";
import { LoadState } from "@/components/load-state";
import { RequireSignIn } from "@/components/require-sign-in";
import { Tile } from "@/components/tile";
import { api } from "@/lib/api";
import { config } from "@/lib/config";

const LIFETIME = 10 * 60 * 1000; // the backend drops a code after 10 minutes

function LinkPhone() {
  const router = useRouter();
  const code = useQuery({
    queryKey: ["link-code"],
    queryFn: api.linkCode,
    staleTime: Infinity,
    gcTime: 0, // a fresh code every visit
  });

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = code.data ? Math.max(0, code.dataUpdatedAt + LIFETIME - now) : LIFETIME;

  // Watch for the first link, and move on by itself once the message arrives
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, refetchInterval: left > 0 ? 5000 : false });
  const linkedAtStart = useRef(me.data?.phoneLinked);
  useEffect(() => {
    if (linkedAtStart.current === false && me.data?.phoneLinked) router.replace("/");
  }, [me.data?.phoneLinked, router]);

  const [copied, setCopied] = useState(false);
  const message = code.data?.message ?? "";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-8 text-center">
      <h1 className="text-[26px] font-extrabold md:text-4xl">Link your phone</h1>
      <p className="max-w-[36ch] text-lg text-soft">
        Scorebrew collects your scores from WhatsApp. Send us this message once, from the phone you share results
        with, so we know they&apos;re yours.
      </p>

      {!code.data ? (
        <LoadState error={code.error} retry={code.refetch} />
      ) : left > 0 ? (
        <>
          <Tile tone="lilac" className="w-full max-w-sm rounded-2xl px-4 py-6 text-[28px] tracking-wide whitespace-nowrap md:text-4xl">
            {message}
          </Tile>
          <div className="flex flex-wrap justify-center gap-3">
            {config.whatsappNumber && (
              <Action asChild>
                <a href={`https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                  Open WhatsApp
                </a>
              </Action>
            )}
            <Action
              variant="outline"
              onClick={() => navigator.clipboard.writeText(message).then(() => setCopied(true))}
            >
              {copied ? "Message copied" : "Copy message"}
            </Action>
          </div>
          <p className="max-w-[40ch] text-sm text-soft">
            We only use your number to match scores to your account. Other players never see it.
          </p>
          <p className="text-sm text-soft">
            The code works once and expires in {Math.floor(left / 60000)}:{String(Math.floor(left / 1000) % 60).padStart(2, "0")}.
          </p>
        </>
      ) : (
        <>
          <p className="font-semibold">That code has expired.</p>
          <Action
            onClick={() => {
              setCopied(false);
              code.refetch();
            }}
          >
            Get a new code
          </Action>
        </>
      )}

      <Action variant="link" asChild>
        <Link href="/">{me.data?.phoneLinked ? "Done" : "Do this later"}</Link>
      </Action>
    </main>
  );
}

export default function Page() {
  return (
    <RequireSignIn>
      <LinkPhone />
    </RequireSignIn>
  );
}
