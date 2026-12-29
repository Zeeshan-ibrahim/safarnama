import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useEffect, useMemo, useState } from "react";
import { beforeEach, vi } from "vitest";
import { testJourney } from "@/journey-test-data";
import type { Journey, JourneyRequest } from "@/lib/journey";
import { parseJourney } from "@/lib/journey";
import { forgetJourney, lastJourney, lastTrip } from "@/lib/last-journey";
import type { OpenTrip } from "@/lib/trips";
import { JourneyScreen } from "./journey-screen";
import type { MapCanvasProps } from "./map-canvas";

const refresh = vi.fn();
const push = vi.fn();
// Stands in for the server: a new address brings a new journey.
let visit: (href: string) => void = () => undefined;
const replace = vi.fn((href: string) => visit(href));
const router = { refresh, push, replace };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

let map: MapCanvasProps;
vi.mock("./map-canvas", () => ({
  default: (props: MapCanvasProps) => {
    map = props;
    return props.markers.map((m) => <div key={m.id}>{m.content}</div>);
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  visit = () => undefined;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Element.prototype.scrollTo = vi.fn();
});

const requestFor = (journey: Journey): JourneyRequest => ({
  stops: journey.stops.map(({ ref, nights }) => ({ ref, nights })),
  style: "explore",
  month: null,
});

async function open(journey = testJourney()) {
  render(<JourneyScreen request={requestFor(journey)} journey={journey} />);
  await screen.findByRole("button", { name: "Stop 1: Beta" });
  return {
    onMap: within(screen.getByRole("region", { name: "Map" })),
    list: within(screen.getByRole("list", { name: "Itinerary" })),
  };
}

const pressed = (element: HTMLElement) => element.getAttribute("aria-pressed");

describe("JourneyScreen", () => {
  it("opens the stop that a link asks for", async () => {
    const journey = testJourney();
    render(
      <JourneyScreen
        request={requestFor(journey)}
        journey={journey}
        show={1}
      />,
    );
    const marker = await screen.findByRole("button", { name: "Stop 1: Beta" });
    expect(pressed(marker)).toBe("true");
    expect(map.focus?.id).toBe("stop-1");
  });

  it("remembers someone's own journey, but not the example or a shared one", () => {
    forgetJourney();
    const journey = testJourney();
    const request = requestFor(journey);
    const { rerender } = render(
      <JourneyScreen request={request} journey={journey} shared />,
    );
    expect(lastJourney()).toBeNull();
    rerender(<JourneyScreen request={request} journey={journey} own />);
    expect(lastJourney()).toEqual(request);
  });

  it("opens a stop's details in the itinerary when its marker is clicked", async () => {
    const { onMap, list } = await open();
    expect(list.queryByText("Places to stay nearby")).toBeNull();
    const marker = onMap.getByRole("button", { name: "Stop 1: Beta" });
    fireEvent.click(marker);
    expect(pressed(marker)).toBe("true");
    expect(
      pressed(list.getByRole("button", { name: /^Beta\s*2 nights/ })),
    ).toBe("true");
    expect(list.getByText("Places to stay nearby")).toBeVisible();
    expect(list.getByRole("button", { name: /Beta Fort/ })).toBeVisible();
    expect(map.focus?.id).toBe("stop-1");
  });

  it("selects the marker when a row is clicked, and clears both on a second click", async () => {
    const { onMap, list } = await open();
    const row = list.getByRole("button", { name: /^Beta\s*2 nights/ });
    fireEvent.click(row);
    fireEvent.click(list.getByRole("button", { name: /Beta Fort/ }));
    const fort = onMap.getByRole("button", { name: "Attraction: Beta Fort" });
    expect(pressed(fort)).toBe("true");
    expect(pressed(row)).toBe("false");
    expect(map.focus?.id).toBe("stop-1/place:fort");
    fireEvent.click(fort);
    expect(map.focus).toBeNull();
    expect(onMap.queryByRole("button", { name: /Beta Fort/ })).toBeNull();
  });

  it("highlights the marker while its row is pointed at", async () => {
    const { list } = await open();
    const layer = () => map.markers.find((m) => m.id === "stop-1")!.layer;
    const before = layer();
    fireEvent.mouseEnter(
      list.getByRole("button", { name: /^Beta\s*2 nights/ }),
    );
    expect(layer()).toBeGreaterThan(before);
  });

  it("opens a drive when its road is clicked, with every choice on the map", async () => {
    const { onMap, list } = await open();
    expect(onMap.queryByRole("button", { name: "Fuel: Pump B" })).toBeNull();
    fireEvent.click(
      list.getByRole("button", { name: "Drive from Alpha to Beta" }),
    );
    expect(map.selectedLine).toBe("leg-0");
    expect(onMap.getByRole("button", { name: "Fuel: Pump B" })).toBeVisible();
    expect(list.getByText("Fill up: pick one")).toBeVisible();
  });

  it("shows a place far down a list when it is picked on the map", async () => {
    const { onMap, list } = await open();
    fireEvent.click(onMap.getByRole("button", { name: "Stop 1: Beta" }));
    expect(list.queryByRole("button", { name: /Inn Five/ })).toBeNull();
    fireEvent.click(onMap.getByRole("button", { name: /Inn Five/ }));
    expect(list.getByRole("button", { name: /Inn Five/ })).toBeVisible();
  });

  it("hides a kind of stop on the map only", async () => {
    const { onMap } = await open();
    fireEvent.click(screen.getByRole("checkbox", { name: "Viewpoint" }));
    expect(onMap.queryByRole("button", { name: /Ridge View/ })).toBeNull();
    expect(onMap.getByRole("button", { name: /High Pass/ })).toBeVisible();
    expect(
      screen.queryByRole("checkbox", { name: "Mountain pass" }),
    ).toBeNull();
  });

  it("shows the pass warning and marks times as estimates", async () => {
    await open();
    expect(screen.getAllByText(/crosses High Pass/)).toHaveLength(2);
    expect(
      screen.getByText(
        "150 km · about 3 h 5 min (estimate) driving · 2 nights",
      ),
    ).toBeVisible();
  });

  it("keeps the itinerary when the map fails", async () => {
    const { list } = await open();
    act(() => map.onError());
    expect(screen.getByRole("alert")).toHaveTextContent(/map can't load/);
    expect(
      list.getByRole("button", { name: /^Beta\s*2 nights/ }),
    ).toBeVisible();
  });

  it("offers another try when routes can't be worked out", async () => {
    const journey = testJourney();
    for (const leg of journey.legs) {
      Object.assign(leg, {
        reason: "routing_unavailable",
        distance_meters: null,
        drive_minutes: null,
        line: [],
        breaks: [],
        sights: [],
      });
    }
    journey.totals = null;
    await open(journey);
    expect(screen.getByText(/There is no total/)).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Try the route again" }),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });
});

/** The test journey with other stops. Each drive takes an hour more than the last. */
function planned({ stops }: JourneyRequest): Journey {
  const base = testJourney();
  const known = [
    ...base.stops,
    { ...base.stops[2]!, ref: "place:delta", name: "Delta" },
  ];
  const legs = stops.slice(1).map((_, i) => ({
    ...base.legs[1]!,
    sights: [],
    drive_minutes: 60 * (i + 1),
  }));
  return {
    ...base,
    stops: stops.map(({ ref, nights }) => ({
      ...known.find((s) => s.ref === ref)!,
      nights,
    })),
    legs,
    warnings: [],
    totals: {
      distance_meters: 1,
      drive_minutes: 1,
      time_basis: "estimate",
    },
  };
}

function Site({
  trip,
  start,
  answer,
}: {
  trip?: OpenTrip | null;
  start: string;
  answer: typeof planned;
}) {
  const [href, setHref] = useState(start);
  useEffect(() => {
    visit = setHref;
  }, []);
  const params = new URL(href, "http://x").searchParams;
  const request = parseJourney({ stop: params.getAll("stop") })!;
  const journey = useMemo(
    () => answer(parseJourney({ stop: params.getAll("stop") })!),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [href],
  );
  return (
    <JourneyScreen
      request={request}
      journey={journey}
      own={trip !== undefined}
      trip={trip}
    />
  );
}

const START = "/journey?stop=osm:node/1&stop=place:beta,2&stop=place:gamma";

async function edit(answer = planned) {
  render(<Site start={START} answer={answer} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  return within(await screen.findByRole("list", { name: "Stops" }));
}
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("editing a journey", () => {
  it("removes a stop, says what changed, and brings it back", async () => {
    const list = await edit();
    fireEvent.click(list.getByRole("button", { name: "Remove Beta" }));
    expect(replace).toHaveBeenLastCalledWith(
      "/journey?stop=osm:node/1&stop=place:gamma",
      { scroll: false },
    );
    expect(
      await screen.findByText("Removed Beta. Drive time is about 2 h shorter."),
    ).toBeVisible();
    // Two stops are the least a journey can have.
    expect(list.getByRole("button", { name: "Remove Gamma" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    press("Undo");
    await waitFor(() =>
      expect(list.getByRole("button", { name: "Remove Beta" })).toBeVisible(),
    );
    expect(replace).toHaveBeenLastCalledWith(START, { scroll: false });
  });

  it("changes the order with the arrows, but never the start", async () => {
    const list = await edit();
    const up = list.getByRole("button", { name: "Move Beta up" });
    expect(up).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(up);
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(list.getByRole("button", { name: "Move Beta down" }));
    expect(replace).toHaveBeenLastCalledWith(
      "/journey?stop=osm:node/1&stop=place:gamma&stop=place:beta,2",
      { scroll: false },
    );
    expect(await screen.findByText(/^Moved Beta\./)).toBeVisible();
  });

  it("makes a stop without nights a pass-through stop", async () => {
    const list = await edit();
    const beta = within(list.getByRole("group", { name: "Nights in Beta" }));
    fireEvent.click(beta.getByRole("button", { name: "One night less" }));
    fireEvent.click(beta.getByRole("button", { name: "One night less" }));
    expect(list.getByText("Pass-through stop")).toBeVisible();
    expect(replace).toHaveBeenLastCalledWith(
      "/journey?stop=osm:node/1&stop=place:beta&stop=place:gamma",
      { scroll: false },
    );
    expect(await screen.findByText("No nights in Beta.")).toBeVisible();
  });

  it("keeps the last route and the change when the new one fails", async () => {
    await edit((request) => {
      const journey = planned(request);
      if (request.stops.length === 2) {
        journey.legs[0]!.reason = "routing_unavailable";
      }
      return journey;
    });
    press("Remove Beta");
    expect(
      (await screen.findAllByText(/couldn't work out the new route/)).length,
    ).toBeGreaterThan(0);
    expect(map.lines).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Remove Beta" })).toBeNull();
    press("Undo the last change");
    expect(
      await screen.findByRole("button", { name: "Remove Beta" }),
    ).toBeVisible();
  });

  it("offers a way back when a change leaves a drive without a road", async () => {
    await edit((request) => {
      const journey = planned(request);
      if (request.stops.length === 2) {
        Object.assign(journey.legs[0]!, {
          reason: "no_route",
          drive_minutes: null,
          distance_meters: null,
          line: [],
        });
        journey.totals = null;
      }
      return journey;
    });
    press("Remove Beta");
    press("Done");
    expect(screen.getByText(/don't have a road for this part/)).toBeVisible();
    press("Undo the last change");
    await waitFor(() =>
      expect(replace).toHaveBeenLastCalledWith(START, { scroll: false }),
    );
  });
});

describe("adding a stop", () => {
  const addition = () => {
    const journey = planned({
      stops: [
        { ref: "osm:node/1", nights: 0 },
        { ref: "place:delta", nights: 0 },
        { ref: "place:beta", nights: 2 },
        { ref: "place:gamma", nights: 0 },
      ],
      style: "explore",
      month: null,
    });
    return { index: 1, journey };
  };
  const answer = vi.fn(async () => Response.json(addition()));

  beforeEach(() => {
    answer.mockImplementation(async () => Response.json(addition()));
    vi.stubGlobal("fetch", answer);
  });

  async function preview() {
    const journey = testJourney();
    render(<JourneyScreen request={requestFor(journey)} journey={journey} />);
    press("Edit");
    press("Add stop");
    // An idea beside the road, in the list and on the map.
    expect(screen.getByText("Town between Alpha and Beta")).toBeVisible();
    fireEvent.click(
      await screen.findByRole("button", { name: "Destination: Delta" }),
    );
  }

  it("shows the effect on the map before anything changes", async () => {
    await preview();
    expect(await screen.findByText(/^Adds /)).toBeVisible();
    expect(screen.getByText(/^Your journey becomes /)).toBeVisible();
    expect(map.markers.filter((m) => m.main)).toHaveLength(4);
    expect(replace).not.toHaveBeenCalled();
    press("Not this one");
    expect(map.markers.filter((m) => m.main)).toHaveLength(3);
  });

  it("adds the stop where the planner put it, with its nights", async () => {
    await preview();
    await screen.findByText(/^Adds /);
    press("One night more");
    press("Add stop");
    expect(replace).toHaveBeenCalledWith(
      "/journey?stop=osm:node/1&stop=place:delta,1&stop=place:beta,2&stop=place:gamma",
      { scroll: false },
    );
  });

  it("doesn't add a place without a road", async () => {
    answer.mockImplementation(async () => {
      const { index, journey } = addition();
      journey.legs[0]!.reason = "no_road_nearby";
      journey.totals = null;
      return Response.json({ index, journey });
    });
    await preview();
    expect(await screen.findByText(/don't know a road to Delta/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Add stop" })).toBeNull();
  });

  it("offers another try when the preview fails", async () => {
    answer.mockImplementationOnce(
      async () => new Response(null, { status: 503 }),
    );
    await preview();
    expect(
      await screen.findByText(/couldn't work out the new route/),
    ).toBeVisible();
    press("Try again");
    expect(await screen.findByText(/^Adds /)).toBeVisible();
  });
});

describe("sharing a journey", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });

  it("copies a link that opens for reading", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await open();
    press("Share");
    press("Copy link");
    expect(
      await screen.findByRole("button", { name: "Link copied" }),
    ).toBeVisible();
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}${START}&shared=1`,
    );
  });

  it("can only be read until someone makes a copy", async () => {
    const journey = testJourney();
    render(
      <JourneyScreen shared request={requestFor(journey)} journey={journey} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Stop 1: Beta" }),
    );
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Nights in Beta" })).toBeNull();
    press("Make my own copy");
    expect(push).toHaveBeenCalledWith(START);
  });
});

describe("keeping a journey in the account", () => {
  const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
  type Call = { method: string; path: string; body: Record<string, unknown> };
  let calls: Call[];
  let respond: (call: Call) => Response | Promise<Response>;
  const kept = (saved = false) =>
    Response.json({ id: ID, saved, name: saved ? "Summer" : null });
  const refs = (call: Call | undefined) =>
    (call?.body.journey as JourneyRequest).stops.map((s) => s.ref);

  beforeEach(() => {
    forgetJourney();
    calls = [];
    respond = () => kept();
    window.history.replaceState(null, "", START);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string, init: RequestInit) => {
        const call = {
          method: init.method!,
          path,
          body: JSON.parse(init.body as string),
        };
        calls.push(call);
        return respond(call);
      }),
    );
  });

  const show = (trip: { saved: boolean } | null) =>
    render(
      <Site
        start={START}
        answer={planned}
        trip={trip && { id: ID, name: null, ...trip }}
      />,
    );
  const removeBeta = async () => {
    press("Edit");
    fireEvent.click(await screen.findByRole("button", { name: "Remove Beta" }));
  };

  it("keeps a new journey by itself, and saves it when asked", async () => {
    show(null);
    await waitFor(() => expect(window.location.search).toContain(`trip=${ID}`));
    expect(calls).toMatchObject([{ method: "POST", path: "/api/trips" }]);
    expect(lastTrip()).toBe(ID);
    respond = () => kept(true);
    press("Save");
    expect(await screen.findByText("This journey is saved.")).toBeVisible();
    expect(calls[1]).toMatchObject({
      method: "PATCH",
      path: `/api/trips/${ID}`,
      body: { saved: true },
    });
    expect(screen.getByRole("heading", { name: "Summer" })).toBeVisible();
    expect(screen.getByRole("link", { name: /^Saved/ })).toHaveAttribute(
      "href",
      "/trips",
    );
  });

  it("never writes to a trip that is only opened", async () => {
    show({ saved: true });
    await screen.findByRole("button", { name: "Stop 1: Beta" });
    expect(calls).toEqual([]);
  });

  it("keeps an edit and its undo in the same trip", async () => {
    respond = () => kept(true);
    show({ saved: true });
    await removeBeta();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(replace.mock.lastCall![0]).toContain(`&trip=${ID}`);
    expect(calls[0]).toMatchObject({ method: "PUT", path: `/api/trips/${ID}` });
    expect(refs(calls[0])).toEqual(["osm:node/1", "place:gamma"]);
    press("Undo");
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(refs(calls[1])).toEqual(["osm:node/1", "place:beta", "place:gamma"]);
  });

  it("doesn't lose an edit made while the last one is being kept", async () => {
    let finish: () => void = () => undefined;
    respond = () =>
      new Promise((resolve) => {
        finish = () => resolve(kept(true));
      });
    show({ saved: true });
    await removeBeta();
    await waitFor(() => expect(calls).toHaveLength(1));
    press("Undo");
    await screen.findByRole("button", { name: "Remove Beta" });
    expect(calls).toHaveLength(1);
    respond = () => kept(true);
    await act(async () => finish());
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(refs(calls[1])).toContain("place:beta");
  });

  it("says when a change to a saved trip isn't kept, and tries again", async () => {
    respond = () => Response.json({ error: "x" }, { status: 503 });
    show({ saved: true });
    await removeBeta();
    press("Done");
    expect(await screen.findByText(/We couldn't save that/)).toBeVisible();
    respond = () => kept(true);
    press("Save my change");
    await waitFor(() =>
      expect(screen.queryByText(/We couldn't save that/)).toBeNull(),
    );
    expect(calls.map((c) => c.method)).toEqual(["PUT", "PUT", "PATCH"]);
  });

  it("stays quiet when a recent journey can't be kept", async () => {
    respond = () => Response.json({ error: "x" }, { status: 503 });
    show(null);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.queryByRole("alert")).toBeNull();
    press("Save");
    expect(await screen.findByText(/We couldn't save that/)).toBeVisible();
  });
});
