import { changeLabel, NEW_REGION, placeBody } from "./changes";

const form = {
  name: "Made-up Falls",
  aliases: "Falls, آبشار، The Falls\n",
  category: "waterfall",
  parent: "town",
  region: NEW_REGION,
  region_name: "Made-up Valley",
  mountainous: "on",
  basis: "visited",
  source_url: " ",
};

describe("placeBody", () => {
  it("splits other names at English and Urdu commas", () => {
    expect(placeBody("attraction", form)).toEqual({
      name: "Made-up Falls",
      aliases: ["Falls", "آبشار", "The Falls"],
      category: "waterfall",
      parent: "town",
      basis: "visited",
      source_url: undefined,
      note: undefined,
    });
  });

  it("sends a new region only for a destination that needs one", () => {
    expect(placeBody("destination", form)).toMatchObject({
      new_region: { name: "Made-up Valley", mountainous: true },
    });
    const known = placeBody("destination", { ...form, region: "valley" });
    expect(known).toMatchObject({ region: "valley" });
    expect(known).not.toHaveProperty("new_region");
    expect(known).not.toHaveProperty("parent");
  });
});

it("says what changed", () => {
  expect(changeLabel({ kind: "attraction", name: "A" })).toBe("Added");
  expect(changeLabel({ hidden: true })).toBe("Hidden");
  expect(changeLabel({ name: "A", aliases: [] })).toBe(
    "Changed the name, other names",
  );
});
