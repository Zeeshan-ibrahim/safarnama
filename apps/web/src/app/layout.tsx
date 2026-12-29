import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Safarnama", template: "%s | Safarnama" },
  description: "Discover places to visit in Pakistan.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main"
          className="focus:bg-page sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:p-2"
        >
          Skip to content
        </a>
        <header className="border-line border-b">
          <div className="mx-auto max-w-5xl px-4 py-4">
            <Link href="/" className="text-accent text-xl font-semibold">
              Safarnama
            </Link>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 outline-none"
        >
          {children}
        </main>
        <footer className="border-line border-t">
          <p className="text-muted mx-auto max-w-5xl px-4 py-6 text-sm">
            Safarnama doesn&apos;t have live road, weather or closure
            information. Check locally before you travel.
          </p>
        </footer>
      </body>
    </html>
  );
}
