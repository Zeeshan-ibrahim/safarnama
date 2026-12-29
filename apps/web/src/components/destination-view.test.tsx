import { fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { attraction, detail, provenance } from "@/test-data";
import { DestinationView } from "./destination-view";
import type { MapCanvasProps } from "./journey/map-canvas";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
let map: MapCanvasProps | null;
vi.mock("./journey/map-canvas", () => ({
  default: (props: MapCanvasProps) => {
    map = props;
    return props.markers.map((m) => <div key={m.id}>{m.content}</div>);
  },
}));

const lake = {
  ...attraction,
  location: { lat: 0.2, lon: 0.1, source: provenance.source },
};

beforeEach(() => {
  map = null;
  window.location.hash = "";
});

describe("DestinationView", () => {
  it("leaves out missing facts and internal data labels", () => {
    render(<DestinationView destination={detail} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Fictional Town" }),
    ).toBeInTheDocument();
    const row = screen.getByRole("button", { name: /^Fictional Lake/ });
    fireEvent.click(row);
    const item = row.closest("li")!;
    // Visit time, season and location are all unknown for this attraction.
    for (const label of ["Visit time", "Season", "Location"]) {
      expect(within(item).queryByText(label)).not.toBeInTheDocument();
    }
    expect(
      screen.queryByText(
        /unverified|not supported|not stated|unknown|freshness|nobody has checked/i,
      ),
    ).not.toBeInTheDocument();
  });

  it("credits each source once, in a closed list", () => {
    render(<DestinationView destination={detail} />);
    const list = screen.getByText("Sources").closest("details")!;
    expect(list).not.toHaveAttribute("open");
    const credits = within(list).getAllByText("Example source");
    expect(credits).toHaveLength(1);
    expect(credits[0]).toHaveAttribute("href", "https://example.org/a");
  });

  it("shows stated visit times and seasons and credits their sources", () => {
    render(
      <DestinationView
        destination={{
          ...detail,
          attractions: [
            {
              ...attraction,
              visit_duration: {
                min_minutes: 60,
                max_minutes: 120,
                source: { ...provenance.source, name: "Duration source" },
                freshness: "not_assessed",
              },
              seasonal_windows: [
                {
                  start_month: 11,
                  end_month: 3,
                  access_note: "Fictional note.",
                  provenance,
                },
              ],
            },
          ],
        }}
      />,
    );
    const row = screen.getByRole("button", { name: /^Fictional Lake/ });
    expect(row).toHaveTextContent("Lake · about 1 h to 2 h");
    fireEvent.click(row);
    expect(screen.getByText("Duration source")).toBeInTheDocument();
    expect(screen.getByText(/November to March/)).toBeInTheDocument();
  });

  it("does not send fictional coordinates to a real map or a journey", () => {
    render(
      <DestinationView
        destination={{
          ...detail,
          is_synthetic: true,
          attractions: [{ ...lake, is_synthetic: true }],
        }}
      />,
    );
    expect(screen.queryByRole("region", { name: /^Map/ })).toBeNull();
    expect(screen.queryByText("Add to my journey")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Fictional Lake/ }));
    expect(screen.queryByText("Add to my journey")).toBeNull();
  });

  it("links the list and the map", async () => {
    render(
      <DestinationView destination={{ ...detail, attractions: [lake] }} />,
    );
    const marker = await screen.findByRole("button", {
      name: "Attraction: Fictional Lake",
    });
    const row = screen.getByRole("button", { name: /^Fictional Lake/ });
    fireEvent.click(marker);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(map?.focus).toEqual({ id: "fictional-lake", points: [[0.1, 0.2]] });
    fireEvent.click(row);
    expect(marker).toHaveAttribute("aria-pressed", "false");
    expect(map?.focus).toBeNull();
  });

  it("opens the attraction that a link points at", () => {
    window.location.hash = "#fictional-lake";
    render(
      <DestinationView destination={{ ...detail, attractions: [lake] }} />,
    );
    expect(
      screen.getByRole("button", { name: /^Fictional Lake/ }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("starts a journey with the destination filled in", () => {
    render(<DestinationView destination={detail} />);
    expect(
      screen.getByRole("link", { name: "How to get there" }),
    ).toHaveAttribute("href", "/plan?to=place:fictional-town");
  });
});
