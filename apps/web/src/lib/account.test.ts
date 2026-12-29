import { safeNext, signInHref } from "./account";

it("returns to our own pages only", () => {
  expect(safeNext("/plan?from=place:naran&x=1#a")).toBe(
    "/plan?from=place:naran&x=1#a",
  );
  for (const bad of [
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "plan",
    "",
    ["/plan"],
    undefined,
  ]) {
    expect(safeNext(bad)).toBeNull();
  }
});

it("keeps everything that was in the address", () => {
  const href = signInHref("/journey", {
    stop: ["osm:node/1", "place:naran,2"],
    style: "direct",
    month: undefined,
  });
  const next = new URL(href, "http://x").searchParams.get("next")!;
  const url = new URL(next, "http://x");
  expect(url.pathname).toBe("/journey");
  expect(url.searchParams.getAll("stop")).toEqual([
    "osm:node/1",
    "place:naran,2",
  ]);
  expect(url.searchParams.get("style")).toBe("direct");
  expect(url.searchParams.has("month")).toBe(false);
  expect(signInHref("/explore")).toBe("/sign-in?next=%2Fexplore");
});
