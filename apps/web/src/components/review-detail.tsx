import { durationLabel, formatDate, safeHttpUrl } from "@/lib/format";
import {
  BASIS_LABEL,
  type ItemDetail,
  type PastReview,
  STATUS_LABEL,
} from "@/lib/review";

const NO_ESTIMATE = {
  no_road_nearby: "Our map has no road that goes close enough.",
  no_route: "Our map has no road between these places.",
  routing_unavailable:
    "The computer estimate isn't available right now. You can still answer.",
};

function mapHref(points: ItemDetail["points"]): string | null {
  const [a, b] = points;
  if (!a) return null;
  return b
    ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${a.lat},${a.lon};${b.lat},${b.lon}`
    : `https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lon}#map=15/${a.lat}/${a.lon}`;
}

/** What we have now, to compare with what the reviewer finds. */
export function CurrentData({ detail }: { detail: ItemDetail }) {
  const { estimate, points } = detail;
  const href = mapHref(points);
  return (
    <div className="my-6 space-y-2">
      {estimate?.reason && <p>{NO_ESTIMATE[estimate.reason]}</p>}
      {estimate?.distance_meters != null &&
        estimate.duration_seconds != null && (
          <p>
            Computer estimate: {(estimate.distance_meters / 1000).toFixed(0)}{" "}
            km,{" "}
            {durationLabel(
              Math.round(estimate.duration_seconds / 60),
              Math.round(estimate.duration_seconds / 60),
            )}
            . Times on mountain roads are often far too short.
          </p>
        )}
      {href && (
        <p>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="link"
          >
            See it on OpenStreetMap (opens in a new tab)
          </a>
        </p>
      )}
    </div>
  );
}

export function History({ reviews }: { reviews: PastReview[] }) {
  if (reviews.length === 0) return null;
  return (
    <section aria-labelledby="history" className="mt-10">
      <h2 id="history" className="text-xl font-semibold">
        Earlier answers
      </h2>
      <ul className="mt-3 space-y-4">
        {reviews.map((r, index) => {
          const url = safeHttpUrl(r.source_url);
          return (
            <li key={index} className="border-line border-t pt-3">
              <p>
                {STATUS_LABEL[r.outcome]} by {r.reviewer},{" "}
                {formatDate(r.created_at)}
              </p>
              <p className="text-muted text-sm">
                {BASIS_LABEL[r.basis]}
                {url && (
                  <>
                    {" · "}
                    <a href={url} rel="noopener noreferrer" className="link">
                      Link
                    </a>
                  </>
                )}
              </p>
              {r.facts.drive_minutes !== null && (
                <p>
                  Drive time:{" "}
                  {durationLabel(r.facts.drive_minutes, r.facts.drive_minutes)}
                </p>
              )}
              {r.note && <p>{r.note}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
