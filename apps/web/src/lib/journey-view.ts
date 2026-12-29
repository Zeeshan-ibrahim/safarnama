// Turns a planned journey into what the map and the itinerary both show. Every item has one
// id, so a single selected id is enough to link the two.

import { minutes, windowLabel } from "./format";
import type {
  Journey,
  JourneyWarning,
  LatLon,
  Leg,
  LegReason,
  LonLat,
  StopInfo,
  StopKind,
  Suggestion,
} from "./journey";

export type ItemKind = StopKind | "pass";

export interface Item {
  id: string; // "<owner id>/<ref>"
  kind: ItemKind;
  name: string;
  type: string | null;
  localName: string | null;
  location: LatLon;
  detourMinutes: number | null;
  alert: string | null;
}

export interface StopView {
  id: string; // "stop-0"
  role: "start" | "stop" | "end";
  number: number; // counted from the first stop after the start
  nameSide: "left" | "right"; // on the map, clear of the buttons at the top right
  name: string;
  localName: string | null;
  nights: number;
  location: LatLon;
  stays: Item[];
  sights: Item[];
}

/** Somewhere on a drive where we suggest stopping, with one or more choices. */
export interface Pause {
  title: string | null;
  at: number;
  options: Item[];
}

export interface LegView {
  id: string; // "leg-0"
  from: string;
  to: string;
  km: number | null;
  minutes: number | null;
  confirmed: boolean;
  problem: string | null;
  retry: boolean;
  line: LonLat[];
  pauses: Pause[];
  warnings: string[];
}

export interface JourneyView {
  title: string;
  stops: StopView[];
  legs: LegView[];
  km: number | null;
  minutes: number | null;
  confirmed: boolean;
  nights: number;
  alerts: { legId: string; text: string }[];
}

export const KIND_LABELS: Record<ItemKind, string> = {
  fuel: "Fuel",
  charging: "EV charging",
  food: "Food",
  rest_area: "Rest area",
  viewpoint: "Viewpoint",
  attraction: "Attraction",
  stay: "Place to stay",
  town: "Town",
  destination: "Destination",
  pass: "Mountain pass",
};

const PROBLEMS: Record<LegReason, string> = {
  no_road_nearby:
    "We don't have a road for this part, so it isn't in the totals.",
  no_route: "We don't have a road for this part, so it isn't in the totals.",
  no_road_confirmed: "There is no road for this part.",
  routing_unavailable: "We can't work out this drive right now.",
};

export const ownerOf = (id: string) => id.split("/", 1)[0]!;

/** OpenStreetMap puts several values in one field with semicolons. */
const first = (value: string | null) => value?.split(";")[0]?.trim() || null;

const roundKm = (meters: number) => Math.round(meters / 1000);
const roundMinutes = (value: number) => Math.max(5, Math.round(value / 5) * 5);

export const kmLabel = (km: number) => `${km.toLocaleString("en-GB")} km`;
export const nightsLabel = (nights: number) =>
  `${nights} ${nights === 1 ? "night" : "nights"}`;
export const timeLabel = (value: number, confirmed: boolean) =>
  `about ${minutes(value)}${confirmed ? "" : " (estimate)"}`;

