import { ImageResponse } from "next/og";
import {
  type LonLat,
  parseJourney,
  planJourney,
  simplifyLine,
} from "@/lib/journey";
import { summaryOf, toView } from "@/lib/journey-view";

const SIZE = { width: 1200, height: 630 };
const TEXT_WIDTH = 540;
const PAD = 100;
const PAGE = "#fcfdfc";
const INK = "#14201b";
const PINE = "#0b5d3b";
const STONE = "M2 38V16a14 14 0 0 1 28 0v22z";

/** The picture that chat apps show for a journey's link. It is drawn without map tiles. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const journey = parseJourney({
    stop: params.getAll("stop"),
    style: params.get("style") ?? undefined,
    month: params.get("month") ?? undefined,
  });
  const result = journey && (await planJourney(journey));
  if (!result?.ok) return new Response(null, { status: result ? 503 : 404 });

  const view = toView(result.data);
  const lines = view.legs.map((leg) => simplifyLine(leg.line, 0.005));
  const places = view.stops.map((s): LonLat => [
    s.location.lon,
    s.location.lat,
  ]);
  const all = [...lines.flat(), ...places];
  const lats = all.map(([, lat]) => lat);
  const middle = (Math.min(...lats) + Math.max(...lats)) / 2;
  // Degrees of longitude get shorter towards the north.
  const flat = ([lon, lat]: LonLat): [number, number] => [
    lon * Math.cos((middle * Math.PI) / 180),
    -lat,
  ];
  const xs = all.map((p) => flat(p)[0]);
  const ys = all.map((p) => flat(p)[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const [boxW, boxH] = [SIZE.width - TEXT_WIDTH, SIZE.height];
  const scale = Math.min(
    (boxW - 2 * PAD) / Math.max(w, 0.01),
    (boxH - 2 * PAD) / Math.max(h, 0.01),
  );
  const at = (point: LonLat) => {
    const [x, y] = flat(point);
    return {
      x: (x - left) * scale + (boxW - w * scale) / 2,
      y: (y - top) * scale + (boxH - h * scale) / 2,
    };
  };
  const path = lines
    .filter((line) => line.length > 1)
    .map((line) =>
      line
        .map((point, i) => {
          const { x, y } = at(point);
          return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(""),
    )
    .join("");

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: PAGE,
        color: INK,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: TEXT_WIDTH,
          padding: 60,
        }}
      >
        <div style={{ display: "flex", fontSize: 34, color: PINE }}>
          Safarnama
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 64, lineHeight: 1.1 }}>
            {view.title}
          </div>
          {summaryOf(view).map((part) => (
            <div
              key={part}
              style={{ display: "flex", fontSize: 28, marginTop: 14 }}
            >
              {part}
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          position: "relative",
          width: boxW,
          height: boxH,
          background: "#e3ede7",
        }}
      >
        <svg width={boxW} height={boxH} viewBox={`0 0 ${boxW} ${boxH}`}>
          <path
            d={path}
            fill="none"
            stroke={PAGE}
            strokeWidth={18}
            strokeLinejoin="round"
          />
          <path
            d={path}
            fill="none"
            stroke={PINE}
            strokeWidth={10}
            strokeLinejoin="round"
          />
          {view.stops.map((stop, i) => {
            const { x, y } = at(places[i]!);
            return (
              <g
                key={stop.id}
                transform={`translate(${x - 21} ${y - 50}) scale(1.3)`}
              >
                <path
                  d={STONE}
                  fill={stop.number === null ? PAGE : PINE}
                  stroke={stop.number === null ? PINE : PAGE}
                  strokeWidth={3}
                />
              </g>
            );
          })}
        </svg>
        {view.stops.map((stop, i) => {
          const { x, y } = at(places[i]!);
          return stop.number === null ? null : (
            <div
              key={stop.id}
              style={{
                display: "flex",
                position: "absolute",
                justifyContent: "center",
                left: x - 21,
                top: y - 44,
                width: 42,
                fontSize: 26,
                color: PAGE,
              }}
            >
              {stop.number}
            </div>
          );
        })}
        {view.stops
          .map((stop, i) => ({ stop, ...at(places[i]!) }))
          .filter(({ stop }) => stop.role !== "stop" || stop.nights > 0)
          .map(({ stop, x, y }) => (
            <div
              key={stop.id}
              style={{
                display: "flex",
                position: "absolute",
                left: x + 30,
                top: y - 42,
                fontSize: 24,
              }}
            >
              {stop.name}
            </div>
          ))}
      </div>
    </div>,
    { ...SIZE, headers: { "cache-control": "public, max-age=3600" } },
  );
}
