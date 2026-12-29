import { fireEvent, render, screen, within } from "@testing-library/react";
import type { Person } from "@/lib/account";
import { Team } from "./team";

const person: Person = {
  id: "1",
  name: "Asker",
  email: "asker@example.org",
  role: "user",
  status: "waiting",
  answers: 0,
  last_sign_in_at: null,
  created_at: "2026-12-29T00:00:00Z",
  is_you: false,
};
const people: Person[] = [
  person,
  {
    ...person,
    id: "2",
    name: "Boss",
    role: "admin",
    status: "active",
    is_you: true,
  },
  {
    ...person,
    id: "3",
    name: "Helper",
    role: "reviewer",
    status: "active",
    answers: 18,
  },
];

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});

function setup(result: object = { error: null }) {
  const change = vi.fn().mockResolvedValue(result);
  const invite = vi.fn().mockResolvedValue(result);
  render(<Team people={people} change={change} invite={invite} />);
  return { change, invite };
}
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("Team", () => {
  it("approves a request with the role the admin chose", async () => {
    const { change } = setup();
    press("Approve: Asker");
    expect(screen.getByRole("radio", { name: /^User/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /^Reviewer/ }));
    press("Approve");
    expect(
      await screen.findByText("Asker can sign in now."),
    ).toBeInTheDocument();
    expect(change).toHaveBeenCalledWith("1", "approve", "reviewer");
  });

  it("asks before blocking, and keeps the box open when it fails", async () => {
    const { change } = setup({ error: "Not possible." });
    press("Block: Helper");
    expect(change).not.toHaveBeenCalled();
    const box = screen.getByRole("dialog");
    expect(box).toHaveTextContent("Their answers stay in use.");
    press("Block Helper");
    expect(await within(box).findByRole("alert")).toHaveTextContent(
      "Not possible.",
    );
  });

  it("shows a new link once, with the code after the #", async () => {
    setup({ error: null, token: "made-up-code" });
    press("New link: Helper");
    press("Make a new link");
    expect(await screen.findByLabelText("Private link")).toHaveValue(
      `${window.location.origin}/review/set-password#made-up-code`,
    );
  });

  it("offers no way to change your own account", () => {
    setup();
    expect(screen.queryByRole("button", { name: /Boss/ })).toBeNull();
  });
});
