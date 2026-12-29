import { redirect } from "next/navigation";

/** Kept for people who saved the old address. */
export default function OldSignInPage() {
  redirect("/sign-in");
}
