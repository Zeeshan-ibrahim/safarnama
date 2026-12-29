// Types, labels and form rules for the internal review pages. Types mirror
// apps/api/src/safarnama_api/review/schemas.py. API calls are in review-server.ts.

export type ItemType = "destination" | "attraction" | "drive" | "stop";
export type ItemStatus = "open" | "confirmed" | "problem";
export type Basis = "visited" | "local_contact" | "online";

export interface ReviewItem {
  ref: string;
  type: ItemType;
  title: string;
  subtitle: string | null;
  status: ItemStatus;
  hidden: boolean;
  reviewer: string | null;
  reviewed_at: string | null;
}

export interface Facts {
  lat: number | null;
  lon: number | null;
  visit_min_minutes: number | null;
  visit_max_minutes: number | null;
  season_start: number | null;
  season_end: number | null;
  season_note: string | null;
  drive_minutes: number | null;
  access: "car" | "jeep" | "no_road" | null;
}

export interface PastReview {
  outcome: "confirmed" | "problem";
  basis: Basis;
  reviewer: string;
  source_url: string | null;
  note: string | null;
  facts: Facts;
  created_at: string;
}

export interface ItemDetail {
  item: ReviewItem;
  facts: Facts;
  points: { lat: number; lon: number }[];
  estimate: {
    distance_meters: number | null;
    duration_seconds: number | null;
    reason: "no_road_nearby" | "no_route" | "routing_unavailable" | null;
  } | null;
  history: PastReview[];
}

export const TABS = [
  { type: "destination", label: "Destinations" },
  { type: "attraction", label: "Attractions" },
  { type: "drive", label: "Drives" },
  { type: "stop", label: "Stops" },
] as const satisfies { type: ItemType; label: string }[];

export const STOP_KINDS = {
  fuel: "Fuel",
  food: "Food",
  stay: "Places to stay",
  rest_area: "Rest areas",
  viewpoint: "Viewpoints",
  attraction: "Attractions",
  charging: "EV charging",
  town: "Towns",
};

export const STATUS_LABEL: Record<ItemStatus, string> = {
  open: "To check",
  confirmed: "Confirmed",
  problem: "Problem",
};

export const BASIS_LABEL: Record<Basis, string> = {
  visited: "I have been there",
  local_contact: "A local person told me",
  online: "I checked online",
};

/** The form's fields as text, so they can be shown again if saving fails. */
export type FormValues = Record<string, string>;

const text = (value: string | number | null | undefined) =>
  value === null || value === undefined ? "" : String(value);

export function initialValues(facts: Facts): FormValues {
  const drive = facts.drive_minutes;
  return {
    outcome: "confirmed",
    lat: text(facts.lat),
    lon: text(facts.lon),
    visit_min_minutes: text(facts.visit_min_minutes),
    visit_max_minutes: text(facts.visit_max_minutes),
    season_start: text(facts.season_start),
    season_end: text(facts.season_end),
    season_note: text(facts.season_note),
    drive_hours: drive === null ? "" : String(Math.floor(drive / 60)),
    drive_rest: drive === null ? "" : String(drive % 60),
    access: text(facts.access),
  };
}

const PLAIN_FACTS = [
  "lat",
  "lon",
  "visit_min_minutes",
  "visit_max_minutes",
  "season_start",
  "season_end",
  "season_note",
  "access",
];

/** Blank fields are left out: blank means "not checked". The API does the checking. */
export function reviewBody(ref: string, form: FormValues) {
  const filled = (key: string) => form[key]?.trim() || undefined;
  const facts: Record<string, string | number> = {};
  // A problem is described in the note. Values are only sent when confirming.
  if (form.outcome === "confirmed") {
    for (const key of PLAIN_FACTS) {
      const value = filled(key);
      if (value) facts[key] = value;
    }
    const hours = filled("drive_hours");
    const rest = filled("drive_rest");
    if (form.access !== "no_road" && (hours || rest)) {
      facts.drive_minutes = Number(hours ?? 0) * 60 + Number(rest ?? 0);
    }
  }
  return {
    ref,
    outcome: form.outcome,
    basis: form.basis,
    source_url: filled("source_url"),
    note: filled("note"),
    facts,
  };
}

const FIELD_LABELS: Record<string, string> = {
  basis: "How do you know?",
  name: "Name",
  category: "Type",
  aliases: "Other names",
  source_url: "Link",
  note: "Note",
  lat: "Latitude",
  lon: "Longitude",
  drive_minutes: "Drive time",
  visit_min_minutes: "Shortest visit",
  visit_max_minutes: "Longest visit",
  season_note: "Note about the season",
};

/** Turns an API error into one sentence for the reviewer. */
export function errorMessage(status: number, body: unknown): string {
  const detail =
    body && typeof body === "object" && "detail" in body ? body.detail : null;
  if (status === 422 && typeof detail === "string") return detail;
  if (status === 422 && Array.isArray(detail) && detail.length > 0) {
    const { loc, msg } = detail[0] as { loc?: unknown[]; msg?: string };
    const label = FIELD_LABELS[String(loc?.at(-1))];
    const message = (msg ?? "Not valid").replace(/^Value error, /, "");
    return label ? `${label}: ${message}` : message;
  }
  if (status === 401) {
    return "Your sign-in has ended. Sign in again in another tab, then press Save here.";
  }
  if (detail === "item_not_found") return "This item no longer exists.";
  return "Your answer wasn't saved. Please try again.";
}

/** Where to go back to: the same list the item was opened from. */
export function listHref(type: ItemType, drive = "", kind = ""): string {
  const query = new URLSearchParams({ type });
  if (type === "stop" && drive) query.set("drive", drive);
  if (type === "stop" && kind) query.set("kind", kind);
  return `/review?${query}`;
}
