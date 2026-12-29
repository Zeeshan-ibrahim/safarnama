// Draws a route without map tiles, for small pictures.

import type { LonLat } from "./journey";

/** Fits lines and points into a box. `path` is for an SVG path, `at` places a point. */
export function fitRoute(
  lines: LonLat[][],
  points: LonLat[],
  { width, height, pad }: { width: number; height: number; pad: number },
) {
  const all = [...lines.flat(), ...points];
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
  const scale = Math.min(
    (width - 2 * pad) / Math.max(w, 0.01),
    (height - 2 * pad) / Math.max(h, 0.01),
  );
  const at = (point: LonLat) => {
    const [x, y] = flat(point);
    return {
      x: (x - left) * scale + (width - w * scale) / 2,
      y: (y - top) * scale + (height - h * scale) / 2,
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
  return { path, at };
}
