import Link from "next/link";
import { signOut } from "@/app/account/actions";
import { type Account, isAdmin } from "@/lib/account";

export function ReviewerBar({ account }: { account: Account }) {
  return (
    <form
      action={signOut}
      className="text-muted mb-6 flex flex-wrap items-center gap-x-5 gap-y-0 text-sm"
    >
      <span className="w-full sm:mr-auto sm:w-auto">
        Signed in as <strong className="text-ink">{account.name}</strong>
      </span>
      <Link href="/review" className="link lg:hidden">
        Travel data
      </Link>
      {isAdmin(account.role) && (
        <Link href="/review/team" className="link lg:hidden">
          Team
        </Link>
      )}
      <button type="submit" className="link min-h-11 cursor-pointer">
        Sign out
      </button>
    </form>
  );
}
