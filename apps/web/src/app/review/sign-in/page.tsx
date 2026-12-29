import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ServiceUnavailable } from "@/components/notice";
import { SignInForm } from "@/components/sign-in-forms";
import { getReviewer, requireAccess } from "@/lib/review-server";
import { signIn } from "../actions";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

export default async function SignInPage() {
  const reviewer = await getReviewer();
  if (reviewer.ok) redirect("/review");
  if (reviewer.code !== "not_signed_in") {
    requireAccess(reviewer);
    return <ServiceUnavailable failure={reviewer} />;
  }
  return (
    <>
      <h1 className="text-3xl font-semibold">Sign in to check travel data</h1>
      <p className="text-muted mt-2">
        For the Safarnama team. If you forgot your password, ask for a new link.
      </p>
      <SignInForm signIn={signIn} />
    </>
  );
}
