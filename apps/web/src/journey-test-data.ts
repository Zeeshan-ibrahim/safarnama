import type { Journey, StopInfo, Suggestion } from "@/lib/journey";

const info = (
  ref: string,
  kind: StopInfo["kind"],
  name: string | null,
  subtype: string | null = null,
): StopInfo => ({
  ref,
  kind,
  subtype,
  name,
  local_name: null,
  location: { lat: 1, lon: 2 },
});

const suggestion = (
  stop: StopInfo,
  at: number,
  detour_minutes = 0,
): Suggestion => ({ ...stop, meters_from_leg_start: at, detour_minutes });

const warning = {
  leg: 1,
  place_ref: null,
  place_name: null,
  location: null,
  seasons: [],
  from_meters: null,
  to_meters: null,
  drive_minutes: null,
};

/** Fictional places. Two drives, one night on the way and a pass on the second drive. */
export function testJourney(): Journey {
  const pass = info("place:high-pass", "attraction", "High Pass", "pass");
  return {
    stops: [
      {
        ...info("osm:node/1", "town", "Alpha"),
        nights: 0,
        stays: [],
        attractions: [],
      },
      {
        ...info("place:beta", "destination", "Beta"),
        nights: 2,
        stays: ["One", "Two", "Three", "Four", "Five"].map((n, i) =>
          info(`osm:node/5${i}`, "stay", `Inn ${n}`, "guest_house"),
        ),
        attractions: [
          info("place:fort", "attraction", "Beta Fort", "fort"),
          pass,
        ],
      },
      {
        ...info("place:gamma", "destination", "Gamma"),
        nights: 0,
        stays: [],
        attractions: [],
      },
    ],
    legs: [
      {
        from_ref: "osm:node/1",
        to_ref: "place:beta",
        reason: null,
        distance_meters: 100_400,
        drive_minutes: 122,
        time_basis: "confirmed",
        access: "car",
        line: [
          [2, 1],
          [2, 2],
        ],
        breaks: [
          {
            purpose: "fuel",
            meters_from_leg_start: 60_000,
            options: [
              suggestion(info("osm:node/7", "fuel", null, "fuel"), 60_000, 3),
              suggestion(info("osm:node/8", "fuel", "Pump B", "fuel"), 61_000),
            ],
          },
        ],
        sights: [
          suggestion(info("osm:node/9", "viewpoint", "Ridge View"), 20_000),
        ],
        destinations: [info("place:delta", "destination", "Delta", "town")],
      },
      {
        from_ref: "place:beta",
        to_ref: "place:gamma",
        reason: null,
        distance_meters: 50_400,
        drive_minutes: 63,
        time_basis: "estimate",
        access: null,
        line: [
          [2, 2],
          [2, 3],
        ],
        breaks: [],
        sights: [suggestion(pass, 10_000)],
        destinations: [],
      },
    ],
    totals: {
      distance_meters: 150_800,
      drive_minutes: 185,
      time_basis: "estimate",
    },
    warnings: [
      {
        ...warning,
        type: "pass_not_confirmed",
        place_ref: "place:high-pass",
        place_name: "High Pass",
        location: pass.location,
      },
      {
        ...warning,
        type: "no_fuel_listed",
        from_meters: 0,
        to_meters: 111_947,
      },
    ],
    source: {
      engine: "Valhalla",
      engine_version: "3",
      map_source: "© OpenStreetMap contributors (ODbL)",
      map_date: "2026-12-28",
      calculated_at: "2026-12-29T00:00:00Z",
    },
  };
}
