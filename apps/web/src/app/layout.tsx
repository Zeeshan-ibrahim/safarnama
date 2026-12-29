import type { Metadata } from "next";
import { CloudSun } from "lucide-react";
import { Overpass, Public_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { getAccount, hasSession } from "@/lib/review-server";
import "./globals.css";

// Downloaded when the app is built and served by us, never requested from Google by a visitor.
const overpass = Overpass({ subsets: ["latin"], variable: "--font-overpass" });
const publicSans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public-sans",
});

export const metadata: Metadata = {
  title: { default: "Safarnama", template: "%s | Safarnama" },
  description: "Discover places to visit in Pakistan.",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [signedIn, account] = await Promise.all([hasSession(), getAccount()]);
  return (
    <html lang="en" className={`${overpass.variable} ${publicSans.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main"
          className="focus:bg-page sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:p-2"
        >
          Skip to content
        </a>
        <SiteHeader
          signedIn={signedIn}
          role={account.ok ? account.data.role : null}
        />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 outline-none sm:px-6 sm:py-10"
        >
          {children}
        </main>
        <footer className="bg-panel">
          <p className="text-muted mx-auto flex max-w-6xl items-center gap-2 px-4 py-8 text-sm sm:px-6">
            <CloudSun aria-hidden="true" className="size-5 shrink-0" />
            Check roads and weather before you travel.
          </p>
        </footer>
      </body>
    </html>
  );
}
