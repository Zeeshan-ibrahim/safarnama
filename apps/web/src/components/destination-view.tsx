import Link from "next/link";
import type {
  Attraction,
  DestinationDetail,
  Location,
  SeasonalWindow,
} from "@/lib/api";
import { durationLabel, windowLabel } from "@/lib/format";
import {
  CoverageBadge,
  ProvenanceBlock,
  SourceLine,
  SyntheticBadge,
  VerificationBadge,
} from "./data-status";
import { Notice } from "./notice";

function Aliases({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return <p className="text-muted mt-1">Also known as {names.join(", ")}</p>;
}

function LocationFact({
  location,
  synthetic,
}: {
  location: Location | null;
  synthetic: boolean;
}) {
  if (!location) return <>Not stated by our sources</>;
  const { lat, lon } = location;
  const text = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  if (synthetic) return <>{text}</>;
  return (
    <a
      href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon}`}
      rel="noopener noreferrer"
      className="link"
    >
      {text} on OpenStreetMap
    </a>
  );
}

function SeasonFact({ windows }: { windows: SeasonalWindow[] }) {
  if (windows.length === 0) return <>Not stated by our sources</>;
  return (
    <ul className="space-y-2">
      {windows.map((w) => (
        <li key={`${w.start_month}-${w.end_month}-${w.provenance.source.name}`}>
          {windowLabel(w.start_month, w.end_month)}{" "}
          <VerificationBadge provenance={w.provenance} />
          {w.access_note && <p>{w.access_note}</p>}
          <ProvenanceBlock provenance={w.provenance} />
        </li>
      ))}
    </ul>
  );
}

const FACTS = "mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-[8rem_1fr]";
const TERM = "font-medium";

function AttractionItem({ attraction: a }: { attraction: Attraction }) {
  return (
    <li id={a.slug} className="border-line border-t py-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-lg font-semibold">{a.name}</h3>
        {a.is_synthetic && <SyntheticBadge />}
        <VerificationBadge provenance={a.provenance} />
      </div>
      <Aliases names={a.aliases} />
      <dl className={FACTS}>
        {a.category && (
          <>
            <dt className={TERM}>Type</dt>
            <dd className="first-letter:uppercase">{a.category}</dd>
          </>
        )}
        <dt className={TERM}>Visit time</dt>
        <dd>
          {a.visit_duration ? (
            <>
              {durationLabel(
                a.visit_duration.min_minutes,
                a.visit_duration.max_minutes,
              )}
              <SourceLine
                source={a.visit_duration.source}
                freshness={a.visit_duration.freshness}
              />
            </>
          ) : (
            "Not stated by our sources"
          )}
        </dd>
        <dt className={TERM}>Season</dt>
        <dd>
          <SeasonFact windows={a.seasonal_windows} />
        </dd>
        <dt className={TERM}>Location</dt>
        <dd>
          <LocationFact location={a.location} synthetic={a.is_synthetic} />
        </dd>
      </dl>
      <div className="mt-3">
        <ProvenanceBlock provenance={a.provenance} />
      </div>
    </li>
  );
}

export function DestinationView({
  destination: d,
}: {
  destination: DestinationDetail;
}) {
  return (
    <article>
      <Link href="/" className="link">
        All destinations
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">{d.name}</h1>
      <Aliases names={d.aliases} />
      <div className="mt-3 flex flex-wrap gap-2">
        {d.is_synthetic && <SyntheticBadge />}
        <VerificationBadge provenance={d.provenance} />
        <CoverageBadge status={d.region.coverage_status} />
      </div>
      {d.provenance.verification_status === "unverified" && (
        <div className="mt-6">
          <Notice title="Nobody has checked these details locally">
            <p>
              They come from the sources listed below. Confirm access, road
              conditions and opening times before you travel.
            </p>
          </Notice>
        </div>
      )}
      <dl className={FACTS}>
        <dt className={TERM}>Region</dt>
        <dd>
          <Link href={`/?region=${d.region.slug}`} className="link">
            {d.region.name}
          </Link>
        </dd>
        {d.category && (
          <>
            <dt className={TERM}>Type</dt>
            <dd className="first-letter:uppercase">{d.category}</dd>
          </>
        )}
        <dt className={TERM}>Season</dt>
        <dd>
          <SeasonFact windows={d.seasonal_windows} />
        </dd>
        <dt className={TERM}>Location</dt>
        <dd>
          <LocationFact location={d.location} synthetic={d.is_synthetic} />
        </dd>
      </dl>
      <div className="mt-3">
        <ProvenanceBlock provenance={d.provenance} />
      </div>

      <h2 className="mt-10 mb-4 text-2xl font-semibold">Attractions</h2>
      {d.attractions.length === 0 ? (
        <p>We haven&apos;t listed any attractions here yet.</p>
      ) : (
        <ul>
          {d.attractions.map((a) => (
            <AttractionItem key={a.slug} attraction={a} />
          ))}
        </ul>
      )}
    </article>
  );
}
