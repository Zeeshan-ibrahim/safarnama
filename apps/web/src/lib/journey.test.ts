import { afterEach, vi } from "vitest";
import { testJourney } from "@/journey-test-data";
import {
  EXAMPLE_JOURNEY,
  type LonLat,
  parseJourney,
  planJourney,
  simplifyLine,
} from "./journey";

afterEach(() => vi.unstubAllGlobals());

describe("parseJourney", () => {
  it("shows the example when no stops are given", () => {
    expect(parseJourney({})).toBe(EXAMPLE_JOURNEY);
  });

  it("reads stops in order, nights, style and month", () => {
    expect(
      parseJourney({
        stop: ["osm:node/1", "place:naran,2"],
        style: "direct",
        month: "7",
      }),
    ).toEqual({
      stops: [
        { ref: "osm:node/1", nights: 0 },
        { ref: "place:naran", nights: 2 },
      ],
      style: "direct",
      month: 7,
    });
  });

  it("ignores a month that doesn't exist", () => {
    expect(
      parseJourney({ stop: ["place:a", "place:b"], month: "13" })?.month,
    ).toBeNull();
  });

  it.each([
    ["one stop", "place:naran"],
    ["an unknown kind of stop", ["place:naran", "http://example.com"]],
    ["the same stop twice in a row", ["place:naran", "place:naran,1"]],
    ["too many nights", ["place:naran,31", "place:hunza"]],
    ["too many stops", Array.from({ length: 11 }, (_, i) => `place:p${i}`)],
  ])("rejects %s", (_, stop) => {
    expect(parseJourney({ stop })).toBeNull();
  });
});

describe("simplifyLine", () => {
  it("drops points on a straight road, and keeps bends and both ends", () => {
    const line: LonLat[] = [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ];
    expect(simplifyLine(line)).toEqual([
      [0, 0],
      [0, 2],
      [2, 2],
    ]);
  });

  it("copes with empty lines and with loops back to the start", () => {
    expect(simplifyLine([])).toEqual([]);
    const loop: LonLat[] = [
      [0, 0],
      [0, 1],
      [0, 0],
    ];
    expect(simplifyLine(loop)).toEqual(loop);
  });
});

describe("planJourney", () => {
  it("posts the journey", async () => {
    const mock = vi.fn<typeof fetch>(async () => Response.json(testJourney()));
    vi.stubGlobal("fetch", mock);
    expect(await planJourney(EXAMPLE_JOURNEY)).toMatchObject({ ok: true });
    const [url, init] = mock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/journeys\/plan$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(EXAMPLE_JOURNEY);
  });

  it("reports a stop the API doesn't know", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ detail: "unknown_stop" }, { status: 422 }),
    );
    expect(await planJourney(EXAMPLE_JOURNEY)).toMatchObject({
      reason: "invalid_filter",
      code: "unknown_stop",
    });
  });
});
