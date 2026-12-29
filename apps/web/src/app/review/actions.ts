"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormValues, type ItemType, listHref } from "@/lib/review";
import { placeBody, type PlaceProfile } from "@/lib/changes";
import { changePicture, postChange, postReview } from "@/lib/review-server";

export interface SaveState {
  attempt: number;
  error: string | null;
  values: FormValues;
}

function valuesOf(form: FormData): FormValues {
  const values: FormValues = {};
  for (const [key, value] of form) {
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  }
  return values;
}

export async function saveReview(
  item: { ref: string; type: ItemType; drive: string; kind: string },
  previous: SaveState,
  form: FormData,
): Promise<SaveState> {
  const values = valuesOf(form);
  const error = await postReview(item.ref, values);
  if (error) return { attempt: previous.attempt + 1, error, values };
  redirect(`${listHref(item.type, item.drive, item.kind)}&saved=1`);
}

const itemHref = (ref: string, done: string) =>
  `/review/item?${new URLSearchParams({ ref, done })}`;

/** An unticked box sends nothing, so say so when the form is shown again. */
const again = (previous: SaveState, values: FormValues, error: string) => ({
  attempt: previous.attempt + 1,
  error,
  values: { ...values, mountainous: values.mountainous ?? "off" },
});

export async function addPlace(
  kind: PlaceProfile["kind"],
  previous: SaveState,
  form: FormData,
): Promise<SaveState> {
  const values = valuesOf(form);
  const { lat, lon } = values;
  const body = { ...placeBody(kind, values), kind, lat, lon };
  const { error, ref } = await postChange("/places", body);
  if (error !== null || !ref) return again(previous, values, error ?? "");
  redirect(itemHref(ref, "added"));
}

export async function editPlace(
  place: { ref: string; kind: PlaceProfile["kind"] },
  previous: SaveState,
  form: FormData,
): Promise<SaveState> {
  const values = valuesOf(form);
  const body = { ...placeBody(place.kind, values), ref: place.ref };
  const { error } = await postChange("/place", body);
  if (error !== null) return again(previous, values, error);
  redirect(itemHref(place.ref, "edited"));
}

export async function setHidden(
  change: { ref: string; hidden: boolean },
  _previous: string | null,
  form: FormData,
): Promise<string | null> {
  const note = valuesOf(form).note?.trim() || undefined;
  const { error } = await postChange("/place/visibility", { ...change, note });
  if (error === null) revalidatePath("/review/edit");
  return error;
}

export async function addDrive(
  start: string,
  end: string,
): Promise<string | null> {
  const { error, ref } = await postChange("/drives", { start, end });
  if (error !== null || !ref) return error;
  redirect(itemHref(ref, "drive"));
}

export async function addPicture(
  place: string,
  form: FormData,
): Promise<string | null> {
  const file = form.get("file");
  if (!(file instanceof File)) return "Choose a picture.";
  const alt = valuesOf(form).alt ?? "";
  if (!alt.trim()) return "Say what the picture shows.";
  const query = new URLSearchParams({ place, alt });
  const error = await changePicture("POST", `?${query}`, file);
  revalidatePath("/review/item");
  return error;
}

export async function makeMainPicture(id: string): Promise<string | null> {
  const path = `/${encodeURIComponent(id)}/main`;
  const error = await changePicture("POST", path);
  revalidatePath("/review/item");
  return error;
}

export async function removePicture(id: string): Promise<string | null> {
  const error = await changePicture("DELETE", `/${encodeURIComponent(id)}`);
  revalidatePath("/review/item");
  return error;
}
