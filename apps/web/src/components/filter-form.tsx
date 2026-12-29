import Form from "next/form";
import Link from "next/link";
import type { RegionWithCount, Tag } from "@/lib/api";
import { type Filters, hasFilters } from "@/lib/filters";
import { MONTHS } from "@/lib/format";

const FIELD = "field mt-1.5";

export function FilterForm({
  filters,
  regions,
  tags,
}: {
  filters: Filters;
  regions: RegionWithCount[];
  tags: Tag[];
}) {
  return (
    <Form
      action="/explore"
      // New filters mean new default values, so the fields must be rebuilt.
      key={JSON.stringify(filters)}
      role="search"
      aria-label="Destinations"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="label">
          Place name
          <input
            type="search"
            name="q"
            maxLength={100}
            defaultValue={filters.q}
            className={FIELD}
          />
        </label>
        <label className="label">
          Region
          <select name="region" defaultValue={filters.region} className={FIELD}>
            <option value="">All regions</option>
            {regions.map((region) => (
              <option key={region.slug} value={region.slug}>
                {region.name} ({region.destination_count})
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          Month of travel
          <select name="month" defaultValue={filters.month} className={FIELD}>
            <option value="">Any month</option>
            {MONTHS.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {tags.length > 0 && (
        <fieldset className="mt-4">
          <legend className="label">Interests (matches any)</legend>
          <div className="mt-2 flex flex-wrap gap-x-5">
            {tags.map((tag) => (
              <label
                key={tag.slug}
                className="flex min-h-11 items-center gap-2"
              >
                <input
                  type="checkbox"
                  name="tag"
                  value={tag.slug}
                  defaultChecked={filters.tags.includes(tag.slug)}
                  className="accent-pine size-5"
                />
                {tag.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="mt-4 flex items-center gap-5">
        <button type="submit" className="btn btn-main">
          Search
        </button>
        {hasFilters(filters) && (
          <Link href="/explore" className="link">
            Clear filters
          </Link>
        )}
      </div>
    </Form>
  );
}
