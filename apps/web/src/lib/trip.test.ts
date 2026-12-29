import { journeyHref, parseJourney } from "./journey";
import { nextStep, parseAnswers, planHref } from "./trip";

const all = {
  from: "osm:node/1",
  to: "place:naran",
  by: "own",
  style: "explore",
} as const;

describe("trip answers", () => {
  it("come back from the address they were written to", () => {
    const params = Object.fromEntries(
      new URL(planHref(all), "http://x").searchParams,
    );
    expect(parseAnswers(params)).toEqual(all);
  });

  it("drops what isn't an answer, and a destination that is the start", () => {
    expect(
      parseAnswers({ from: "place:a", to: "place:a", by: "bus", style: "x" }),
    ).toEqual({ from: "place:a" });
    expect(parseAnswers({ from: "http://example.com" }).from).toBeUndefined();
  });

  it("asks the first open question, or the one being changed", () => {
    expect(nextStep({})).toBe("from");
    expect(nextStep({ from: all.from, by: "own" })).toBe("to");
    expect(nextStep(all, "to")).toBe("to");
    expect(nextStep(all)).toBeNull();
  });
});

describe("journeyHref", () => {
  it.each(["direct", "explore"] as const)("can be read back (%s)", (style) => {
    const stops = [
      { ref: "osm:node/1", nights: 0 },
      { ref: "place:naran", nights: 2 },
    ];
    const { searchParams } = new URL(journeyHref({ stops, style }), "http://x");
    expect(
      parseJourney({
        stop: searchParams.getAll("stop"),
        style: searchParams.get("style") ?? undefined,
      }),
    ).toEqual({ stops, style, month: null });
  });
});
