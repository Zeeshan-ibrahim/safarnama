// Wording for data states. Nothing here may make a record sound better sourced than it is.

import type {
  CoverageStatus,
  Freshness,
  MatchReason,
  Provenance,
  Tag,
} from "./api";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? `Month ${month}`;
}

export function windowLabel(start: number, end: number): string {
  return start === end
    ? monthName(start)
    : `${monthName(start)} to ${monthName(end)}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function minutes(total: number): string {
  if (total < 60) return `${total} min`;
  const rest = total % 60;
  return rest ? `${Math.floor(total / 60)} h ${rest} min` : `${total / 60} h`;
}

export function durationLabel(min: number, max: number): string {
  return min === max ? minutes(min) : `${minutes(min)} to ${minutes(max)}`;
}

export const COVERAGE: Record<CoverageStatus, string> = {
  supported: "Trip planning supported",
  partial: "Trip planning partly supported",
  unsupported: "Trip planning not supported yet",
};

export const FRESHNESS: Record<Freshness, string> = {
  not_assessed: "Freshness not assessed",
  unverified: "Freshness unknown",
  current: "Recently verified",
  review_due: "Due for review",
  stale: "Out of date",
};

// Display wording from doc 05 §10. Unverified records never get a confidence claim.
export function verificationLabel(p: Provenance): string {
  if (p.verification_status !== "verified" || !p.verified_at) {
    return "Unverified";
  }
  return `Verified ${formatDate(p.verified_at)}`;
}

export function confidenceNote(p: Provenance): string | null {
  if (p.verification_status !== "verified") return null;
  if (p.confidence === "medium") {
    return "Indicative. Confirm before you travel.";
  }
  if (p.confidence === "low") return "Do not rely on this without checking.";
  return null;
}

/** Why a result matched, naming the places, e.g. "Name: Attabad Lake". */
export function reasonLines(reasons: MatchReason[], tags: Tag[]): string[] {
  const groups = new Map<string, string[]>();
  for (const reason of reasons) {
    const label =
      reason.filter === "q"
        ? "Name"
        : reason.filter === "month"
          ? `In season in ${monthName(Number(reason.value))}`
          : (tags.find((t) => t.slug === reason.value)?.label ?? reason.value);
    groups.set(label, [...(groups.get(label) ?? []), reason.place_name]);
  }
  return [...groups].map(([label, places]) => `${label}: ${places.join(", ")}`);
}

export function safeHttpUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return ["http:", "https:"].includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
}
