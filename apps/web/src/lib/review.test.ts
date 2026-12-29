import { errorMessage, initialValues, listHref, reviewBody } from "./review";

const none = {
  lat: null,
  lon: null,
  visit_min_minutes: null,
  visit_max_minutes: null,
  season_start: null,
  season_end: null,
  season_note: null,
  drive_minutes: null,
  access: null,
};
const base = { outcome: "confirmed", basis: "visited" };

describe("review", () => {
  it("joins hours and minutes, and leaves blanks out", () => {
    const body = reviewBody("drive:a:b", {
      ...base,
      access: "car",
      drive_hours: "2",
      drive_rest: "15",
      lat: " ",
    });
    expect(body.facts).toEqual({ access: "car", drive_minutes: 135 });
    expect(body.note).toBeUndefined();
  });

  it("splits a drive time back into hours and minutes", () => {
    const values = initialValues({ ...none, drive_minutes: 135 });
    expect([values.drive_hours, values.drive_rest]).toEqual(["2", "15"]);
    expect(initialValues(none).drive_hours).toBe("");
  });

  it("sends no values with a problem", () => {
    const body = reviewBody("place:a", {
      ...base,
      outcome: "problem",
      note: "Closed",
      lat: "1",
      lon: "2",
    });
    expect(body.facts).toEqual({});
    expect(body.note).toBe("Closed");
  });

  it("explains API errors in one sentence", () => {
    expect(errorMessage(422, { detail: "Enter the time." })).toBe(
      "Enter the time.",
    );
    expect(
      errorMessage(422, {
        detail: [{ loc: ["body"], msg: "Value error, Add the link." }],
      }),
    ).toBe("Add the link.");
    expect(
      errorMessage(422, {
        detail: [{ loc: ["body", "source_url"], msg: "Not a URL" }],
      }),
    ).toBe("Link: Not a URL");
    expect(errorMessage(401, { detail: "not_signed_in" })).toMatch(
      /sign in again/i,
    );
    expect(errorMessage(503, { detail: "database_unavailable" })).toMatch(
      /wasn't saved/,
    );
  });

  it("goes back to the same list of stops", () => {
    expect(listHref("stop", "drive:a:b", "fuel")).toBe(
      "/review?type=stop&drive=drive%3Aa%3Ab&kind=fuel",
    );
    expect(listHref("drive", "x", "y")).toBe("/review?type=drive");
  });
});
