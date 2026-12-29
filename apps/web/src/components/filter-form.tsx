import Form from "next/form";
import Link from "next/link";
import type { RegionWithCount, Tag } from "@/lib/api";
import { type Filters, hasFilters } from "@/lib/filters";
import { MONTHS } from "@/lib/format";

const FIELD =
  "mt-1 block w-full rounded-md border border-field bg-page px-3 py-2";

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
      action="/"
      // New filters mean new default values, so the fields must be rebuilt.
      key={JSON.stringify(filters)}
      role="search"
      aria-label="Destinations"
      className="border-line bg-panel rounded-lg border p-4 sm:p-5"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-medium">
          Place name
          <input
            type="search"
            name="q"
            maxLength={100}
            defaultValue={filters.q}
            className={FIELD}
          />
        </label>
        <label className="text-sm font-medium">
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
        <label className="text-sm font-medium">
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
          <legend className="text-sm font-medium">
            Interests (matches any)
          </legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {tags.map((tag) => (
              <label key={tag.slug} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="tag"
                  value={tag.slug}
                  defaultChecked={filters.tags.includes(tag.slug)}
                  className="accent-accent size-4"
                />
                {tag.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="mt-4 flex items-center gap-5">
        <button
          type="submit"
          className="bg-accent text-page rounded-md px-4 py-2 font-medium"
        >
          Search
        </button>
        {hasFilters(filters) && (
          <Link href="/" className="link">
            Clear filters
          </Link>
        )}
      </div>
    </Form>
  );
}
