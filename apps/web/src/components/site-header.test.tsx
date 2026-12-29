import { render, screen } from "@testing-library/react";
import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

afterEach(() => {
  document.cookie = "signed_in=; max-age=0";
});

it("offers to sign in, until someone has", () => {
  const { unmount } = render(<SiteHeader />);
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/sign-in",
  );
  unmount();
  document.cookie = "signed_in=1";
  render(<SiteHeader />);
  expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute(
    "href",
    "/account",
  );
});
