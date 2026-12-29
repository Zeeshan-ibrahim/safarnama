import type { Metadata } from "next";
import Link from "next/link";
import { ServiceUnavailable } from "@/components/notice";
import { isAdmin, isStaff, ROLES } from "@/lib/account";
import { getAccount, requireAccess } from "@/lib/review-server";
import { signOut } from "./actions";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false },
};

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
    <div className="max-w-xl">
      <h1 className="text-title">Your account</h1>
      <dl className="border-line mt-6 grid grid-cols-[6rem_1fr] gap-x-4 gap-y-3 border-y py-5">
        <dt className="font-medium">Name</dt>
        <dd className="break-words">{name}</dd>
        <dt className="font-medium">Email</dt>
        <dd className="break-words">{email}</dd>
        {role !== "user" && (
          <>
            <dt className="font-medium">Role</dt>
            <dd>{ROLES[role].label}</dd>
          </>
        )}
      </dl>
      <p className="mt-5">
        Journeys aren&apos;t saved to your account yet. To keep one, use Share
        and save the link.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/plan" className="btn btn-main">
          Plan a journey
        </Link>
        <Link href="/explore" className="btn btn-second">
          Explore
        </Link>
        {isStaff(role) && (
          <Link href="/review" className="btn btn-second">
            Travel data
          </Link>
        )}
        {isAdmin(role) && (
          <Link href="/review/team" className="btn btn-second">
            Team
          </Link>
        )}
        <form action={signOut}>
          <button type="submit" className="btn btn-second">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
