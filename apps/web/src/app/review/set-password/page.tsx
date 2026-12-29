import type { Metadata } from "next";
import { SetPasswordForm } from "@/components/sign-in-forms";
import { setPassword } from "../actions";

export const metadata: Metadata = {
  title: "Choose a password",
  robots: { index: false },
};

export default function SetPasswordPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Choose your password</h1>
      <p className="text-muted mt-2">
        You&apos;ll use it with your email address to sign in.
      </p>
      <SetPasswordForm setPassword={setPassword} />
    </>
  );
}
