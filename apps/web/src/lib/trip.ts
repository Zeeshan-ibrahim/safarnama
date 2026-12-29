// The answers that start a journey. They live in the address, so going back, refreshing and
// sharing all keep them.

import type { SearchParams } from "./filters";
import { isRef } from "./journey";

export interface Answers {
  from?: string;
  to?: string;
  by?: "own" | "rental";
  style?: "direct" | "explore";
}

export const STEPS = ["from", "to", "by", "style"] as const;
export type Step = (typeof STEPS)[number];

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

function oneOf<T extends string>(
  value: string | undefined,
  options: readonly T[],
): T | undefined {
  return options.find((option) => option === value);
}

/** Reads `?from=osm:node/1&to=place:naran&by=own&style=explore`. Anything else is dropped. */
export function parseAnswers(params: SearchParams): Answers {
  const place = (name: string) => {
    const value = one(params[name]);
    return value && isRef(value) ? value : undefined;
  };
  const from = place("from");
  const to = place("to");
  return {
    from,
    to: to === from ? undefined : to,
    by: oneOf(one(params.by), ["own", "rental"]),
    style: oneOf(one(params.style), ["direct", "explore"]),
  };
}

export const parseStep = (params: SearchParams) =>
  oneOf(one(params.change), STEPS);

/** The question to ask now: the one being changed, or the first without an answer. */
export function nextStep(answers: Answers, change?: Step): Step | null {
  return change ?? STEPS.find((step) => !answers[step]) ?? null;
}

export function planHref(answers: Answers, change?: Step): string {
  const parts = STEPS.flatMap((step) =>
    answers[step] ? [`${step}=${answers[step]}`] : [],
  );
  if (change) parts.push(`change=${change}`);
  return parts.length ? `/plan?${parts.join("&")}` : "/plan";
}
