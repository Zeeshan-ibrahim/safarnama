import { durationLabel, reasonLines, safeHttpUrl, windowLabel } from "./format";

describe("format", () => {
  it("formats durations and season windows", () => {
    expect(durationLabel(45, 90)).toBe("45 min to 1 h 30 min");
    expect(durationLabel(60, 120)).toBe("1 h to 2 h");
    expect(windowLabel(11, 3)).toBe("November to March");
    expect(windowLabel(7, 7)).toBe("July");
  });

  it("groups match reasons by filter", () => {
    const place = { place_slug: "x", place_name: "Lake" };
    expect(
      reasonLines(
        [
          { filter: "tag", value: "lakes", ...place },
          { filter: "tag", value: "lakes", ...place, place_name: "Pond" },
          { filter: "month", value: "7", ...place },
        ],
        [{ slug: "lakes", label: "Lakes" }],
      ),
    ).toEqual(["Lakes: Lake, Pond", "In season in July: Lake"]);
  });

  it("only links to web addresses", () => {
    expect(safeHttpUrl("https://example.org")).toBe("https://example.org");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("nonsense")).toBeNull();
  });
});
