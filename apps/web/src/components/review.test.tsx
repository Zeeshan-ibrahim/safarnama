import { fireEvent, render, screen } from "@testing-library/react";
import type { ReviewItem } from "@/lib/review";
import { SetPasswordForm, SignInForm } from "./account/forms";
import { ReviewForm } from "./review-form";
import { ReviewList } from "./review-list";

const item: ReviewItem = {
  ref: "place:a",
  type: "attraction",
  title: "Done Lake",
  subtitle: "Fictional Town",
  status: "confirmed",
  hidden: false,
  reviewer: "Tester",
  reviewed_at: "2026-12-01T00:00:00Z",
};

describe("ReviewList", () => {
  it("shows progress and puts unchecked items first", () => {
    render(
      <ReviewList
        items={[
          item,
          { ...item, ref: "place:b", title: "Open Lake", status: "open" },
        ]}
      />,
    );
    expect(screen.getByText("1 of 2 checked")).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Open Lake",
      "Done Lake",
    ]);
  });
});

describe("ReviewForm", () => {
  const save = vi.fn();

  it("asks only what fits the item", () => {
    render(
      <ReviewForm
        type="drive"
        initial={{ outcome: "confirmed" }}
        save={save}
      />,
    );
    expect(screen.getByLabelText("Hours")).toBeInTheDocument();
    expect(screen.queryByLabelText("Latitude")).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("There is no road to it"));
    expect(screen.queryByLabelText("Hours")).not.toBeInTheDocument();
  });

  it("requires a link for online checks and a note for problems", () => {
    render(
      <ReviewForm type="stop" initial={{ outcome: "confirmed" }} save={save} />,
    );
    fireEvent.click(screen.getByLabelText("I checked online"));
    expect(screen.getByLabelText("Link you checked")).toBeRequired();
    fireEvent.click(screen.getByLabelText(/^Problem/));
    expect(screen.getByLabelText(/^What is wrong/)).toBeRequired();
  });

  it("keeps what was typed when saving fails", async () => {
    save.mockResolvedValue({
      attempt: 1,
      error: "Add the link you checked.",
      values: { outcome: "confirmed", note: "Typed", lat: "1.5" },
    });
    const { container } = render(
      <ReviewForm
        type="destination"
        initial={{ outcome: "confirmed" }}
        save={save}
      />,
    );
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not saved. Add the link you checked.",
    );
    expect(screen.getByLabelText(/^Note for the team/)).toHaveValue("Typed");
    expect(screen.getByLabelText("Latitude")).toHaveValue(1.5);
  });
});

describe("sign-in forms", () => {
  it("keeps the email but not the password when signing in fails", async () => {
    const signIn = vi
      .fn()
      .mockResolvedValue({ error: "Wrong.", email: "person@example.org" });
    const { container } = render(<SignInForm signIn={signIn} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong.");
    expect(screen.getByLabelText("Email")).toHaveValue("person@example.org");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("sends the invite code from the end of the link", async () => {
    window.location.hash = "#made-up-code";
    const setPassword = vi.fn().mockResolvedValue("Not valid.");
    const { container } = render(<SetPasswordForm setPassword={setPassword} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Not valid.");
    expect(setPassword.mock.calls[0]![1].get("token")).toBe("made-up-code");
  });
});
