import { useId } from "react";

// Hills and mountains drawn from a few heights. Place pictures and page backgrounds share it.

const STEP = 8;
const DEPTH = 1000; // below the bottom edge of any picture

/** The same seed always gives the same numbers, so the server and browser agree. */
export function randomFrom(seed: string): () => number {
  let state = 2166136261;
  for (const char of seed) {
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Point = readonly [x: number, y: number];

/** Heights along a smooth line through the points, with rock-like roughness. */
export function ridge(
  random: () => number,
  points: Point[],
  rough: number,
  width = 400,
): Point[] {
  const result: Point[] = [];
  let drift = 0;
  for (let x = -STEP; x <= width + STEP; x += STEP) {
    const next = points.findIndex(([px]) => px >= x);
    const b = points[next === -1 ? points.length - 1 : next]!;
    const a = next > 0 ? points[next - 1]! : b;
    const t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
    const smooth = (1 - Math.cos(Math.PI * t)) / 2;
    drift = drift * 0.6 + (random() - 0.5) * rough;
    result.push([x, Math.round(a[1] + (b[1] - a[1]) * smooth + drift)]);
  }
  return result;
}

export const line = (points: Point[]) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
const ground = (points: Point[]) => `${line(points)}V${DEPTH}H${-STEP}Z`;

export function Land({
  id,
  points,
  colour,
  contours = 0,
  gap = 8,
  opacity,
}: {
  id: string;
  points: Point[];
  colour: string;
  contours?: number;
  gap?: number;
  opacity?: number;
}) {
  return (
    <>
      <defs>
        <path id={id} d={ground(points)} />
      </defs>
      <use
        href={`#${id}`}
        fill={`var(--art-${colour})`}
        fillOpacity={opacity}
      />
      {Array.from({ length: contours }, (_, i) => (
        <use
          key={i}
          href={`#${id}`}
          y={(i + 1) * gap}
          fill="none"
          stroke="var(--art-front)"
          strokeOpacity={0.3}
          strokeWidth={0.8}
        />
      ))}
    </>
  );
}

const WIDE = 1440;

/** Layers from the back to the front. The front ones alone make a low horizon. */
const LAYERS = [
  {
    points: [
      [0, 330],
      [300, 225],
      [500, 300],
      [760, 270],
      [880, 90],
      [930, 140],
      [990, 60],
      [1080, 270],
      [1250, 20],
      [1340, 130],
      [1440, 90],
    ],
    colour: "far",
    rough: 26,
    contours: 10,
    opacity: 0.45,
  },
  {
    points: [
      [0, 285],
      [130, 245],
      [220, 335],
      [360, 300],
      [560, 295],
      [700, 345],
      [800, 375],
      [1050, 385],
      [1130, 250],
      [1250, 340],
      [1440, 385],
    ],
    colour: "far",
    rough: 20,
    contours: 10,
    opacity: 0.8,
  },
  {
    points: [
      [0, 435],
      [420, 425],
      [800, 420],
      [1100, 445],
      [1440, 435],
    ],
    colour: "mid",
    rough: 10,
    contours: 9,
    opacity: 0.7,
  },
  {
    points: [
      [0, 545],
      [420, 552],
      [800, 545],
      [1150, 540],
      [1440, 520],
    ],
    colour: "mid",
    rough: 10,
    contours: 4,
    opacity: 1,
  },
  {
    points: [
      [0, 582],
      [500, 590],
      [780, 575],
      [1100, 592],
      [1440, 600],
    ],
    colour: "near",
    rough: 6,
    contours: 0,
    opacity: 1,
  },
] satisfies {
  points: Point[];
  colour: string;
  rough: number;
  contours: number;
  opacity: number;
}[];

/** A background that rises from the bottom of a band. The parent places it. */
export function Horizon({ low = false }: { low?: boolean }) {
  const id = useId();
  const random = randomFrom("horizon");
  const top = low ? 505 : 0;
  return (
    <svg
      viewBox={`0 ${top} ${WIDE} ${620 - top}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 -z-10 size-full"
    >
      {LAYERS.slice(low ? 3 : 0).map(
        ({ points, colour, rough, contours, opacity }, i) => (
          <Land
            key={i}
            id={`${id}${i}`}
            points={ridge(random, points, rough, WIDE)}
            colour={colour}
            contours={contours}
            gap={11}
            opacity={opacity}
          />
        ),
      )}
    </svg>
  );
}
