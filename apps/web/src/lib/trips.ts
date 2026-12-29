// Journeys in someone's account. Mirrors apps/api/src/safarnama_api/trips/schemas.py.
// Only the stops and choices are kept. Routes and times are worked out again when opened.

import {
  type Journey,
  journeyHref,
  type JourneyRequest,
  type LonLat,
  simplifyLine,
} from "./journey";
import { lonLat, stopName } from "./journey-view";

export interface TripPreview {
  stops: { name: string; position: LonLat }[];
  lines: LonLat[][];
}

export interface Trip {
  id: string;
  /** False: a recent journey, kept until newer ones push it out. */
  saved: boolean;
  name: string | null;
  title: string;
  journey: JourneyRequest;
  preview: TripPreview;
  updated_at: string;
}

/** What the journey screen needs to know about the trip it shows. */
export type OpenTrip = Pick<Trip, "id" | "saved" | "name">;

export const MAX_RECENT = 20;
export const MAX_TRIP_NAME = 80;
const MAX_POINTS = 60;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const isTripId = (value: unknown): value is string =>
  typeof value === "string" && ID.test(value);

/** Opens the trip itself, so that later changes are kept in it. */
export const tripHref = (journey: JourneyRequest, id: string | null) =>
  journeyHref(journey) + (id ? `&trip=${id}` : "");

export const tripName = (trip: Pick<Trip, "name" | "title">) =>
  trip.name ?? trip.title;

function roughLine(line: LonLat[]): LonLat[] {
  let rough = line;
  for (let t = 0.002; rough.length > MAX_POINTS && t < 10; t *= 2) {
    rough = simplifyLine(line, t);
  }
  return rough.map(([lon, lat]) => [
    Math.round(lon * 1000) / 1000,
    Math.round(lat * 1000) / 1000,
  ]);
}

export const previewOf = (journey: Journey): TripPreview => ({
  stops: journey.stops.map((stop) => ({
    name: stopName(stop).slice(0, 200),
    position: lonLat(stop.location),
  })),
  lines: journey.legs
    .map((leg) => roughLine(leg.line))
    .filter((line) => line.length > 1),
});

const day = (date: Date) =>
  date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });

export const dayLabel = (iso: string, now = new Date()) =>
  day(new Date(iso)) === day(now) ? "today" : day(new Date(iso));

const TRIP_ERRORS: Record<string, string> = {
  not_signed_in: "You are signed out. Sign in again to save your trips.",
  too_many_trips:
    "You have 100 saved trips, which is the most you can have. Delete one to make room.",
  trip_not_found: "This trip is no longer in your account.",
};

export const tripError = (code: string) =>
  TRIP_ERRORS[code] ?? "We couldn't save that. Try again in a moment.";