function typeLabel(info: StopInfo): string | null {
  const type = first(info.subtype)?.replaceAll("_", " ");
  if (!type || type === info.kind) return null;
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function toItem(owner: string, info: StopInfo, detour?: number): Item {
  const type = typeLabel(info);
  return {
    id: `${owner}/${info.ref}`,
    kind: info.kind,
    name: first(info.name) ?? KIND_LABELS[info.kind],
    type,
    localName: first(info.local_name),
    location: info.location,
    detourMinutes: detour ?? null,
    alert: null,
  };
}

const isPass = (warning: JourneyWarning) => warning.type.startsWith("pass_");

export function warningText(warning: JourneyWarning, from: string): string {
  const place = warning.place_name ?? "a mountain pass";
  const open = warning.seasons
    .map((s) => windowLabel(s.start_month, s.end_month))
    .join(" and ");
  switch (warning.type) {
    case "pass_not_confirmed":
      return `This route crosses ${place}. We can't confirm that it will be open when you travel. Check locally before you leave.`;
    case "pass_out_of_season":
      return `This route crosses ${place}, which is usually open ${open}. It may be closed when you travel. Check locally before you leave.`;
    case "pass_seasonal":
      return `This route crosses ${place}, which is usually open ${open}. Check locally before you leave.`;
    case "jeep_needed":
      return "You need a jeep for this road.";
    case "drive_problem":
      return "A problem has been reported on this road. Check locally before you leave.";
    case "mountain_estimate":
      return "Mountain drives often take much longer than this estimate. Allow extra time and avoid driving after dark.";
    case "no_fuel_listed": {
      const start = roundKm(warning.from_meters ?? 0);
      const length = roundKm(
        (warning.to_meters ?? 0) - (warning.from_meters ?? 0),
      );
      return start === 0
        ? `Our map lists no fuel for about ${length} km after ${from}. Fill up before you leave.`
        : `Our map lists no fuel for about ${length} km, starting about ${start} km after ${from}. Fill up before then.`;
    }
    case "long_day":
      return `This means about ${minutes(roundMinutes(warning.drive_minutes ?? 0))} of driving in one day. Consider a night on the way.`;
  }
}

const TOP_ALERTS = new Set<JourneyWarning["type"]>([
  "pass_not_confirmed",
  "pass_out_of_season",
  "pass_seasonal",
  "jeep_needed",
  "drive_problem",
  "long_day",
]);

function pausesFor(id: string, leg: Leg, warnings: JourneyWarning[]): Pause[] {
  const item = (s: Suggestion) => toItem(id, s, s.detour_minutes);
  const pauses: Pause[] = [
    ...leg.breaks.map((b) => ({
      title: b.purpose === "fuel" ? "Fill up" : "Take a break",
      at: b.meters_from_leg_start,
      options: b.options.map(item),
    })),
    ...leg.sights.map((s) => ({
      title: null,
      at: s.meters_from_leg_start,
      options: [item(s)],
    })),
  ].sort((a, b) => a.at - b.at);

  // A place can be suggested twice, but it is one item with one marker.
  const seen = new Set<string>();
  const unique = pauses
    .map((pause) => ({
      ...pause,
      options: pause.options.filter(
        (o) => !seen.has(o.id) && Boolean(seen.add(o.id)),
      ),
    }))
    .filter((pause) => pause.options.length > 0);

  for (const warning of warnings.filter(isPass)) {
    if (!warning.place_ref || !warning.location) continue;
    const passId = `${id}/${warning.place_ref}`;
    const alert = warningText(warning, "");
    const known = unique.flatMap((p) => p.options).find((o) => o.id === passId);
    if (known) {
      known.kind = "pass";
      known.alert = alert;
    } else {
      // Travelling direct, passes aren't suggested as sights. Its position on the drive
      // isn't known here, so it goes first.
      unique.unshift({
        title: null,
        at: 0,
        options: [
          {
            id: passId,
            kind: "pass",
            name: warning.place_name ?? KIND_LABELS.pass,
            type: null,
            localName: null,
            location: warning.location,
            detourMinutes: null,
            alert,
          },
        ],
      });
    }
  }
  return unique;
}

export function toView(journey: Journey): JourneyView {
  const names = journey.stops.map((s) => first(s.name) ?? KIND_LABELS[s.kind]);
  const legs = journey.legs.map((leg, i): LegView => {
    const id = `leg-${i}`;
    const from = names[i] ?? "";
    const warnings = journey.warnings.filter((w) => w.leg === i);
    return {
      id,
      from,
      to: names[i + 1] ?? "",
      km: leg.distance_meters === null ? null : roundKm(leg.distance_meters),
      minutes:
        leg.drive_minutes === null ? null : roundMinutes(leg.drive_minutes),
      confirmed: leg.time_basis === "confirmed",
      problem: leg.reason && PROBLEMS[leg.reason],
      retry: leg.reason === "routing_unavailable",
      line: leg.line,
      pauses: pausesFor(id, leg, warnings),
      warnings: warnings.map((w) => warningText(w, from)),
    };
  });

  // Places already on the journey aren't suggested again around a stop.
  const onRoute = new Set([
    ...journey.stops.map((s) => s.ref),
    ...journey.legs.flatMap((l) =>
      [...l.sights, ...l.breaks.flatMap((b) => b.options)].map((s) => s.ref),
    ),
  ]);
  const last = journey.stops.length - 1;
  const latitudes = journey.stops.map((s) => s.location.lat);
  const middle = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  const stops = journey.stops.map((stop, i): StopView => {
    const id = `stop-${i}`;
    const nearby = (infos: StopInfo[]) =>
      infos.filter((s) => !onRoute.has(s.ref)).map((s) => toItem(id, s));
    return {
      id,
      role: i === 0 ? "start" : i === last ? "end" : "stop",
      number: i,
      nameSide: stop.location.lat > middle ? "left" : "right",
      name: names[i]!,
      localName: first(stop.local_name),
      nights: stop.nights,
      location: stop.location,
      stays: nearby(stop.stays),
      sights: nearby(stop.attractions),
    };
  });

  // Add up the rounded legs, so that the total matches what people see.
  const sum = (values: (number | null)[]) =>
    journey.totals
      ? values.reduce<number>((total, value) => total + (value ?? 0), 0)
      : null;
  return {
    title: `${names[0]} to ${names.at(-1)}`,
    stops,
    legs,
    km: sum(legs.map((l) => l.km)),
    minutes: sum(legs.map((l) => l.minutes)),
    confirmed: journey.totals?.time_basis === "confirmed",
    nights: stops.reduce((total, stop) => total + stop.nights, 0),
    alerts: journey.warnings
      .filter((w) => TOP_ALERTS.has(w.type))
      .map((w) => ({
        legId: `leg-${w.leg}`,
        text: warningText(w, names[w.leg] ?? ""),
      })),
  };
}

export function legItems(leg: LegView): Item[] {
  return leg.pauses.flatMap((pause) => pause.options);
}

/** What the map should bring into view for a selection. */
export function focusPoints(view: JourneyView, id: string): LonLat[] {
  const lonLat = (l: LatLon): LonLat => [l.lon, l.lat];
  const stop = view.stops.find((s) => s.id === id);
  if (stop) {
    return [stop, ...stop.sights, ...stop.stays].map((s) => lonLat(s.location));
  }
  const leg = view.legs.find((l) => l.id === id);
  if (leg) return leg.line;
  const item = [
    ...view.stops.flatMap((s) => [...s.sights, ...s.stays]),
    ...view.legs.flatMap(legItems),
  ].find((i) => i.id === id);
  return item ? [lonLat(item.location)] : [];
}

/** The first part of a route, from 0 (nothing) to 1 (all of it). */
export function partOfLines<T extends { points: LonLat[] }>(
  lines: T[],
  part: number,
): T[] {
  let left = Math.ceil(
    lines.reduce((sum, line) => sum + line.points.length, 0) * part,
  );
  return lines.map((line) => {
    const points = line.points.slice(0, Math.max(0, left));
    left -= line.points.length;
    return { ...line, points };
  });
}
