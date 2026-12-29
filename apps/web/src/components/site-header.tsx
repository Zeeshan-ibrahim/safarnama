"use client";

import Link from "next/link";
import { CircleUserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { SIGNED_IN_COOKIE } from "@/lib/account";
import { Logo, UrduName } from "./brand";

// Read again whenever the header is drawn, which every change of page does.
const never = () => () => {};
const hasSession = () =>
  document.cookie.split("; ").includes(`${SIGNED_IN_COOKIE}=1`);

export function SiteHeader() {
  const path = usePathname();
  const signedIn = useSyncExternalStore(never, hasSession, () => false);
  const reviewing = path.startsWith("/review");
  const links = [
    {
      href: "/plan",
      label: "Plan a journey",
      short: "Plan",
      current: path === "/plan" || path === "/journey",
    },
    {
      href: "/explore",
      label: "Explore",
      short: null,
      current: path === "/explore" || path.startsWith("/destinations"),
    },
  ];
  const onAccount = ["/account", "/sign-in", "/create-account"].includes(path);
  return (
    <header
      className={reviewing ? "border-ink border-b-2" : "border-line border-b"}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link
          href={reviewing ? "/review" : "/"}
          className="font-heading flex min-h-11 items-center gap-2.5 text-xl font-bold"
        >
          <Logo />
          {/* The narrowest phones only have room for the logo. */}
          <span className="max-[22rem]:sr-only">Safarnama</span>
          {!reviewing && <UrduName className="hidden h-7 sm:block" />}
        </Link>
        {reviewing ? (
          <span className="bg-ink text-page rounded-lg px-2 py-1 text-sm font-semibold">
            Data check
          </span>
        ) : (
          <nav
            aria-label="Main"
            className="ml-auto flex h-full gap-4 text-sm sm:gap-8 sm:text-base"
          >
            {links.map(({ href, label, short, current }) => (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                className={`flex items-center border-b-[3px] pt-[3px] ${
                  current
                    ? "border-pine text-pine font-semibold"
                    : "hover:text-pine border-transparent"
                }`}
              >
                {short ? (
                  <>
                    <span className="sm:hidden">{short}</span>
                    <span className="hidden sm:inline">{label}</span>
                  </>
                ) : (
                  label
                )}
              </Link>
            ))}
            <Link
              href={signedIn ? "/account" : "/sign-in"}
              aria-current={onAccount ? "page" : undefined}
              className={`-mr-1 flex min-w-11 items-center justify-center gap-2 whitespace-nowrap ${
                onAccount ? "text-pine font-semibold" : "hover:text-pine"
              }`}
            >
              {signedIn ? (
                <>
                  <CircleUserRound aria-hidden="true" className="size-6" />
                  <span className="sr-only sm:not-sr-only">Account</span>
                </>
              ) : (
                <>
                  <CircleUserRound
                    aria-hidden="true"
                    className="hidden size-6 sm:block"
                  />
                  Sign in
                </>
              )}
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
