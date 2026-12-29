"use server";

import { redirect } from "next/navigation";
import { type FormState, homeOf, safeNext } from "@/lib/account";
import {
  endSession,
  getRole,
  requestAccount,
  startSession,
} from "@/lib/review-server";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Asks the API with the new session, so this can't use the cached `getAccount`. */
async function goHome(): Promise<never> {
  const role = await getRole();
  redirect(role ? homeOf(role) : "/account");
}

export async function signIn(
  previous: FormState,
  form: FormData,
): Promise<FormState> {
  const email = text(form, "email");
  const error = await startSession("sign-in", {
    email,
    password: text(form, "password"),
  });
  if (error) {
    return { attempt: previous.attempt + 1, error, name: "", email };
  }
  const next = safeNext(form.get("next"));
  if (next) redirect(next);
  return goHome();
}

export async function signUp(
  previous: FormState,
  form: FormData,
): Promise<FormState> {
  const name = text(form, "name");
  const email = text(form, "email");
  const result = await requestAccount({
    name,
    email,
    password: text(form, "password"),
  });
  const done = result.error === null;
  return { attempt: previous.attempt + 1, ...result, done, name, email };
}

export async function setPassword(
  _previous: string | null,
  form: FormData,
): Promise<string | null> {
  const password = text(form, "password");
  if (password !== text(form, "repeat")) {
    return "The two passwords are different.";
  }
  const error = await startSession("set-password", {
    token: text(form, "token"),
    password,
  });
  if (error) return error;
  return goHome();
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect("/");
}
