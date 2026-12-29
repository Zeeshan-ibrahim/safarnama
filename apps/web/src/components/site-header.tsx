"use client";

import { ChevronDown, LogOut, Menu, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/account/actions";
import { isAdmin, isStaff, type Role } from "@/lib/account";
import { Logo, UrduName } from "./brand";
import { HeaderMenu } from "./header-menu";

/** The pages someone with this role can use. Without a role: what everyone can. */
function linksFor(role: Role | null, path: string) {
  const onTeam = path.startsWith("/review/team");
  const links = [
    {
      href: "/plan",
      label: "Plan a journey",
      current: path === "/plan" || path === "/journey",
    },
    {
      href: "/explore",
      label: "Explore",
      current: path === "/explore" || path.startsWith("/destinations"),
    },
    { href: "/trips", label: "My trips", current: path === "/trips" },
  ];
  if (role && isStaff(role)) {
    links.push({
      href: "/review",
      label: "Travel data",
      current: path.startsWith("/review") && !onTeam,
    });
  }
  if (role && isAdmin(role)) {
    links.push({ href: "/review/team", label: "Team", current: onTeam });
  }
  return links;
}

const ITEM =
  "hover:bg-panel flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left";

function MenuLink({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`${ITEM} ${current ? "text-pine font-semibold" : ""}`}
    >
      {children}
    </Link>
  );
}

function AccountItems({ path }: { path: string }) {
  return (
    <>
      <MenuLink href="/account" current={path === "/account"}>
        <User aria-hidden="true" className="size-5" />
        Account
      </MenuLink>
      <form action={signOut}>
        <button type="submit" className={`cursor-pointer ${ITEM}`}>
          <LogOut aria-hidden="true" className="size-5" />
          Sign out
        </button>
      </form>
    </>
  );
}

function SignedOutNav({ path }: { path: string }) {
  return (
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
  );
}

export function SiteHeader({
  signedIn,
  account,
}: {
  signedIn: boolean;
  account: { name: string; role: Role } | null; // null too when we couldn't ask
}) {
  const path = usePathname();
  const links = linksFor(account?.role ?? null, path);
  return (
    <header className="border-line border-b">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="font-heading flex min-h-11 items-center gap-2.5 text-xl font-bold"
        >
          <Logo />
          {/* The narrowest phones only have room for the logo. */}
          <span className={signedIn ? "" : "max-[22rem]:sr-only"}>
            Safarnama
          </span>
          <UrduName className="hidden h-7 lg:block" />
        </Link>
        {!signedIn ? (
          <SignedOutNav path={path} />
        ) : (
          <>
            <nav
              aria-label="Main"
              className="ml-auto hidden h-full gap-5 whitespace-nowrap md:flex lg:gap-8"
            >
              {links.map(({ href, label, current }) => (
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
                  {label}
                </Link>
              ))}
            </nav>
            <HeaderMenu
              label={`Your account: ${account?.name ?? "signed in"}`}
              className="relative ml-2 hidden md:block lg:ml-5"
              buttonClass="btn btn-second px-3"
              button={
                <>
                  <User aria-hidden="true" className="size-5" />
                  {/* On tablets the links need the room. */}
                  <span className="hidden max-w-40 truncate lg:block">
                    {account?.name ?? "Account"}
                  </span>
                  <ChevronDown aria-hidden="true" className="size-4" />
                </>
              }
            >
              <AccountItems path={path} />
            </HeaderMenu>
            <HeaderMenu
              label="Menu"
              className="ml-auto md:hidden"
              buttonClass="-mr-2 flex size-11 items-center justify-center"
              button={<Menu aria-hidden="true" className="size-6" />}
            >
              <nav aria-label="Main">
                {links.map(({ href, label, current }) => (
                  <MenuLink key={href} href={href} current={current}>
                    {label}
                  </MenuLink>
                ))}
              </nav>
              <div className="border-line mt-2 border-t pt-2">
                <AccountItems path={path} />
              </div>
            </HeaderMenu>
          </>
        )}
      </div>
    </header>
  );
}
