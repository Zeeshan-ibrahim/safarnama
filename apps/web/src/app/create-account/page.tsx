import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signUp } from "@/app/account/actions";
import { SignUpForm } from "@/components/account/forms";
import { Split } from "@/components/account/split";
import { homeOf } from "@/lib/account";
import { getAccount, requireAccess } from "@/lib/review-server";

export const metadata: Metadata = {
  title: "Create an account",
  robots: { index: false },
};

export default async function CreateAccountPage() {
  const account = await getAccount();
  if (account.ok) redirect(homeOf(account.data.role));
  if (account.code === "review_disabled") requireAccess(account);
  return (
    <Split>
      <h1 className="text-title">Create an account</h1>
      <p className="text-muted mt-2">
        You can plan without one. An admin approves each new account.
      </p>
      <SignUpForm signUp={signUp} />
      <p className="mt-5">
        Have an account?{" "}
        <Link href="/sign-in" className="link">
          Sign in
        </Link>
      </p>
    </Split>
  );
}
