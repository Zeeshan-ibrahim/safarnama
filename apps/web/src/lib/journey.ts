// Server-side client for the journey planner. Types mirror
// apps/api/src/safarnama_api/journey/schemas.py.

import { type ApiResult, post } from "./api";
import type { SearchParams } from "./filters";

export type StopKind =
  | "fuel"
  | "charging"
  | "food"
  | "rest_area"
  | "viewpoint"
  | "attraction"
  | "stay"
  | "town"
  | "destination";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface StopInfo {
  ref: string;
  kind: StopKind;
  subtype: string | null;
  name: string | null;
  local_name: string | null;
  location: LatLon;
}

export interface JourneyStop extends StopInfo {
  nights: number;
  stays: StopInfo[];
  attractions: StopInfo[];
}

export interface Suggestion extends StopInfo {
  detour_minutes: number;
  meters_from_leg_start: number;
}

export interface Break {
  purpose: "rest" | "fuel";
  meters_from_leg_start: number;
  options: Suggestion[];
}

export type LegReason =
  "no_road_nearby" | "no_route" | "routing_unavailable" | "no_road_confirmed";
export type TimeBasis = "confirmed" | "estimate";
export type LonLat = [number, number];

export interface Leg {
  from_ref: string;
  to_ref: string;
  reason: LegReason | null;
  distance_meters: number | null;
  drive_minutes: number | null;
  time_basis: TimeBasis | null;
  access: "car" | "jeep" | "no_road" | null;
  line: LonLat[];
  breaks: Break[];
  sights: Suggestion[];
  destinations: StopInfo[]; // ours, near the road
}

export interface JourneyWarning {
  type:
    | "pass_not_confirmed"
    | "pass_out_of_season"
    | "pass_seasonal"
    | "jeep_needed"
    | "drive_problem"
    | "mountain_estimate"
    | "no_fuel_listed"
    | "long_day";
  leg: number;
  place_ref: string | null;
  place_name: string | null;
  location: LatLon | null;
  seasons: { start_month: number; end_month: number }[];
  from_meters: number | null;
  to_meters: number | null;
  drive_minutes: number | null;
}

export interface Journey {
  stops: JourneyStop[];
  legs: Leg[];
  totals: {
    distance_meters: number;
    drive_minutes: number;
    time_basis: TimeBasis;
  } | null;
  warnings: JourneyWarning[];
  source: {
    engine: string;
    engine_version: string | null;
    map_source: string;
    map_date: string | null;
    calculated_at: string;
  };
}

export interface Stop {
  ref: string;
  nights: number;
}

export interface JourneyRequest {
  stops: Stop[];
  style: "direct" | "explore";
  month: number | null;
}

/** The first route we are perfecting. Shown until people can enter their own. */
export const EXAMPLE_JOURNEY: JourneyRequest = {
  stops: [
    { ref: "osm:node/1886594378", nights: 0 }, // Lahore
    { ref: "osm:node/316440978", nights: 1 }, // Islamabad
    { ref: "place:naran", nights: 2 },
    { ref: "place:karimabad", nights: 3 },
  ],
  style: "explore",
  month: null,
};

// Planning checks many roads, so it needs longer than a page of places.
const PLAN_TIMEOUT_MS = 25_000;

export const MAX_STOPS = 10;
const REF = /^(?:place|osm):[a-z0-9/-]{1,150}$/;
const STOP = /^((?:place|osm):[a-z0-9/-]{1,150})(?:,(\d{1,2}))?$/;

export const isRef = (value: string) => REF.test(value);

const list = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/**
 * Reads `?stop=osm:node/1&stop=place:naran,2&style=direct&month=7`, where the number after
 * the comma is nights. Null when it isn't a journey we can plan.
 */
