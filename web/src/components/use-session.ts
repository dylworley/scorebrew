"use client";

import { useEffect, useState } from "react";
import { signedIn } from "@/lib/auth";

/** Whether someone is logged in. The site is static, so this is only known in the browser */
export function useSession() {
  const [session, setSession] = useState<"checking" | "in" | "out">("checking");
  useEffect(() => {
    signedIn().then((isIn) => setSession(isIn ? "in" : "out"));
  }, []);
  return session;
}
