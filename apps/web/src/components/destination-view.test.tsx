import { render, screen, within } from "@testing-library/react";
import { attraction, detail, provenance } from "@/test-data";
import { DestinationView } from "./destination-view";

describe("DestinationView", () => {
  it("shows sources, and says so when facts are missing", () => {
    render(<DestinationView destination={detail} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Fictional Town" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/nobody has checked these details locally/i),
    ).toBeInTheDocument();
    const item = screen
      .getByRole("heading", { level: 3, name: "Fictional Lake" })
      .closest("li")!;
    // Visit time, season and location are all unknown for this attraction.
    expect(within(item).getAllByText("Not stated by our sources")).toHaveLength(
      3,
    );
    expect(
      within(item).getByRole("link", { name: "Example source" }),
    ).toHaveAttribute("href", "https://example.org/a");
  });

  it("shows stated visit times and seasons with their own source", () => {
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
    expect(
      screen.getByRole("link", { name: "Duration source" }),
    ).toBeInTheDocument();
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
    expect(screen.getByText(/haven't listed any/i)).toBeInTheDocument();
  });
});
