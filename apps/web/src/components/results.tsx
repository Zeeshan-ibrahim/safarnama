import Link from "next/link";
import type {
  ApiResult,
  DestinationPage,
  DestinationSummary,
  Tag,
} from "@/lib/api";
import { type Filters, hasFilters, pageHref } from "@/lib/filters";
import { reasonLines } from "@/lib/format";
import {
  CoverageBadge,
  SyntheticBadge,
  VerificationBadge,
} from "./data-status";
import { Notice, ServiceUnavailable } from "./notice";

function DestinationCard({
  destination: d,
  tags,
}: {
  destination: DestinationSummary;
  tags: Tag[];
}) {
  const reasons = reasonLines(d.match_reasons, tags);
  return (
    <li className="border-line focus-within:border-accent hover:border-accent relative flex flex-col rounded-lg border p-5">
      <h3 className="text-lg font-semibold">
        {/* The link's ::after covers the card, so all of it is clickable. */}
        <Link
          href={`/destinations/${d.slug}`}
          className="after:absolute after:inset-0"
        >
          {d.name}
        </Link>
      </h3>
      <p className="text-muted mt-1">
        {[d.region.name, d.category].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-3">
        {d.attraction_count === 0
          ? "No attractions listed yet"
          : `${d.attraction_count} ${d.attraction_count === 1 ? "attraction" : "attractions"}`}
      </p>
      {d.season_status === "not_stated" && (
        <p className="mt-1 text-sm">
          Season unknown: our sources don&apos;t state one
        </p>
      )}
      {reasons.map((line) => (
        <p key={line} className="mt-1 text-sm">
          {line}
        </p>
      ))}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {d.is_synthetic && <SyntheticBadge />}
        <VerificationBadge provenance={d.provenance} />
        <CoverageBadge status={d.region.coverage_status} />
      </div>
    </li>
  );
}

export function Results({
  result,
  filters,
  tags,
}: {
  result: ApiResult<DestinationPage>;
  filters: Filters;
  tags: Tag[];
}) {
  if (!result.ok) {
    if (result.reason !== "invalid_filter") {
      return <ServiceUnavailable failure={result} />;
    }
    return (
      <div role="alert">
        <Notice title="One of these filters isn't valid">
          <p>
            The region, month or interest in this link isn&apos;t one we know.{" "}
            <Link href="/" className="link">
              Clear filters
            </Link>
          </p>
        </Notice>
      </div>
    );
  }

  const { items, total, limit, offset } = result.data;
  if (total === 0) {
    return (
      <div role="status">
        {hasFilters(filters) ? (
          <Notice title="No destinations match">
            <p>
              We only list a small number of places so far. Try fewer filters or{" "}
              <Link href="/" className="link">
                see all destinations
              </Link>
              .
            </p>
          </Notice>
        ) : (
          <Notice title="No destinations yet">
            <p>No places have been added to the catalogue.</p>
          </Notice>
        )}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <Notice title="There's nothing on this page">
        <p>
          <Link href={pageHref(filters, 1)} className="link">
            Go to the first page
          </Link>
        </p>
      </Notice>
    );
  }

  const unknownSeason = items.some((d) => d.season_status === "not_stated");
  const hasPrevious = offset > 0;
  const hasNext = offset + items.length < total;
  return (
    <>
      <p role="status" className="text-muted">
        {total} {total === 1 ? "destination" : "destinations"}
        {(hasPrevious || hasNext) &&
          `, showing ${offset + 1} to ${offset + items.length}`}
      </p>
      {unknownSeason && (
        <p className="mt-2">
          Places without season information are included. Check access locally
          before you travel.
        </p>
      )}
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((d) => (
          <DestinationCard key={d.slug} destination={d} tags={tags} />
        ))}
      </ul>
      {(hasPrevious || hasNext) && (
        <nav aria-label="Pages" className="mt-6 flex gap-6">
          {hasPrevious && (
            <Link
              href={pageHref(filters, Math.floor(offset / limit))}
              className="link"
            >
              Previous
            </Link>
          )}
          {hasNext && (
            <Link
              href={pageHref(filters, Math.floor(offset / limit) + 2)}
              className="link"
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
