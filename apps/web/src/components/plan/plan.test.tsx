import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { StartForm } from "@/components/landing/start-form";
import type { PlaceOption } from "@/lib/places";
import { Question } from "./question";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const option = (name: string, extra: Partial<PlaceOption> = {}) =>
  ({
    ref: `place:${name.toLowerCase()}`,
    kind: "town",
    name,
    local_name: null,
    category: null,
    region: null,
    near: null,
    exact: false,
    ...extra,
  }) satisfies PlaceOption;

const PLACES = [
  option("Alpha", { ref: "osm:node/1", kind: "city" }),
  option("Beta", { near: "Alpha" }),
  option("Twin", { ref: "osm:node/2", near: "Alpha" }),
  option("Twin", { ref: "osm:node/3", near: "Omega" }),
];

beforeEach(() => {
  push.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const q = new URL(url, "http://x").searchParams.get("q")!.toLowerCase();
      const found = PLACES.filter((p) => p.name.toLowerCase().includes(q));
      return Response.json(
        found.map((p) => ({ ...p, exact: p.name.toLowerCase() === q })),
      );
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), {
    target: { value },
  });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("StartForm", () => {
  it("picks a suggestion with the keyboard and skips to the open questions", async () => {
    render(<StartForm />);
    type("From", "alpha");
    type("To", "be");
    const field = screen.getByRole("combobox", { name: "To" });
    expect(await screen.findByText("Town near Alpha")).toBeVisible();
    fireEvent.keyDown(field, { key: "ArrowDown" });
    expect(field).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: /Beta/ }).id,
    );
    fireEvent.keyDown(field, { key: "Enter" });
    expect(field).toHaveValue("Beta");
    press("Plan my journey");
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/plan?from=osm:node/1&to=place:beta"),
    );
  });

  it.each([
    ["Nowhere", "We don't know that place yet. Try a nearby town."],
    ["Twin", "Choose a place from the list."],
    ["Alpha", /You start and end in the same place/],
  ])("doesn't go on when To is %s", async (to, message) => {
    render(<StartForm />);
    type("From", "Alpha");
    type("To", to);
    press("Plan my journey");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("combobox", { name: "To" })).toBeInvalid();
    expect(push).not.toHaveBeenCalled();
  });

  it("leaves empty fields for the questions", async () => {
    render(<StartForm />);
    press("Plan my journey");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/plan"));
  });
});

describe("Question", () => {
  const answers = { from: "osm:node/1" };
  const places = { from: PLACES[0] };

  it("asks for a destination before going on, then keeps the other answers", async () => {
    render(<Question step="to" answers={answers} places={places} />);
    press("Continue");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Choose where you want to go, then continue.",
    );
    press("Naran");
    press("Continue");
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/plan?from=osm:node/1&to=place:naran"),
    );
  });

  it("can't choose public transport yet", () => {
    render(<Question step="by" answers={answers} places={places} />);
    expect(
      screen.getByRole("radio", { name: /Public transport/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /Rental car/ }));
    press("Continue");
    expect(push).toHaveBeenCalledWith("/plan?from=osm:node/1&by=rental");
  });

  it("sends only a rough position to find the nearest town", async () => {
    const sent = vi.fn(async () => Response.json(PLACES[1]));
    vi.stubGlobal("fetch", sent);
    vi.stubGlobal("navigator", {
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({
            coords: { latitude: 1.23456, longitude: 6.54321 },
          } as GeolocationPosition),
      },
    });
    render(<Question step="from" answers={{}} places={{}} />);
    press("Use my location");
    await waitFor(() =>
      expect(screen.getByRole("combobox")).toHaveValue("Beta"),
    );
    expect(sent).toHaveBeenCalledWith(
      "/api/places/nearest",
      expect.objectContaining({ body: '{"lat":1.23,"lon":6.54}' }),
    );
  });
});
