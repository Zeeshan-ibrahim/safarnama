import { render } from "@testing-library/react";
import { artKind, PlaceArt } from "./place-art";

const shapes = (category: string, seed: string) =>
  [
    ...render(
      <PlaceArt category={category} seed={seed} />,
    ).container.querySelectorAll("path"),
  ].map((path) => path.getAttribute("d"));

describe("PlaceArt", () => {
  it("picks a picture from the category, with a valley for the rest", () => {
    expect(artKind("natural lake")).toBe("lake");
    expect(artKind("Fortification")).toBe("fort");
    expect(artKind("mountain pass")).toBe("pass");
    expect(artKind("town")).toBe("valley");
    expect(artKind(null)).toBe("valley");
  });

  it("draws the same place the same way, and other places differently", () => {
    expect(shapes("lake", "a")).toEqual(shapes("lake", "a"));
    expect(shapes("lake", "a")).not.toEqual(shapes("lake", "b"));
  });

  it.each([
    "lake",
    "fort",
    "glacier",
    "pass",
    "valley",
    "desert",
    "rock",
    "city",
  ])("draws a %s without broken numbers", (category) => {
    expect(shapes(category, "a").join()).not.toMatch(/NaN|undefined/);
  });
});
