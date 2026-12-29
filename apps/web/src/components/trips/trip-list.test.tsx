import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import * as actions from "@/app/trips/actions";
import { type ListedTrip, TripList } from "./trip-list";

vi.mock("@/app/trips/actions", () => ({
  saveTrip: vi.fn(async () => null),
  renameTrip: vi.fn(async () => null),
  duplicateTrip: vi.fn(async () => null),
  deleteTrip: vi.fn(async () => null),
}));

const trip: ListedTrip = {
  id: "0f8fad5b-d9cb-469f-a165-70867728950e",
  saved: true,
  name: null,
  title: "Alpha to Gamma",
  day: "today",
  updated_at: "2026-12-29T10:00:00Z",
  journey: {
    stops: [
      { ref: "osm:node/1", nights: 0 },
      { ref: "place:beta", nights: 2 },
      { ref: "place:gamma", nights: 1 },
    ],
    style: "direct",
    month: null,
  },
  preview: {
    stops: [
      { name: "Alpha", position: [74, 31] },
      { name: "Beta", position: [73, 33] },
      { name: "Gamma", position: [74, 36] },
    ],
    lines: [],
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("TripList", () => {
  it("shows what a trip is and opens it as that trip", () => {
    render(<TripList label="Saved trips" trips={[trip]} />);
    expect(screen.getByText("Beta, Gamma")).toBeVisible();
    expect(screen.getByText("3 nights · Edited today")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Open Alpha to Gamma" }),
    ).toHaveAttribute(
      "href",
      `/journey?stop=osm:node/1&stop=place:beta,2&stop=place:gamma,1&style=direct&trip=${trip.id}`,
    );
  });

  it("names the trip before deleting it", async () => {
    render(<TripList label="Saved trips" trips={[trip]} />);
    press("Delete Alpha to Gamma");
    expect(
      screen.getByRole("heading", { name: 'Delete "Alpha to Gamma"?' }),
    ).toBeVisible();
    expect(actions.deleteTrip).not.toHaveBeenCalled();
    press("Delete this trip");
    await waitFor(() =>
      expect(actions.deleteTrip).toHaveBeenCalledWith(trip.id),
    );
  });

  it("renames, and doesn't store the route's own title as a name", async () => {
    render(<TripList label="Saved trips" trips={[trip]} />);
    press("Rename Alpha to Gamma");
    press("Save name");
    await waitFor(() =>
      expect(actions.renameTrip).toHaveBeenLastCalledWith(trip.id, ""),
    );
    press("Rename Alpha to Gamma");
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Summer" },
    });
    press("Save name");
    await waitFor(() =>
      expect(actions.renameTrip).toHaveBeenLastCalledWith(trip.id, "Summer"),
    );
  });

  it("shares a link without the trip's id", () => {
    render(<TripList label="Saved trips" trips={[trip]} />);
    press("Share Alpha to Gamma");
    const link = screen.getByRole<HTMLInputElement>("textbox").value;
    expect(link).toContain("&shared=1");
    expect(link).not.toContain(trip.id);
  });

  it("offers to save a recent journey, and says why it can't", async () => {
    vi.mocked(actions.saveTrip).mockResolvedValueOnce("You have too many.");
    render(<TripList label="Recent" trips={[{ ...trip, saved: false }]} />);
    expect(screen.queryByRole("button", { name: /^Rename/ })).toBeNull();
    press("Save Alpha to Gamma");
    expect(await screen.findByText("You have too many.")).toBeVisible();
  });
});
