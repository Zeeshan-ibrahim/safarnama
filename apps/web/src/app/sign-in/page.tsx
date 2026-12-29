import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn } from "@/app/account/actions";
import { SignInForm } from "@/components/account/forms";
import { Split } from "@/components/account/split";
import { homeOf } from "@/lib/account";
import { getAccount, requireAccess } from "@/lib/review-server";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

export default async function SignInPage() {
  const account = await getAccount();
  if (account.ok) redirect(homeOf(account.data.role));
  // When the server is down the form still shows, and says so when it is sent.
  if (account.code === "review_disabled") requireAccess(account);
  return (
    <Split>
      <h1 className="text-title">Sign in</h1>
      <p className="text-muted mt-2">
        You can plan journeys without an account.
      </p>
      <SignInForm signIn={signIn} />
      <p className="mt-5">
        New here?{" "}
        <Link href="/create-account" className="link">
          Create an account
        </Link>
      </p>
    </Split>
  );
}
