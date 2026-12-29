import { render, screen } from "@testing-library/react";
import type { DestinationPage, DestinationSummary } from "@/lib/api";
import { parseFilters } from "@/lib/filters";
import { detail } from "@/test-data";
import { Results } from "./results";

const summary: DestinationSummary = {
  ...detail,
  attraction_count: 1,
  season_status: null,
  match_reasons: [],
};

function show(page: Partial<DestinationPage>, params = {}) {
  const data = { items: [summary], total: 1, limit: 24, offset: 0, ...page };
  render(
    <Results
      result={{ ok: true, data }}
      filters={parseFilters(params)}
      tags={[]}
    />,
  );
}

describe("Results", () => {
  it("links to the destination and shows its data status", () => {
    show({});
    expect(
      screen.getByRole("link", { name: "Fictional Town" }),
    ).toHaveAttribute("href", "/destinations/fictional-town");
    expect(screen.getByText("Unverified")).toBeInTheDocument();
    expect(
      screen.getByText("Trip planning not supported yet"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Fictional test data")).not.toBeInTheDocument();
  });

  it("labels synthetic records", () => {
    show({ items: [{ ...summary, is_synthetic: true }] });
    expect(screen.getByText("Fictional test data")).toBeInTheDocument();
  });

  it("says when a month search includes places of unknown season", () => {
    show({ items: [{ ...summary, season_status: "not_stated" }] });
    expect(screen.getByText(/season unknown/i)).toBeInTheDocument();
    expect(
      screen.getByText(/places without season information are included/i),
    ).toBeInTheDocument();
  });

  it("tells an empty catalogue apart from an unmatched search", () => {
    show({ items: [], total: 0 });
    expect(screen.getByText("No destinations yet")).toBeInTheDocument();
    show({ items: [], total: 0 }, { q: "zzz" });
    expect(screen.getByText("No destinations match")).toBeInTheDocument();
  });

  it("pages forwards and backwards with the filters kept", () => {
    show({ total: 60, offset: 24 }, { month: "7", page: "2" });
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/?month=7",
    );
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/?month=7&page=3",
    );
  });

  it.each([
    ["invalid_filter", "unknown_region", /filters isn't valid/i],
    ["unavailable", "api_unreachable", /can't load destinations/i],
  ] as const)("explains a %s failure", (reason, code, message) => {
    render(
      <Results
        result={{ ok: false, reason, code }}
        filters={parseFilters({})}
        tags={[]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });
});
