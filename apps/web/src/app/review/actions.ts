"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  type FormValues,
  type ItemType,
  listHref,
  postReview,
} from "@/lib/review";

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

  // Saves typing the name again. It is not a sign-in.
  (await cookies()).set("reviewer", (values.reviewer ?? "").trim(), {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 90,
    path: "/review",
  });
  redirect(`${listHref(item.type, item.drive, item.kind)}&saved=1`);
}
