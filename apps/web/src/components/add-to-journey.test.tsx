import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { testJourney } from "@/journey-test-data";
import type { Journey, JourneyRequest } from "@/lib/journey";
import {
  forgetJourney,
  lastJourney,
  rememberJourney,
} from "@/lib/last-journey";
import { AddToJourney } from "./add-to-journey";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const base = testJourney();
const journey: JourneyRequest = {
  stops: base.stops.map(({ ref, nights }) => ({ ref, nights })),
  style: "explore",
  month: 7,
};
const LAKE = { ref: "place:new-lake", name: "New Lake" };

const insertAt = <T,>(list: T[], index: number, item: T) => [
  ...list.slice(0, index),
  item,
  ...list.slice(index),
];

/** The planned journey with the lake at `index`, `minutes` longer than before. */
function withLake(
  index: number,
  minutes: number,
  reason?: "no_route",
): Journey {
  const stop = { ...base.stops[1]!, ...LAKE, nights: 0 };
  const leg = {
    ...base.legs[0]!,
    reason: reason ?? null,
    distance_meters: reason ? null : 1000,
    drive_minutes: reason ? null : minutes,
  };
  return {
    ...base,
    stops: insertAt(base.stops, index, stop),
    legs: insertAt(base.legs, index - 1, leg),
    totals: reason ? null : base.totals,
  };
}

function answer(
  handler: (path: string, body: { journey: JourneyRequest }) => unknown,
) {
  const mock = vi.fn(async (path: string, init: RequestInit) => {
    const result = handler(path, JSON.parse((init.body ?? "{}") as string));
    return typeof result === "number"
      ? new Response("{}", { status: result })
      : Response.json(result);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

const normal = (reason?: "no_route") =>
  answer((path, body) =>
    path.endsWith("/add")
      ? { index: 1, journey: withLake(1, 60, reason) }
      : body.journey.stops.length > journey.stops.length
        ? withLake(journey.stops.length, 30, reason)
        : base,
  );

function open(place = LAKE) {
  render(<AddToJourney place={place} />);
  fireEvent.click(screen.getByRole("button", { name: "Add to my journey" }));
}

beforeEach(() => {
  push.mockClear();
  forgetJourney();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});

describe("AddToJourney", () => {
  it("asks where to start when there is no journey", async () => {
    answer(() => [{ ...LAKE, ref: "osm:node/1", name: "Lahore", exact: true }]);
    open();
    expect(
      screen.getByRole("heading", { name: "Start a journey to New Lake" }),
    ).toBeVisible();
    const start = screen.getByRole("button", { name: "Start this journey" });
    fireEvent.click(start);
    expect(await screen.findByText("Tell us where you start.")).toBeVisible();
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "Lahore" },
    });
    fireEvent.click(start);
    await vi.waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/plan?from=osm:node/1&to=place:new-lake",
      ),
    );
  });

  it("offers both places it can go, with what each one adds", async () => {
    rememberJourney(journey);
    normal();
    open();
    const [between, last] = await screen.findAllByRole("radio");
    expect(between).toBeChecked();
    expect(between!.closest("label")).toHaveTextContent(
      /^Between Alpha and Beta.*about 1 h/,
    );
    expect(last!.closest("label")).toHaveTextContent(
      /as a new last stop.*about 30 min/,
    );
    fireEvent.click(last!);
    fireEvent.click(screen.getByRole("button", { name: "One night more" }));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Add to my journey" }).at(-1)!,
    );
    await vi.waitFor(() => expect(push).toHaveBeenCalled());
    const href = push.mock.calls[0]![0] as string;
    expect(href).toContain(
      `&stop=place:new-lake,1&month=7&show=${journey.stops.length}`,
    );
  });

  it("says so when the place is already in the journey", async () => {
    rememberJourney(journey);
    const mock = normal();
    const beta = base.stops[1]!;
    open({ ref: beta.ref, name: beta.name! });
    expect(
      screen.getByRole("heading", { name: "Beta is already in your journey" }),
    ).toBeVisible();
    expect(
      await screen.findByText("You stay there for 2 nights, after Alpha."),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "See it on the map" }),
    ).toHaveAttribute("href", expect.stringContaining("&show=1"));
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("doesn't add a place without a known road", async () => {
    rememberJourney(journey);
    normal("no_route");
    open();
    expect(
      await screen.findByText(/We don't know a road to New Lake/),
    ).toBeVisible();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("offers another try when the route can't be worked out", async () => {
    rememberJourney(journey);
    answer(() => 503);
    open();
    const again = await screen.findByRole("button", { name: "Try again" });
    normal();
    fireEvent.click(again);
    expect(await screen.findAllByRole("radio")).toHaveLength(2);
  });

  it("starts again when the last journey can't be planned any more", async () => {
    rememberJourney(journey);
    answer(() => 422);
    open();
    expect(
      await screen.findByText("Start a journey to New Lake"),
    ).toBeVisible();
    expect(lastJourney()).toBeNull();
  });

  it("doesn't go over the most stops a journey can have", () => {
    const stops = Array.from({ length: 10 }, (_, i) => ({
      ref: `place:stop-${i}`,
      nights: 0,
    }));
    rememberJourney({ ...journey, stops });
    normal();
    open();
    expect(screen.getByText(/already has 10 stops/)).toBeVisible();
  });
});

describe("the last journey", () => {
  it("is read back as it was", () => {
    rememberJourney(journey);
    expect(lastJourney()).toEqual(journey);
  });

  it("ignores anything that isn't a journey", () => {
    for (const bad of ["%", "/journey", "/journey?stop=<script>"]) {
      document.cookie = `safarnama_journey=${bad}; path=/`;
      expect(lastJourney()).toBeNull();
    }
  });
});
