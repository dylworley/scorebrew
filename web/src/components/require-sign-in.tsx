"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LoadState } from "./load-state";
import { UsernameForm } from "./username-form";
import { useSession } from "./use-session";
import { useMe } from "@/lib/queries";

// The API checks every request itself; this only decides which screen to show
function Profile({ children }: { children: ReactNode }) {
  const me = useMe();
  if (!me.data) {
    return (
      <main className="mx-auto max-w-md p-6">
        <LoadState error={me.error} retry={me.refetch} />
      </main>
    );
  }
  // Nobody appears on a leaderboard without a name, so ask for one first
  if (!me.data.username) return <UsernameForm />;
  return children;
}

export function RequireSignIn({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session === "out") router.replace("/login/");
  }, [session, router]);

  if (session !== "in") return null;
  return <Profile>{children}</Profile>;
}
