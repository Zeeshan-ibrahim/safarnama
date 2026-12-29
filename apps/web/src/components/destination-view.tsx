import { Route } from "lucide-react";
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
import { planHref } from "@/lib/trip";
import { AddToJourney } from "./add-to-journey";
import { Sources, SyntheticBadge } from "./data-status";
import { PlaceArt } from "./place-art";
import { Gallery, Photo, PhotoGrid } from "./place-picture";
import { PlacesAround } from "./places-around";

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

function Facts({ windows }: { windows: SeasonalWindow[] }) {
  if (windows.length === 0) return null;
  return (
    <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-[8rem_1fr]">
      <SeasonFact windows={windows} />
    </dl>
  );
}

function SeasonFact({ windows }: { windows: SeasonalWindow[] }) {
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

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const visitTime = (a: Attraction) =>
  a.visit_duration &&
  `about ${durationLabel(a.visit_duration.min_minutes, a.visit_duration.max_minutes)}`;

function AttractionDetails({ attraction: a }: { attraction: Attraction }) {
  return (
    <>
      <Aliases names={a.aliases} />
      <Gallery pictures={a.pictures} />
      <Facts windows={a.seasonal_windows} />
      {a.location && !a.is_synthetic && (
        <div className="mt-3">
          <AddToJourney
            place={{ ref: `place:${a.slug}`, name: a.name }}
            className="btn-second"
          />
        </div>
      )}
    </>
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

const point = (location: Location | null) =>
  location && { lat: location.lat, lon: location.lon };

export function DestinationView({
  destination: d,
}: {
  destination: DestinationDetail;
}) {
  const [main, ...others] = d.pictures;
  const ref = `place:${d.slug}`;
  const hero = "block h-56 w-full sm:h-72 lg:h-[26rem]";
  const count = d.attractions.length;
  return (
    <article data-wide className="pb-12">
      {main ? (
        <Photo picture={main} sizes="100vw" className={hero} />
      ) : (
        <PlaceArt category={d.category} seed={d.slug} className={hero} />
      )}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:pt-8">
        <Link href="/explore" className="link">
          All destinations
        </Link>
        <div className="mt-3 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="text-title break-words">{d.name}</h1>
            <p className="mt-2">
              {d.category && `${capital(d.category)} · `}
              <Link href={`/explore?region=${d.region.slug}`} className="link">
                {d.region.name}
              </Link>
            </p>
            <Aliases names={d.aliases} />
            {d.is_synthetic && (
              <div className="mt-3">
                <SyntheticBadge />
              </div>
            )}
          </div>
          {d.location && !d.is_synthetic && (
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
              <AddToJourney place={{ ref, name: d.name }} />
              <Link href={planHref({ to: ref })} className="btn btn-second">
                <Route aria-hidden="true" className="size-5" />
                How to get there
              </Link>
            </div>
          )}
        </div>
        <Facts windows={d.seasonal_windows} />
        {others.length > 0 && (
          <div className="mt-8">
            <PhotoGrid pictures={others} />
          </div>
        )}
        {count > 0 && (
          <>
            <h2 className="text-heading mt-10">
              {count} {count === 1 ? "place" : "places"} around {d.name}
            </h2>
            <PlacesAround
              here={{ name: d.name, location: point(d.location) }}
              // Fictional coordinates don't belong on a real map.
              showMap={!d.is_synthetic}
              places={d.attractions.map((a) => ({
                slug: a.slug,
                name: a.name,
                category: a.category,
                location: a.is_synthetic ? null : point(a.location),
                picture: a.pictures[0],
                summary: [
                  a.category && capital(a.category),
                  visitTime(a),
                  a.is_synthetic && "Fictional test data",
                ]
                  .filter(Boolean)
                  .join(" · "),
                details: <AttractionDetails attraction={a} />,
              }))}
            />
          </>
        )}
        <div className="max-w-xl">
          <Sources sources={[d, ...d.attractions].flatMap(sourcesOf)} />
        </div>
      </div>
    </article>
  );
}
