"use client";

import Link from "next/link";
import { CircleUserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { Logo, UrduName } from "./brand";

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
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
        ) : !signedIn ? (
          <nav
            aria-label="Main"
            className="ml-auto flex items-center gap-2 text-sm whitespace-nowrap sm:gap-4 sm:text-base"
          >
            <Link
              href="/sign-in"
              aria-current={path === "/sign-in" ? "page" : undefined}
              className="hover:text-pine flex min-h-11 items-center px-2 font-semibold"
            >
              Sign in
            </Link>
            <Link
              href="/create-account"
              aria-current={path === "/create-account" ? "page" : undefined}
              className="btn btn-main px-3 sm:px-5"
            >
              Create account
            </Link>
          </nav>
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
              href="/account"
              aria-current={path === "/account" ? "page" : undefined}
              className={`-mr-2 flex min-w-11 items-center justify-center gap-2 ${
                path === "/account"
                  ? "text-pine font-semibold"
                  : "hover:text-pine"
              }`}
            >
              <CircleUserRound aria-hidden="true" className="size-6" />
              <span className="sr-only sm:not-sr-only">Account</span>
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
