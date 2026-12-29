import { render, screen } from "@testing-library/react";
import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const links = () =>
  screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"))
    .slice(1); // the first is the logo

it("shows each role what it can use", () => {
  const { rerender } = render(<SiteHeader signedIn={false} role={null} />);
  expect(links()).toEqual(["/sign-in", "/create-account"]);

  const everyone = ["/plan", "/explore"];
  for (const [role, staff] of [
    ["user", []],
    ["reviewer", ["/review"]],
    ["admin", ["/review", "/review/team"]],
    ["superadmin", ["/review", "/review/team"]],
    [null, []],
  ] as const) {
    rerender(<SiteHeader signedIn role={role} />);
    expect(links()).toEqual([...everyone, ...staff, "/account"]);
  }
});
