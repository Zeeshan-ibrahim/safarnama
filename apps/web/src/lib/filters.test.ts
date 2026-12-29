import { apiQuery, hasFilters, pageHref, parseFilters } from "./filters";

describe("filters", () => {
  it("treats the form's blank fields as no filter", () => {
    const filters = parseFilters({ q: "  ", region: "", month: "" });
    expect(hasFilters(filters)).toBe(false);
    expect(apiQuery(filters).toString()).toBe("limit=24&offset=0");
  });

  it("keeps every tag once and pages by offset", () => {
    const filters = parseFilters({
      q: " lake ",
      tag: ["lakes", "culture", "lakes"],
      page: "3",
    });
    expect(apiQuery(filters).toString()).toBe(
      "q=lake&tag=lakes&tag=culture&limit=24&offset=48",
    );
  });

  it("passes unknown values on, so the API can reject them", () => {
    expect(apiQuery(parseFilters({ month: "99" })).get("month")).toBe("99");
  });

  it.each([
    ["0", 1],
    ["-2", 1],
    ["1.5", 1],
    ["abc", 1],
    ["999999", 400],
  ])("limits page %s to %i", (page, expected) => {
    expect(parseFilters({ page }).page).toBe(expected);
  });

  it("builds page links that keep the filters", () => {
    const filters = parseFilters({ month: "7", page: "2" });
    expect(pageHref(filters, 3)).toBe("/explore?month=7&page=3");
    expect(pageHref(filters, 1)).toBe("/explore?month=7");
    expect(pageHref(parseFilters({}), 1)).toBe("/explore");
  });
});
