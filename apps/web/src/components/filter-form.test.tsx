import { render, screen } from "@testing-library/react";
import { parseFilters } from "@/lib/filters";
import { FilterForm } from "./filter-form";

const regions = [
  {
    slug: "fictional-region",
    name: "Fictional Region",
    coverage_status: "unsupported" as const,
    is_synthetic: false,
    destination_count: 2,
  },
];

describe("FilterForm", () => {
  it("shows the filters currently applied", () => {
    render(
      <FilterForm
        filters={parseFilters({
          q: "lake",
          region: "fictional-region",
          month: "7",
          tag: "lakes",
        })}
        regions={regions}
        tags={[{ slug: "lakes", label: "Lakes" }]}
      />,
    );
    expect(screen.getByLabelText("Place name")).toHaveValue("lake");
    expect(screen.getByLabelText("Region")).toHaveValue("fictional-region");
    expect(screen.getByLabelText("Month of travel")).toHaveValue("7");
    expect(screen.getByLabelText("Lakes")).toBeChecked();
    expect(
      screen.getByRole("link", { name: "Clear filters" }),
    ).toBeInTheDocument();
  });

  it("leaves out interests until some exist", () => {
    render(
      <FilterForm filters={parseFilters({})} regions={regions} tags={[]} />,
    );
    expect(screen.queryByText(/interests/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
  });
});
