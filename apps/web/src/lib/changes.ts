// Adding and editing places and drives. Types mirror
// apps/api/src/safarnama_api/review/change_schemas.py.

import type { FormValues } from "./review";

export interface Option {
  slug: string;
  name: string;
}

export interface Options {
  regions: Option[];
  destinations: Option[];
  categories: string[];
}

export interface PlaceProfile {
  ref: string;
  kind: "destination" | "attraction";
  name: string;
  aliases: string[];
  category: string | null;
  region: string;
  parent: string | null;
  hidden: boolean;
  history: {
    values: Record<string, unknown>;
    editor: string;
    note: string | null;
    source_url: string | null;
    created_at: string;
  }[];
}

/** The choice in the list of regions that asks for a new one. */
export const NEW_REGION = "+new";

export function profileValues(place: PlaceProfile): FormValues {
  return {
    name: place.name,
    aliases: place.aliases.join(", "),
    category: place.category ?? "",
    region: place.region,
    parent: place.parent ?? "",
  };
}

/** The API does the checking. What it doesn't need for this kind is left out. */
export function placeBody(kind: PlaceProfile["kind"], form: FormValues) {
  const filled = (key: string) => form[key]?.trim() || undefined;
  const newRegion = form.region === NEW_REGION;
  return {
    name: form.name ?? "",
    aliases: (form.aliases ?? "")
      .split(/[,،\n]/)
      .map((name) => name.trim())
      .filter(Boolean),
    category: form.category ?? "",
    ...(kind === "attraction"
      ? { parent: filled("parent") }
      : newRegion
        ? {
            new_region: {
              name: form.region_name ?? "",
              mountainous: form.mountainous === "on",
            },
          }
        : { region: filled("region") }),
    basis: form.basis,
    source_url: filled("source_url"),
    note: filled("note"),
  };
}

const CHANGED: Record<string, string> = {
  name: "name",
  aliases: "other names",
  category: "type",
  region: "region",
  parent: "destination",
};

/** One past change in words. */
export function changeLabel(values: Record<string, unknown>): string {
  if ("kind" in values) return "Added";
  if ("hidden" in values) return values.hidden ? "Hidden" : "Shown again";
  const parts = Object.keys(values).map((key) => CHANGED[key] ?? key);
  return `Changed the ${parts.join(", ")}`;
}
