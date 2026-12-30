"use client";

import { CalendarDays, ChartColumn, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/", label: "Today", Icon: LayoutGrid },
  { href: "/leaderboard/", label: "Leaderboard", Icon: ChartColumn },
  { href: "/scores/", label: "My scores", Icon: CalendarDays },
];

/** Top bar on wide screens, tabs along the bottom on phones */
export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const me = useMe();
  const name = me.data?.username ?? me.data?.name ?? "";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b-[1.5px] border-line">
        <div className="mx-auto flex max-w-[1064px] items-center gap-2.5 px-4 py-3 md:px-8 md:py-4">
          <Link href="/" aria-label="Scorebrew, today">
            <Logo />
          </Link>
          <nav aria-label="Main" className="ml-6 hidden gap-1.5 md:flex">
            {PAGES.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? "page" : undefined}
                className="flex min-h-11 items-center rounded-xl px-4.5 font-semibold aria-[current]:bg-primary aria-[current]:text-primary-foreground"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              href="/account/"
              aria-label="Your account"
              className="grid size-11 place-items-center rounded-full bg-tile-rose font-extrabold text-on uppercase"
            >
              {name.charAt(0)}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1064px] flex-1 flex-col gap-6 px-4 pt-2 pb-28 md:gap-10 md:px-8 md:pt-6 md:pb-12">
        {children}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 grid grid-cols-3 border-t-[1.5px] border-line bg-bar px-2 pt-1.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:hidden">
        {PAGES.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
            className={cn(
              "flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold text-soft",
              "aria-[current]:bg-primary aria-[current]:text-primary-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-5.5" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
