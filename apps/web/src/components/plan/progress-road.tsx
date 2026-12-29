import { STEPS } from "@/lib/trip";

const WIDTH = 560;
const END = STEPS.length;
const x = (step: number) => 16 + (step / END) * (WIDTH - 32);
const y = (step: number) => 34 + 12 * Math.sin((step / END) * Math.PI * 3);
const path = (from: number, to: number) =>
  Array.from({ length: 41 }, (_, i) => {
    const step = from + ((to - from) * i) / 40;
    return `${i ? "L" : "M"}${x(step).toFixed(1)} ${y(step).toFixed(1)}`;
  }).join("");

/** The road so far: a stone for each answer, and dots for what is left to ask. */
export function ProgressRoad({ step }: { step: number }) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} 60`}
      role="img"
      aria-label={
        step < END ? `Question ${step + 1} of ${END}` : "All answered"
      }
      className="w-full"
    >
      <path
        d={path(step, END)}
        fill="none"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeDasharray="0.1 8"
        className="stroke-field"
      />
      {step > 0 && (
        <path
          d={path(0, step)}
          fill="none"
          strokeWidth={5}
          strokeLinecap="round"
          className="stroke-pine"
        />
      )}
      {Array.from({ length: step }, (_, i) => (
        <g key={i} transform={`translate(${x(i) - 9} ${y(i) - 21})`}>
          <path
            d="M0 22V9a9 9 0 0 1 18 0v13z"
            strokeWidth={3}
            className="fill-pine stroke-page [paint-order:stroke]"
          />
          <path
            d="m5 11 3 3 5-6"
            fill="none"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-page"
          />
        </g>
      ))}
      <circle
        cx={x(step)}
        cy={y(step)}
        r={7}
        strokeWidth={4}
        className="fill-page stroke-pine"
      />
    </svg>
  );
}
