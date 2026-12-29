// The journey someone last had open, so that other pages can add to it. It is only an address,
// kept in this browser. Signing out forgets it (see endSession in review-server.ts).

import { journeyHref, type JourneyRequest, parseJourney } from "./journey";

export const JOURNEY_COOKIE = "safarnama_journey";
const DAYS = 60;

function save(value: string, seconds: number) {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${JOURNEY_COOKIE}=${value}; path=/; max-age=${seconds}; samesite=lax${secure}`;
}

export const rememberJourney = (journey: JourneyRequest) =>
  save(encodeURIComponent(journeyHref(journey)), DAYS * 24 * 60 * 60);

export const forgetJourney = () => save("", 0);

/** Null when there is none, or when it isn't a journey we can read. */
export function lastJourney(): JourneyRequest | null {
  const saved = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${JOURNEY_COOKIE}=`))
    ?.slice(JOURNEY_COOKIE.length + 1);
  if (!saved) return null;
  try {
    const query = new URLSearchParams(decodeURIComponent(saved).split("?")[1]);
    if (!query.has("stop")) return null;
    return parseJourney({
      stop: query.getAll("stop"),
      style: query.get("style") ?? undefined,
      month: query.get("month") ?? undefined,
    });
  } catch {
    return null;
  }
}
