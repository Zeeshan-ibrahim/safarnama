// The journey someone last had open, so that other pages can add to it. It is only an address,
// kept in this browser. Signing out forgets it (see endSession in review-server.ts).

import { type JourneyRequest, parseJourney } from "./journey";
import { isTripId, tripHref } from "./trips";

export const JOURNEY_COOKIE = "safarnama_journey";
const DAYS = 60;

function save(value: string, seconds: number) {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${JOURNEY_COOKIE}=${value}; path=/; max-age=${seconds}; samesite=lax${secure}`;
}

/** `trip` is where it is kept in the account, once it is. */
export const rememberJourney = (
  journey: JourneyRequest,
  trip: string | null = null,
) => save(encodeURIComponent(tripHref(journey, trip)), DAYS * 24 * 60 * 60);

export const forgetJourney = () => save("", 0);

function read(): URLSearchParams | null {
  const saved = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${JOURNEY_COOKIE}=`))
    ?.slice(JOURNEY_COOKIE.length + 1);
  if (!saved) return null;
  try {
    return new URLSearchParams(decodeURIComponent(saved).split("?")[1]);
  } catch {
    return null;
  }
}

/** Null when there is none, or when it isn't a journey we can read. */
export function lastJourney(): JourneyRequest | null {
  const query = read();
  if (!query?.has("stop")) return null;
  return parseJourney({
    stop: query.getAll("stop"),
    style: query.get("style") ?? undefined,
    month: query.get("month") ?? undefined,
  });
}

/** The trip that the last journey is kept in. */
export function lastTrip(): string | null {
  const id = read()?.get("trip");
  return isTripId(id) ? id : null;
}
