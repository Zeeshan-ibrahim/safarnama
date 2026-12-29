import { render, screen } from "@testing-library/react";
import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const links = () =>
  screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"))
    .slice(1); // the first is the logo

it("offers planning only to people who are signed in", () => {
  const { rerender } = render(<SiteHeader signedIn={false} />);
  expect(links()).toEqual(["/sign-in", "/create-account"]);
  rerender(<SiteHeader signedIn />);
  expect(links()).toEqual(["/plan", "/explore", "/account"]);
});
