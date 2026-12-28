import { provenance } from "@/test-data";
import {
  confidenceNote,
  durationLabel,
  reasonLines,
  safeHttpUrl,
  verificationLabel,
  windowLabel,
} from "./format";

describe("format", () => {
  it("never shows a confidence claim or date for unverified records", () => {
    const p = { ...provenance, confidence: "high" as const };
    expect(verificationLabel(p)).toBe("Unverified");
    expect(confidenceNote(p)).toBeNull();
  });

  it("shows when a record was verified and any caution", () => {
    const p = {
      ...provenance,
      verification_status: "verified" as const,
      verified_at: "2026-10-01T00:00:00Z",
      confidence: "medium" as const,
    };
    expect(verificationLabel(p)).toBe("Verified 1 Oct 2026");
    expect(confidenceNote(p)).toMatch(/confirm before you travel/i);
  });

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
