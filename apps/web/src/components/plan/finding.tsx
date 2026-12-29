import { CircleCheck, Circle, LoaderCircle } from "lucide-react";
import { Horizon } from "@/components/terrain";

const STEPS = ["Finding the road", "Looking for breaks", "Checking passes"];

/** Shown while we work, naming what is really happening. `at` is the step under way. */
export function Finding({ at }: { at: 0 | 1 }) {
  return (
    <div
      data-wide
      className="relative isolate flex flex-1 items-center justify-center px-4 py-16"
    >
      <Horizon />
      <div
        role="status"
        className="bg-page w-full max-w-sm rounded-2xl p-6 shadow-lg"
      >
        <p className="font-heading text-heading">Finding the road</p>
        <ul className="mt-4 space-y-3">
          {STEPS.map((text, i) => {
            // Breaks and passes are looked up together, after the road.
            const state = i < at ? "done" : i === at ? "now" : "next";
            const Icon = { done: CircleCheck, now: LoaderCircle, next: Circle }[
              state
            ];
            return (
              <li
                key={text}
                className={`flex items-center gap-3 ${state === "now" ? "font-semibold" : state === "next" ? "text-muted" : ""}`}
              >
                <Icon
                  aria-hidden="true"
                  className={`size-5 ${state === "next" ? "" : "text-pine"} ${state === "now" ? "motion-safe:animate-spin" : ""}`}
                />
                {text}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
