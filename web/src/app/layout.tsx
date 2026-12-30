import type { Metadata, Viewport } from "next";
import { Libre_Franklin } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

const franklin = Libre_Franklin({ variable: "--font-franklin", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Scorebrew", template: "%s | Scorebrew" },
  description: "See how your friends did on today's Wordle, Connections and Krillion.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#231e33" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // next-themes sets the theme class before React starts, which React would otherwise warn about
    <html lang="en" className={`${franklin.variable} antialiased`} suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
