import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { RequireSignIn } from "@/components/require-sign-in";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RequireSignIn>
      <AppShell>{children}</AppShell>
    </RequireSignIn>
  );
}
