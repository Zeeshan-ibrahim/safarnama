import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ServiceUnavailable } from "@/components/notice";
import { isStaff, ROLES } from "@/lib/account";
import { getAccount, requireAccess } from "@/lib/review-server";
import { signOut } from "./actions";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false },
};

function Row({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-line flex items-center justify-between gap-4 border-t py-4">
      <div className="min-w-0">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-muted text-sm break-words">{text}</p>
      </div>
      {children}
    </div>
  );
}

export default async function AccountPage() {
  const result = await getAccount();
  if (!result.ok) {
    requireAccess(result);
    return (
      <ServiceUnavailable
        failure={result}
        title="We can't load your account right now"
      />
    );
  }
  const { name, email, role } = result.data;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-title">Account</h1>
      <section aria-labelledby="you" className="mt-8">
        <h2 id="you" className="text-heading mb-3">
          You
        </h2>
        <Row title="Name" text={name} />
        <Row title="Email" text={email} />
        {isStaff(role) && (
          <Row
            title="Role"
            text={`${ROLES[role].label}. ${ROLES[role].can}.`}
          />
        )}
        <Row
          title="Password"
          text={
            role === "superadmin"
              ? "To change it, run the superadmin command again for a new link."
              : "To change it, ask an admin for a new link."
          }
        />
        <Row title="Sign out" text="On this device">
          <form action={signOut} className="shrink-0">
            <button type="submit" className="btn btn-second">
              Sign out
            </button>
          </form>
        </Row>
      </section>
      <section aria-labelledby="journeys" className="mt-10">
        <h2 id="journeys" className="text-heading mb-3">
          Journeys
        </h2>
        <Row
          title="My trips"
          text="Your saved trips and the journeys you planned lately."
        >
          <Link href="/trips" className="btn btn-second shrink-0">
            Open
          </Link>
        </Row>
      </section>
    </div>
  );
}
