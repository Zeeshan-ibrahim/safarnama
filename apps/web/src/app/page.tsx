import Link from "next/link";
import { Suspense } from "react";
import { FilterForm } from "@/components/filter-form";
import { ServiceUnavailable } from "@/components/notice";
import { Results } from "@/components/results";
import { getRegions, getTags, searchDestinations, type Tag } from "@/lib/api";
import {
  apiQuery,
  type Filters,
  parseFilters,
  type SearchParams,
} from "@/lib/filters";

async function LoadedResults({
  filters,
  tags,
}: {
  filters: Filters;
  tags: Tag[];
}) {
  const result = await searchDestinations(apiQuery(filters));
  return <Results result={result} filters={filters} tags={tags} />;
}

async function Discovery({ filters }: { filters: Filters }) {
  const [regions, tags] = await Promise.all([getRegions(), getTags()]);
  if (!regions.ok) return <ServiceUnavailable failure={regions} />;
  if (!tags.ok) return <ServiceUnavailable failure={tags} />;
  return (
    <>
      <FilterForm filters={filters} regions={regions.data} tags={tags.data} />
      <section aria-labelledby="results-heading" className="mt-8">
        <h2 id="results-heading" className="mb-2 text-2xl font-semibold">
          Destinations
        </h2>
        <Suspense
          key={apiQuery(filters).toString()}
          fallback={<p role="status">Loading destinations…</p>}
        >
          <LoadedResults filters={filters} tags={tags.data} />
        </Suspense>
      </section>
    </>
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const filters = parseFilters(await searchParams);
  return (
    <>
      <h1 className="text-3xl font-semibold">Find a place to go in Pakistan</h1>
      <p className="text-muted mt-2 mb-6 max-w-2xl">
        Browse destinations and the attractions around them, or{" "}
        <Link href="/journey" className="link">
          see an example journey from Lahore to Hunza
        </Link>
        .
      </p>
      <Suspense fallback={<p role="status">Loading destinations…</p>}>
        <Discovery filters={filters} />
      </Suspense>
    </>
  );
}
