import { render, screen, within } from "@testing-library/react";
import { attraction, detail, provenance } from "@/test-data";
import { DestinationView } from "./destination-view";

describe("DestinationView", () => {
  it("leaves out missing facts and internal data labels", () => {
    render(<DestinationView destination={detail} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Fictional Town" }),
    ).toBeInTheDocument();
    const item = screen
      .getByRole("heading", { level: 3, name: "Fictional Lake" })
      .closest("li")!;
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
    expect(screen.getByText(/1 h to 2 h/)).toBeInTheDocument();
    expect(screen.getByText("Duration source")).toBeInTheDocument();
    expect(screen.getByText(/November to March/)).toBeInTheDocument();
  });

  it("does not send fictional coordinates to a real map", () => {
    render(
      <DestinationView
        destination={{ ...detail, is_synthetic: true, attractions: [] }}
      />,
    );
    expect(screen.getByText("0.1000, 0.2000")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /openstreetmap/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Attractions")).not.toBeInTheDocument();
  });
});
