import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn } from "@/app/account/actions";
import { SignInForm } from "@/components/account/forms";
import { Split } from "@/components/account/split";
import { homeOf, safeNext } from "@/lib/account";
import type { SearchParams } from "@/lib/filters";
import { getAccount } from "@/lib/review-server";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const next = safeNext((await searchParams).next);
  const account = await getAccount();
  if (account.ok) redirect(next ?? homeOf(account.data.role));
  // When the server is down the form still shows, and says so when it is sent.
  return (
    <Split>
      <h1 className="text-title">Sign in</h1>
      <p className="text-muted mt-2">
        {next ? "Sign in to continue." : "Plan journeys and explore places."}
      </p>
      <SignInForm signIn={signIn} next={next} />
      <p className="mt-5">
        New here?{" "}
        <Link href="/create-account" className="link">
          Create an account
        </Link>
      </p>
    </Split>
  );
}
