// Changes to a journey's stops. The start stays first. Everything else can move.

import { minutes } from "./format";
import { MAX_STOPS, type Stop } from "./journey";

export const MAX_NIGHTS = 30;

/** Two visits in a row to one place are one visit. This keeps the longer one. */
function joinRepeats(stops: Stop[]): Stop[] {
  return stops.reduce<Stop[]>((joined, stop) => {
    const last = joined.at(-1);
    if (last?.ref !== stop.ref) return [...joined, stop];
    const nights = Math.max(last.nights, stop.nights);
    return [...joined.slice(0, -1), { ...stop, nights }];
  }, []);
}

export const isFull = (stops: Stop[]) => stops.length >= MAX_STOPS;

/** Null when the move isn't possible. */
export function moveStop(
  stops: Stop[],
  from: number,
  to: number,
): Stop[] | null {
  const moving = stops[from];
  if (!moving || from < 1 || to < 1 || to >= stops.length || from === to) {
    return null;
  }
  const rest = stops.filter((_, i) => i !== from);
  const moved = [...rest.slice(0, to), moving, ...rest.slice(to)];
  return joinRepeats(moved).length === moved.length ? moved : null;
}

/** Null when nothing would be left to drive. */
export function removeStop(stops: Stop[], index: number): Stop[] | null {
  if (index < 1) return null;
  const left = joinRepeats(stops.filter((_, i) => i !== index));
  return left.length >= 2 ? left : null;
}

export const setNights = (stops: Stop[], index: number, nights: number) =>
  stops.map((stop, i) =>
    i === index
      ? { ...stop, nights: Math.min(MAX_NIGHTS, Math.max(0, nights)) }
      : stop,
  );

export const insertStop = (stops: Stop[], index: number, stop: Stop) => [
  ...stops.slice(0, index),
  stop,
  ...stops.slice(index),
];

/** "Drive time is about 25 min longer." Null when either time isn't known. */
export function timeChange(
  before: number | null,
  after: number | null,
): string | null {
  if (before === null || after === null) return null;
  const change = after - before;
  if (change === 0) return "Drive time is about the same.";
  return `Drive time is about ${minutes(Math.abs(change))} ${change > 0 ? "longer" : "shorter"}.`;
}