export function parseJourney(params: SearchParams): JourneyRequest | null {
  const stops = list(params.stop).map((value) => {
    const [, ref, nights] = STOP.exec(value) ?? [];
    return ref ? { ref, nights: Number(nights ?? 0) } : null;
  });
  if (stops.length === 0) return EXAMPLE_JOURNEY;
  const valid = stops.filter((stop) => stop !== null);
  if (
    valid.length !== stops.length ||
    valid.length < 2 ||
    valid.length > MAX_STOPS ||
    valid.some((s, i) => s.nights > 30 || s.ref === valid[i - 1]?.ref)
  ) {
    return null;
  }
  const month = Number(list(params.month)[0]);
  return {
    stops: valid,
    style: list(params.style)[0] === "direct" ? "direct" : "explore",
    month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : null,
  };
}

/** The address of a journey. `parseJourney` reads it back. */
export function journeyHref({
  stops,
  style,
  month,
}: Pick<JourneyRequest, "stops" | "style"> &
  Partial<Pick<JourneyRequest, "month">>): string {
  // Refs only contain characters that an address may show as they are.
  const parts = stops.map(
    ({ ref, nights }) => `stop=${ref}${nights ? `,${nights}` : ""}`,
  );
  if (style === "direct") parts.push("style=direct");
  if (month) parts.push(`month=${month}`);
  return `/journey?${parts.join("&")}`;
}

export interface Trip {
  start: string;
  destination: string;
  style: JourneyRequest["style"];
}

/** Overnight stops for a new trip. They come with a reason instead when there is no road. */
export const suggestStops = (trip: Trip) =>
  post<{ reason: LegReason | null; stops: JourneyRequest["stops"] }>(
    "/journeys/suggest",
    trip,
    PLAN_TIMEOUT_MS,
  );

/** Drops points that sit within `tolerance` degrees of the line. For drawing only. */
export function simplifyLine(line: LonLat[], tolerance = 0.00005): LonLat[] {
  const last = line.length - 1;
  if (last < 2) return line;
  // Shrink longitudes, so that a degree means about the same distance both ways.
  const scale = Math.cos(((line[0]?.[1] ?? 0) * Math.PI) / 180);
  const keep = new Set([0, last]);
  const pending: [number, number][] = [[0, last]];
  for (let span = pending.pop(); span; span = pending.pop()) {
    const [from, to] = span;
    const [ax, ay] = line[from]!;
    const [bx, by] = line[to]!;
    const dx = (bx - ax) * scale;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    let farthest = 0;
    let index = 0;
    for (let i = from + 1; i < to; i++) {
      const px = (line[i]![0] - ax) * scale;
      const py = line[i]![1] - ay;
      const t = length
        ? Math.min(1, Math.max(0, (px * dx + py * dy) / length))
        : 0;
      const distance = Math.hypot(px - t * dx, py - t * dy);
      if (distance > farthest) [farthest, index] = [distance, i];
    }
    if (farthest > tolerance) {
      keep.add(index);
      pending.push([from, index], [index, to]);
    }
  }
  return line.filter((_, i) => keep.has(i));
}

function forDrawing(journey: Journey): Journey {
  const legs = journey.legs.map((leg) => ({
    ...leg,
    line: simplifyLine(leg.line),
  }));
  return { ...journey, legs };
}

export async function planJourney(
  request: JourneyRequest,
): Promise<ApiResult<Journey>> {
  const result = await post<Journey>(
    "/journeys/plan",
    request,
    PLAN_TIMEOUT_MS,
  );
  if (!result.ok) return result;
  return { ok: true, data: forDrawing(result.data) };
}

/** A journey with one more stop, where it adds the least driving. */
export interface Addition {
  index: number;
  journey: Journey;
}

export async function addStop(
  journey: JourneyRequest,
  ref: string,
): Promise<ApiResult<Addition>> {
  const result = await post<Addition>(
    "/journeys/add",
    { journey, ref },
    PLAN_TIMEOUT_MS,
  );
  if (!result.ok) return result;
  const { index, journey: planned } = result.data;
  return { ok: true, data: { index, journey: forDrawing(planned) } };
}
