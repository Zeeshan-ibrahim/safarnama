import { fireEvent, render, screen, within } from "@testing-library/react";
import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/app/account/actions", () => ({ signOut: vi.fn() }));

const main = () =>
  within(screen.getAllByRole("navigation", { name: "Main" })[0]!)
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

it("shows each role what it can use", () => {
  const { rerender } = render(<SiteHeader signedIn={false} account={null} />);
  expect(main()).toEqual(["/sign-in", "/create-account"]);

  const everyone = ["/plan", "/explore", "/trips"];
  for (const [role, staff] of [
    ["user", []],
    ["reviewer", ["/review"]],
    ["admin", ["/review", "/review/team"]],
    ["superadmin", ["/review", "/review/team"]],
  ] as const) {
    rerender(<SiteHeader signedIn account={{ name: "Person", role }} />);
    expect(main()).toEqual([...everyone, ...staff]);
  }
  rerender(<SiteHeader signedIn account={null} />);
  expect(main()).toEqual(everyone);
});

it("opens the phone menu with the same pages, and closes it with Escape", () => {
  render(<SiteHeader signedIn account={{ name: "Person", role: "admin" }} />);
  const button = screen.getByRole("button", { name: "Menu" });
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  expect(screen.getAllByRole("link", { name: "Team" })).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  expect(button).toHaveFocus();
});
