import { fireEvent, render, screen } from "@testing-library/react";
import { EMPTY_FORM } from "@/lib/account";
import { SignUpForm } from "./forms";

const typed = { name: "New Person", email: "new@example.org" };
const submit = (container: HTMLElement) =>
  fireEvent.submit(container.querySelector("form")!);

describe("SignUpForm", () => {
  it("says that an admin has to approve the request", async () => {
    const signUp = vi
      .fn()
      .mockResolvedValue({ ...EMPTY_FORM, ...typed, done: true });
    const { container } = render(<SignUpForm signUp={signUp} />);
    submit(container);
    expect(
      await screen.findByText("Your request was sent"),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "An admin has to approve it",
    );
  });

  it("puts the problem beside its field and keeps what was typed", async () => {
    const signUp = vi.fn().mockResolvedValue({
      ...typed,
      attempt: 1,
      error: "Already used.",
      field: "email",
    });
    const { container } = render(<SignUpForm signUp={signUp} />);
    submit(container);
    expect(await screen.findByRole("alert")).toHaveTextContent("Already used.");
    const email = screen.getByLabelText("Email");
    expect(email).toHaveValue("new@example.org");
    expect(email).toHaveAccessibleDescription("Already used.");
    expect(screen.getByLabelText("Name")).toHaveValue("New Person");
  });

  it("can show the password", () => {
    render(<SignUpForm signUp={vi.fn()} />);
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
  });
});
