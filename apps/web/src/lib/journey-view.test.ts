import { testJourney } from "@/journey-test-data";
import type { LonLat } from "./journey";
import {
  focusPoints,
  legItems,
  toView,
  warningText,
  partOfLines,
  stopLooks,
} from "./journey-view";

describe("toView", () => {
  it("numbers the nights and the destination, not pass-through stops", () => {
    const numbers = (nights: number[]) =>
      stopLooks(
        nights.map((n) => ({ nights: n, kind: "town", subtype: null })),
      ).map((s) => s.number);
    expect(numbers([0, 1, 2, 0])).toEqual([null, 1, 2, 3]);
    expect(numbers([0, 1, 0, 0])).toEqual([null, 1, null, 2]);
  });

  it("adds up what people see on each drive", () => {
    const view = toView(testJourney());
    expect(view.legs.map((l) => [l.km, l.minutes])).toEqual([
      [100, 120],
      [50, 65],
    ]);
    expect([view.km, view.minutes, view.nights]).toEqual([150, 185, 2]);
  });

  it("gives no totals when a drive has no road", () => {
    const journey = testJourney();
    Object.assign(journey.legs[1]!, {
      reason: "no_route",
      distance_meters: null,
      drive_minutes: null,
      time_basis: null,
      line: [],
    });
    journey.totals = null;
    const view = toView(journey);
    expect([view.km, view.minutes]).toEqual([null, null]);
    expect(view.legs[1]!.problem).toMatch(/isn't in the totals/);
    expect(view.legs[1]!.km).toBeNull();
  });

  it("lists suggestions in travel order and names an unnamed one by its kind", () => {
    const [leg] = toView(testJourney()).legs;
    expect(legItems(leg!).map((i) => i.name)).toEqual([
      "Ridge View",
      "Fuel",
      "Pump B",
    ]);
  });

  it("shows a place once when two breaks suggest it", () => {
    const journey = testJourney();
    journey.legs[0]!.breaks.push(journey.legs[0]!.breaks[0]!);
    expect(legItems(toView(journey).legs[0]!)).toHaveLength(3);
  });

  it("doesn't repeat a place on the drive as something near a stop", () => {
    const view = toView(testJourney());
    expect(view.stops[1]!.sights.map((s) => s.name)).toEqual(["Beta Fort"]);
  });

  it("marks the pass, even when it isn't suggested as a sight", () => {
    const journey = testJourney();
    const known = legItems(toView(journey).legs[1]!);
    expect(known).toHaveLength(1);
    expect(known[0]).toMatchObject({ kind: "pass", name: "High Pass" });
    expect(known[0]!.alert).toMatch(/can't confirm/);

    journey.legs[1]!.sights = [];
    expect(legItems(toView(journey).legs[1]!)).toMatchObject([
      { id: "leg-1/place:high-pass", kind: "pass" },
    ]);
  });

  it("puts the pass at the top but leaves fuel with its drive", () => {
    const view = toView(testJourney());
    expect(view.alerts).toHaveLength(1);
    expect(view.legs[1]!.warnings).toHaveLength(2);
    expect(view.legs[1]!.warnings[1]).toBe(
      "Our map lists no fuel for about 112 km after Beta. Fill up before you leave.",
    );
  });

  it("names the open months of a pass", () => {
    const [pass] = testJourney().warnings;
    expect(
      warningText(
        {
          ...pass!,
          type: "pass_out_of_season",
          seasons: [{ start_month: 6, end_month: 10 }],
        },
        "",
      ),
    ).toMatch(/usually open June to October/);
  });
});

describe("focusPoints", () => {
  it("covers a stop with everything around it, a whole drive, or one place", () => {
    const view = toView(testJourney());
    expect(focusPoints(view, "stop-1")).toHaveLength(7);
    expect(focusPoints(view, "leg-0")).toEqual(view.legs[0]!.line);
    expect(focusPoints(view, "leg-0/osm:node/9")).toEqual([[2, 1]]);
    expect(focusPoints(view, "nothing")).toEqual([]);
  });
});

describe("partOfLines", () => {
  const lines = [
    {
      id: "a",
      points: [
        [0, 0],
        [1, 0],
      ] as LonLat[],
    },
    {
      id: "b",
      points: [
        [1, 0],
        [2, 0],
      ] as LonLat[],
    },
  ];
  it("grows from the start to the end", () => {
    const sizes = (part: number) =>
      partOfLines(lines, part).map((l) => l.points.length);
    expect([sizes(0), sizes(0.5), sizes(0.75), sizes(1)]).toEqual([
      [0, 0],
      [2, 0],
      [2, 1],
      [2, 2],
    ]);
  });
});
