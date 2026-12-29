import Link from "next/link";
import type {
  ApiResult,
  DestinationPage,
  DestinationSummary,
  Tag,
} from "@/lib/api";
import { type Filters, hasFilters, pageHref } from "@/lib/filters";
import { reasonLines } from "@/lib/format";
import { SyntheticBadge } from "./data-status";
import { Message, Notice, ServiceUnavailable } from "./notice";
import { PlacePicture } from "./place-picture";

function DestinationCard({
  destination: d,
  tags,
}: {
  destination: DestinationSummary;
  tags: Tag[];
}) {
  const reasons = reasonLines(d.match_reasons, tags);
  return (
    <li className="group relative flex flex-col">
      <PlacePicture
        picture={d.pictures[0]}
        category={d.category}
        seed={d.slug}
        className="aspect-[8/5] w-full rounded-2xl"
      />
      <h3 className="text-subheading mt-3">
        {/* The link's ::after covers the card, so all of it is clickable. */}
        <Link
          href={`/destinations/${d.slug}`}
          className="underline-offset-4 group-hover:underline after:absolute after:inset-0"
        >
          {d.name}
        </Link>
      </h3>
      <p className="text-muted mt-0.5 text-sm">
        {[d.category, d.region.name].filter(Boolean).map((fact, i) => (
          <span key={fact} className="inline-block first-letter:uppercase">
            {i > 0 && "\u00a0· "}
            {fact}
          </span>
        ))}
      </p>
      {d.attraction_count > 0 && (
        <p className="mt-0.5 text-sm">
          {d.attraction_count}{" "}
          {d.attraction_count === 1 ? "attraction" : "attractions"}
        </p>
      )}
      {reasons.map((line) => (
        <p key={line} className="mt-0.5 text-sm">
          {line}
        </p>
      ))}
      {d.is_synthetic && (
        <div className="pt-2">
          <SyntheticBadge />
        </div>
      )}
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
            <Link href="/explore" className="link">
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
              <Link href="/explore" className="link">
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
        <div className="mt-3">
          <Message tone="info">
            We don&apos;t know the season for some of these places, so they may
            not be open that month.
          </Message>
        </div>
      )}
      <ul className="mt-5 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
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
