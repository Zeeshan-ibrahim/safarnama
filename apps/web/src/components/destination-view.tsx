import Link from "next/link";
import type { ReactNode } from "react";
import type {
  Attraction,
  DestinationDetail,
  Location,
  SeasonalWindow,
  Source,
} from "@/lib/api";
import { durationLabel, windowLabel } from "@/lib/format";
import { Sources, SyntheticBadge } from "./data-status";
import { Gallery } from "./place-picture";

function Aliases({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return <p className="text-muted mt-1">Also known as {names.join(", ")}</p>;
}

/** Facts we don't have are left out, never replaced with a guess. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-medium">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

function CategoryFact({ category }: { category: string | null }) {
  if (!category) return null;
  return (
    <Fact label="Type">
      <span className="inline-block first-letter:uppercase">{category}</span>
    </Fact>
  );
}

function SeasonFact({ windows }: { windows: SeasonalWindow[] }) {
  if (windows.length === 0) return null;
  return (
    <Fact label="Season">
      <ul className="space-y-2">
        {windows.map((w) => (
          <li
            key={`${w.start_month}-${w.end_month}-${w.provenance.source.name}`}
          >
            {windowLabel(w.start_month, w.end_month)}
            {w.access_note && <p>{w.access_note}</p>}
          </li>
        ))}
      </ul>
    </Fact>
  );
}

function LocationFact({
  location,
  synthetic,
}: {
  location: Location | null;
  synthetic: boolean;
}) {
  if (!location) return null;
  const { lat, lon } = location;
  return (
    <Fact label="Location">
      {synthetic ? (
        `${lat.toFixed(4)}, ${lon.toFixed(4)}`
      ) : (
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon}`}
          rel="noopener noreferrer"
          className="link"
        >
          See on OpenStreetMap
        </a>
      )}
    </Fact>
  );
}

const FACTS = "mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-[8rem_1fr]";

function AttractionItem({ attraction: a }: { attraction: Attraction }) {
  return (
    <li id={a.slug} className="border-line border-t py-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-lg font-semibold">{a.name}</h3>
        {a.is_synthetic && <SyntheticBadge />}
      </div>
      <Aliases names={a.aliases} />
      <Gallery pictures={a.pictures} />
      <dl className={FACTS}>
        <CategoryFact category={a.category} />
        {a.visit_duration && (
          <Fact label="Visit time">
            About{" "}
            {durationLabel(
              a.visit_duration.min_minutes,
              a.visit_duration.max_minutes,
            )}
          </Fact>
        )}
        <SeasonFact windows={a.seasonal_windows} />
        <LocationFact location={a.location} synthetic={a.is_synthetic} />
      </dl>
    </li>
  );
}

function sourcesOf(place: DestinationDetail | Attraction): Source[] {
  const sources = [
    place.provenance.source,
    ...place.seasonal_windows.map((w) => w.provenance.source),
  ];
  if (place.location) sources.push(place.location.source);
  if ("visit_duration" in place && place.visit_duration) {
    sources.push(place.visit_duration.source);
  }
  return sources;
}

export function DestinationView({
  destination: d,
}: {
  destination: DestinationDetail;
}) {
  return (
    <article>
      <Link href="/explore" className="link">
        All destinations
      </Link>
      <h1 className="text-title mt-4">{d.name}</h1>
      <Aliases names={d.aliases} />
      {d.is_synthetic && (
        <div className="mt-3">
          <SyntheticBadge />
        </div>
      )}
      <Gallery pictures={d.pictures} />
      <dl className={FACTS}>
        <Fact label="Region">
          <Link href={`/explore?region=${d.region.slug}`} className="link">
            {d.region.name}
          </Link>
        </Fact>
        <CategoryFact category={d.category} />
        <SeasonFact windows={d.seasonal_windows} />
        <LocationFact location={d.location} synthetic={d.is_synthetic} />
      </dl>

      {d.attractions.length > 0 && (
        <>
          <h2 className="text-heading mt-10 mb-4">Attractions</h2>
          <ul>
            {d.attractions.map((a) => (
              <AttractionItem key={a.slug} attraction={a} />
            ))}
          </ul>
        </>
      )}
      <Sources sources={[d, ...d.attractions].flatMap(sourcesOf)} />
    </article>
  );
}
