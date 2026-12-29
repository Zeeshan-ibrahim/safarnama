"use server";

import { redirect } from "next/navigation";
import { type FormValues, type ItemType, listHref } from "@/lib/review";
import { endSession, postReview, startSession } from "@/lib/review-server";

export interface SaveState {
  attempt: number;
  error: string | null;
  values: FormValues;
}

export async function saveReview(
  item: { ref: string; type: ItemType; drive: string; kind: string },
  previous: SaveState,
  form: FormData,
): Promise<SaveState> {
  const values: FormValues = {};
  for (const [key, value] of form) {
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  }
  const error = await postReview(item.ref, values);
  if (error) return { attempt: previous.attempt + 1, error, values };
  redirect(`${listHref(item.type, item.drive, item.kind)}&saved=1`);
}

export interface SignInState {
  error: string | null;
  email: string;
}

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function signIn(
  _previous: SignInState,
  form: FormData,
): Promise<SignInState> {
  const email = field(form, "email");
  const error = await startSession("sign-in", {
    email,
    password: field(form, "password"),
  });
  if (error) return { error, email };
  redirect("/review");
}

export async function setPassword(
  _previous: string | null,
  form: FormData,
): Promise<string | null> {
  const password = field(form, "password");
  if (password !== field(form, "repeat")) {
    return "The two passwords are different.";
  }
  const error = await startSession("set-password", {
    token: field(form, "token"),
    password,
  });
  if (error) return error;
  redirect("/review");
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect("/review/sign-in");
}
