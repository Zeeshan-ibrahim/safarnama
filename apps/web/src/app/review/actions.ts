"use server";

import { redirect } from "next/navigation";
import { type FormValues, type ItemType, listHref } from "@/lib/review";
import { postReview } from "@/lib/review-server";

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
