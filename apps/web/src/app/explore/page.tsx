import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilterForm } from "@/components/filter-form";
import { ServiceUnavailable } from "@/components/notice";
import { Results } from "@/components/results";
import { getRegions, getTags, searchDestinations, type Tag } from "@/lib/api";
import { requireAccount } from "@/lib/review-server";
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
        <h2 id="results-heading" className="text-heading mb-2">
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

export const metadata: Metadata = { title: "Explore places" };

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const failure = await requireAccount("/explore", params);
  if (failure) {
    return (
      <ServiceUnavailable
        failure={failure}
        title="We can't load places right now"
      />
    );
  }
  const filters = parseFilters(params);
  return (
    <>
      <h1 className="text-title">Explore places</h1>
      <p className="text-muted mt-2 mb-6 max-w-2xl">
        Browse destinations and the attractions around them. Know where
        you&apos;re going?{" "}
        <Link href="/plan" className="link">
          Plan a journey
        </Link>
      </p>
      <Suspense fallback={<p role="status">Loading destinations…</p>}>
        <Discovery filters={filters} />
      </Suspense>
    </>
  );
}
