// What the landing page shows, all of it from our own data. Anything we can't load is left out.

import { getDestination, type Picture } from "./api";
import {
  EXAMPLE_JOURNEY,
  type Journey,
  planJourney,
  simplifyLine,
} from "./journey";

const KEEP_MS = 10 * 60_000;

/** Keeps a result for ten minutes, so visitors don't each wait for the same work. */
export function remember<T>(load: () => Promise<T | null>) {
  let kept: { value: Promise<T | null>; until: number } | null = null;
  return (now = Date.now()) => {
    if (!kept || kept.until <= now) {
      const value = load();
      const mine = { value, until: now + KEEP_MS };
      kept = mine;
      // A failure is worth trying again for the next visitor.
      void value.then((result) => {
        if (result === null && kept === mine) kept = null;
      });
    }
    return kept.value;
  };
}

export const getExample = remember<Journey>(async () => {
  const result = await planJourney(EXAMPLE_JOURNEY);
  if (!result.ok || !result.data.totals) return null;
  const legs = result.data.legs.map((leg) => ({
    ...leg,
    line: simplifyLine(leg.line, 0.003), // a small picture needs far less detail
  }));
  return { ...result.data, legs };
});

/** Which places to show. Their names and types come from the catalogue. */
const FEATURED: [destination: string, attraction: string][][] = [
  [
    ["gulmit", "attabad-lake"],
    ["karimabad", "baltit-fort"],
    ["gulmit", "passu-cones-viewpoint"],
  ],
  [
    ["naran", "lake-saiful-muluk"],
    ["naran", "babusar-pass"],
    ["naran", "lulusar-lake"],
  ],
  [
    ["skardu", "katpana-desert"],
    ["shigar", "shigar-fort"],
    ["skardu", "satpara-lake"],
  ],
];

export interface FeaturedRegion {
  name: string;
  places: {
    slug: string;
    name: string;
    category: string | null;
    picture: Picture | undefined;
    href: string;
  }[];
}

export const getFeatured = remember<FeaturedRegion[]>(async () => {
  const slugs = [...new Set(FEATURED.flat().map(([slug]) => slug))];
  const results = await Promise.all(slugs.map(getDestination));
  const found = new Map(
    results.flatMap((r) => (r.ok ? [[r.data.slug, r.data] as const] : [])),
  );
  const regions = FEATURED.flatMap((chosen) => {
    const places = chosen.flatMap(([slug, attraction]) => {
      const a = found.get(slug)?.attractions.find((x) => x.slug === attraction);
      return a
        ? [
            {
              slug: a.slug,
              name: a.name,
              category: a.category,
              picture: a.pictures[0],
              href: `/destinations/${slug}#${a.slug}`,
            },
          ]
        : [];
    });
    const name = found.get(chosen[0]![0])?.region.name;
    return name && places.length > 0 ? [{ name, places }] : [];
  });
  return regions.length > 0 ? regions : null;
});
