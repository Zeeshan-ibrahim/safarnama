import { testJourney } from "@/journey-test-data";
import type { LonLat } from "./journey";
import { dayLabel, isTripId, previewOf } from "./trips";

describe("previewOf", () => {
  it("keeps the names and a line that is small enough", () => {
    const journey = testJourney();
    const winding = Array.from({ length: 5000 }, (_, i): LonLat => [
      70 + i / 1000 + Math.sin(i / 9) / 5,
      30 + i / 1000 + Math.cos(i / 7) / 5,
    ]);
    journey.legs[0]!.line = winding;
    const { stops, lines } = previewOf(journey);
    expect(stops.map((s) => s.name)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(lines[0]!.length).toBeGreaterThan(1);
    expect(lines[0]!.length).toBeLessThanOrEqual(60);
  });

  it("leaves out drives without a road", () => {
    const journey = testJourney();
    journey.legs[1]!.line = [];
    expect(previewOf(journey).lines).toHaveLength(1);
  });
});

it("counts days in Pakistan", () => {
  const now = new Date("2026-12-29T20:00:00Z"); // already the 30th there
  expect(dayLabel("2026-12-29T19:30:00Z", now)).toBe("today");
  expect(dayLabel("2026-12-29T18:00:00Z", now)).toBe("29 December 2026");
});

it("recognises trip ids", () => {
  expect(isTripId("0f8fad5b-d9cb-469f-a165-70867728950e")).toBe(true);
  expect(isTripId("../reviewers")).toBe(false);
  expect(isTripId(["a"])).toBe(false);
});
