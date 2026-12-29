import { type ReactNode, useId } from "react";

// Illustrations drawn from terrain. They show a kind of place, never the real one, and the
// seed makes two places of the same kind look different.

const WIDTH = 400;
const HEIGHT = 250;
const STEP = 8;

export type ArtKind =
  | "lake"
  | "fort"
  | "glacier"
  | "pass"
  | "valley"
  | "desert"
  | "viewpoint"
  | "town";

const KINDS: [RegExp, ArtKind][] = [
  [/lake/, "lake"],
  [/fort|palace|castle/, "fort"],
  [/glacier/, "glacier"],
  [/pass/, "pass"],
  [/desert/, "desert"],
  [/viewpoint|rock|peak|mountain/, "viewpoint"],
  [/city|mosque/, "town"],
];

export function artKind(category: string | null): ArtKind {
  const name = category?.toLowerCase() ?? "";
  return KINDS.find(([pattern]) => pattern.test(name))?.[1] ?? "valley";
}

/** The same seed always gives the same numbers, so the server and browser agree. */
function randomFrom(seed: string): () => number {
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

type Point = readonly [x: number, y: number];

/** Heights along a smooth line through the points, with rock-like roughness. */
function ridge(random: () => number, points: Point[], rough: number): Point[] {
  const result: Point[] = [];
  let drift = 0;
  for (let x = -STEP; x <= WIDTH + STEP; x += STEP) {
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

const line = (points: Point[]) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
const ground = (points: Point[]) => `${line(points)}V${HEIGHT + 50}H${-STEP}Z`;

/** Snow on everything above a height, with a zigzag lower edge. */
function snow(points: Point[], below: number): string {
  let path = "";
  let run: Point[] = [];
  const close = () => {
    if (run.length > 2) {
      const edge = run
        .slice(1, -1)
        .map(([x, y], i): Point => [x, Math.max(y, below - (i % 2 ? 14 : 0))])
        .reverse();
      path += `${line(run)}${line(edge).replace("M", "L")}Z`;
    }
    run = [];
  };
  for (const point of points) {
    if (point[1] < below) run.push(point);
    else close();
  }
  close();
  return path;
}

function Land({
  id,
  points,
  colour,
  contours = 0,
}: {
  id: string;
  points: Point[];
  colour: string;
  contours?: number;
}) {
  return (
    <>
      <defs>
        <path id={id} d={ground(points)} />
      </defs>
      <use href={`#${id}`} fill={`var(--art-${colour})`} />
      {Array.from({ length: contours }, (_, i) => (
        <use
          key={i}
          href={`#${id}`}
          y={(i + 1) * 8}
          fill="none"
          stroke="var(--art-front)"
          strokeOpacity={0.3}
          strokeWidth={0.8}
        />
      ))}
    </>
  );
}

const Fill = ({ d, colour }: { d: string; colour: string }) => (
  <path d={d} fill={`var(--art-${colour})`} />
);

function Trees({ at }: { at: Point[] }) {
  return at.map(([x, y]) => (
    <ellipse key={x} cx={x} cy={y} rx={3} ry={12} fill="var(--art-front)" />
  ));
}

function draw(kind: ArtKind, random: () => number, id: string): ReactNode {
  const vary = (value: number, by: number) => value + (random() - 0.5) * 2 * by;
  const land = (
    name: string,
    points: Point[],
    colour: string,
    contours = 0,
    rough = 6,
  ) => {
    const shape = ridge(random, points, rough);
    return {
      shape,
      node: <Land id={id + name} {...{ points: shape, colour, contours }} />,
    };
  };
  // Two slopes that meet in the middle, for a pass, a valley or a glacier.
  const slopes = (middle: number, floor: number, inner = 0) => ({
    left: [
      [0, vary(20, 12)],
      [middle * 0.55, vary(85, 12)],
      [middle - inner, floor + 5],
      [WIDTH, floor + 60],
    ] as Point[],
    right: [
      [0, floor + 60],
      [middle + inner, floor + 5],
      [middle + (WIDTH - middle) * 0.5, vary(90, 12)],
      [WIDTH, vary(18, 12)],
    ] as Point[],
  });

  switch (kind) {
    case "lake": {
      const peak = vary(230, 70);
      const mountain = land(
        "m",
        [
          [0, vary(115, 8)],
          [peak - 90, vary(105, 8)],
          [peak, vary(32, 8)],
          [peak + 90, vary(95, 8)],
          [WIDTH, vary(105, 10)],
        ],
        "mid",
        9,
      );
      return (
        <>
          {mountain.node}
          <Fill d={snow(mountain.shape, 84)} colour="snow" />
          {
            land(
              "n",
              [
                [0, 156],
                [WIDTH, 162],
              ],
              "near",
              0,
              4,
            ).node
          }
          <Fill d={`M0 166H${WIDTH}V${HEIGHT}H0Z`} colour="water" />
          {Array.from({ length: 12 }, (_, i) => {
            const x = random() * 330;
            const y = 174 + i * 5;
            return (
              <path
                key={i}
                d={`M${x.toFixed()} ${y}h${(30 + random() * 60).toFixed()}`}
                stroke="var(--art-snow)"
                strokeOpacity={0.55}
              />
            );
          })}
          {
            land(
              "f",
              [
                [0, vary(202, 6)],
                [vary(170, 40), 236],
                [WIDTH, vary(240, 6)],
              ],
              "front",
              4,
            ).node
          }
        </>
      );
    }
    case "fort": {
      const x = vary(200, 45);
      return (
        <>
          {
            land(
              "a",
              [
                [0, 108],
                [200, 116],
                [WIDTH, 104],
              ],
              "far",
              3,
            ).node
          }
          {
            land(
              "m",
              [
                [0, 130],
                [200, 140],
                [WIDTH, 132],
              ],
              "mid",
              5,
            ).node
          }
          {
            land(
              "n",
              [
                [0, vary(188, 8)],
                [x - 85, vary(168, 6)],
                [x - 48, 120],
                [x + 48, 120],
                [x + 85, vary(168, 6)],
                [WIDTH, vary(184, 8)],
              ],
              "near",
              10,
              3,
            ).node
          }
          <g transform={`translate(${x.toFixed()} 122)`}>
            <path
              d="M-42 0v-38h28v12h14v6h14v-26h22V0z"
              fill="var(--art-wall)"
            />
            <path
              d="M-24-38h10V0h-10zM26-46h10V0H26z"
              fill="var(--art-front)"
              opacity={0.2}
            />
            <path
              d="M-37-30h4v6h-4zm8 0h4v6h-4zm20 14h4v6h-4zm9 0h4v6h-4zm19-22h4v6h-4zm8 0h4v6h-4z"
              fill="var(--art-front)"
            />
          </g>
          {
            land(
              "f",
              [
                [0, 222],
                [WIDTH, 220],
              ],
              "front",
              3,
              3,
            ).node
          }
        </>
      );
    }
    case "glacier": {
      const { left, right } = slopes(200, 95, 20);
      const back = land("b", left, "mid", 6);
      const other = land("c", right, "mid", 6);
      return (
        <>
          {back.node}
          {other.node}
          <Fill d={snow(back.shape, 64)} colour="snow" />
          <Fill d={snow(other.shape, 64)} colour="snow" />
          <Fill
            d="M165 95h85c-6 45 22 70 60 155H100c40-70 72-105 65-155z"
            colour="snow"
          />
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              d={`M${168 - i * 7} ${108 + i * 15}q${40 + i * 8} 14 ${80 + i * 16} 0`}
              fill="none"
              stroke="var(--art-water)"
              strokeOpacity={0.6}
              strokeWidth={1.5}
            />
          ))}
          {
            land(
              "n",
              [
                [0, vary(90, 10)],
                [90, vary(150, 10)],
                [165, 262],
                [WIDTH, 290],
              ],
              "near",
              10,
            ).node
          }
          {
            land(
              "f",
              [
                [0, 300],
                [225, 262],
                [320, vary(160, 10)],
                [WIDTH, vary(85, 10)],
              ],
              "front",
              6,
            ).node
          }
        </>
      );
    }
    case "pass":
    case "valley": {
      const middle = vary(210, 25);
      const floor = 165;
      const { left, right } = slopes(middle, floor);
      const a = land("l", left, "near", 12);
      const b = land("r", right, "mid", 12);
      const isPass = kind === "pass";
      const base = land(
        "g",
        [
          [0, floor + 4],
          [WIDTH, floor + 2],
        ],
        isPass ? "front" : "far",
        8,
        2,
      );
      const m = Math.round(middle);
      return (
        <>
          {
            land(
              "a",
              [
                [0, 110],
                [middle, 98],
                [WIDTH, 110],
              ],
              "far",
              5,
            ).node
          }
          {b.node}
          {a.node}
          {isPass && (
            <>
              <Fill d={snow(a.shape, 58)} colour="snow" />
              <Fill d={snow(b.shape, 58)} colour="snow" />
            </>
          )}
          {base.node}
          <path
            d={
              isPass
                ? `M${m} 150c6 18-28 20 20 28s-140 14-60 26 150 22 60 34-120 14-160 14`
                : `M${m} 165c26 16-48 18-34 38s90 12 60 50`
            }
            fill="none"
            stroke={isPass ? "var(--art-snow)" : "var(--art-water)"}
            strokeWidth={isPass ? 4 : 10}
            strokeLinecap="round"
          />
          {!isPass && (
            <Trees
              at={Array.from({ length: 9 }, (_, i) => [
                Math.round(18 + i * 44 + random() * 22),
                Math.round(182 + random() * 40),
              ])}
            />
          )}
        </>
      );
    }
    case "desert":
      return (
        <>
          {
            land(
              "m",
              [
                [0, 95],
                [vary(150, 30), 90],
                [WIDTH, 112],
              ],
              "mid",
              5,
              3,
            ).node
          }
          {
            land(
              "a",
              [
                [0, 126],
                [120, 148],
                [vary(250, 25), 124],
                [WIDTH, 146],
              ],
              "wall",
              5,
              0,
            ).node
          }
          {
            land(
              "b",
              [
                [0, 150],
                [130, 172],
                [vary(300, 25), 142],
                [WIDTH, 156],
              ],
              "sand",
              8,
              0,
            ).node
          }
          {
            land(
              "c",
              [
                [0, 184],
                [vary(110, 25), 178],
                [290, 216],
                [WIDTH, 204],
              ],
              "dune",
              7,
              0,
            ).node
          }
        </>
      );
    case "viewpoint": {
      const peaks = land(
        "m",
        [
          [0, 110],
          [vary(48, 8), vary(45, 10)],
          [88, 104],
          [vary(135, 8), vary(40, 10)],
          [180, 104],
          [vary(222, 8), vary(36, 10)],
          [272, 118],
          [vary(322, 8), vary(60, 10)],
          [WIDTH, 112],
        ],
        "mid",
        10,
      );
      return (
        <>
          {peaks.node}
          <Fill d={snow(peaks.shape, 70)} colour="snow" />
          {
            land(
              "n",
              [
                [0, 158],
                [WIDTH, 164],
              ],
              "near",
              6,
              3,
            ).node
          }
          <path
            d="M8 140h92M14 134v22M40 134v22M66 134v22M92 134v22"
            stroke="var(--art-wall)"
            strokeWidth={2.5}
          />
          {
            land(
              "f",
              [
                [0, 154],
                [105, 156],
                [170, 205],
                [280, 246],
                [WIDTH, 240],
              ],
              "front",
              8,
              3,
            ).node
          }
        </>
      );
    }
    case "town":
      return (
        <>
          {
            land(
              "m",
              [
                [0, 112],
                [vary(260, 60), 84],
                [WIDTH, 98],
              ],
              "mid",
              9,
              3,
            ).node
          }
          {
            land(
              "n",
              [
                [0, 160],
                [WIDTH, 157],
              ],
              "near",
              0,
              2,
            ).node
          }
          <Trees
            at={Array.from({ length: 6 }, (_, i) => [
              Math.round(30 + i * 62 + random() * 24),
              Math.round(168 + random() * 40),
            ])}
          />
          {Array.from({ length: 24 }, (_, i) => {
            const x = Math.round(24 + (i % 8) * 45 + random() * 26);
            const y = Math.round(164 + Math.floor(i / 8) * 20 + random() * 10);
            return (
              <g key={i} transform={`translate(${x} ${y})`}>
                <path d="M0 0h26v13H0z" fill="var(--art-wall)" />
                <path
                  d="M0 0h26v2H0zM5 5h3v4H5zm8 0h3v4h-3z"
                  fill="var(--art-front)"
                  fillOpacity={0.7}
                />
              </g>
            );
          })}
        </>
      );
  }
}

export function PlaceArt({
  category,
  seed,
  className,
}: {
  category: string | null;
  seed: string;
  className?: string;
}) {
  const id = useId();
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={className}
    >
      <rect width={WIDTH} height={HEIGHT} fill="var(--art-sky)" />
      {draw(artKind(category), randomFrom(seed), id)}
    </svg>
  );
}
