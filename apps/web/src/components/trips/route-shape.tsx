import { fitRoute } from "@/lib/route-shape";
import type { Trip } from "@/lib/trips";

const BOX = { width: 240, height: 150, pad: 32 };
const STONE = "M2 38V16a14 14 0 0 1 28 0v22z";

/** The route as a small drawing. The words beside it say the same, so it is hidden from
 * screen readers. */
export function RouteShape({
  trip,
  className,
}: {
  trip: Pick<Trip, "journey" | "preview">;
  className: string;
}) {
  const { stops, lines } = trip.preview;
  const { path, at } = fitRoute(
    lines,
    stops.map((stop) => stop.position),
    BOX,
  );
  const last = stops.length - 1;
  // Like on the map: only overnight stops and the destination are counted.
  const counted = stops.map(
    (_, i) => i === last || (i > 0 && trip.journey.stops[i]!.nights > 0),
  );
  return (
    <svg
      viewBox={`0 0 ${BOX.width} ${BOX.height}`}
      aria-hidden="true"
      className={`bg-pine-tint ${className}`}
    >
      <path d={path} fill="none" strokeWidth={7} className="stroke-page" />
      <path
        d={path}
        fill="none"
        strokeWidth={3.5}
        strokeLinejoin="round"
        className="stroke-pine"
      />
      {stops.map(({ position }, i) => {
        const { x, y } = at(position);
        const number = counted.slice(0, i + 1).filter(Boolean).length;
        return (
          <g
            key={i}
            transform={`translate(${(x - 9.6).toFixed(1)} ${(y - 22.8).toFixed(1)}) scale(0.6)`}
          >
            <path
              d={STONE}
              strokeWidth={3}
              className={`stroke-pine ${counted[i] ? "fill-pine" : "fill-page"}`}
            />
            {counted[i] ? (
              <text
                x={16}
                y={27}
                textAnchor="middle"
                className="font-heading fill-page text-[19px] font-extrabold"
              >
                {number}
              </text>
            ) : (
              <circle cx={16} cy={20} r={5} className="fill-pine" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
