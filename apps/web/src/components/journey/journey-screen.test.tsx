import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, vi } from "vitest";
import { testJourney } from "@/journey-test-data";
import { JourneyScreen } from "./journey-screen";
import type { MapCanvasProps } from "./map-canvas";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

let map: MapCanvasProps;
vi.mock("./map-canvas", () => ({
  default: (props: MapCanvasProps) => {
    map = props;
    return props.markers.map((m) => <div key={m.id}>{m.content}</div>);
  },
}));

beforeEach(() => {
  refresh.mockClear();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Element.prototype.scrollTo = vi.fn();
});

async function open(journey = testJourney()) {
  render(<JourneyScreen journey={journey} />);
  await screen.findByRole("button", { name: "Stop 2: Beta" });
  return {
    onMap: within(screen.getByRole("region", { name: "Map" })),
    list: within(screen.getByRole("list", { name: "Itinerary" })),
  };
}

const pressed = (element: HTMLElement) => element.getAttribute("aria-pressed");

describe("JourneyScreen", () => {
  it("opens a stop's details in the itinerary when its marker is clicked", async () => {
    const { onMap, list } = await open();
    expect(list.queryByText("Places to stay nearby")).toBeNull();
    const marker = onMap.getByRole("button", { name: "Stop 2: Beta" });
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
    fireEvent.click(onMap.getByRole("button", { name: "Stop 2: Beta" }));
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
    const { act } = await import("react");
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
