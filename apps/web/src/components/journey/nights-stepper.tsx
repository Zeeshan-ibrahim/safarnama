import { Minus, Plus } from "lucide-react";
import { MAX_NIGHTS } from "@/lib/journey-edit";

const BUTTON =
  "flex size-11 cursor-pointer items-center justify-center hover:bg-panel aria-disabled:cursor-default aria-disabled:opacity-40";

/** The buttons are never truly disabled, because that would take the focus away. */
export function NightsStepper({
  place,
  nights,
  onChange,
}: {
  place: string;
  nights: number;
  onChange: (nights: number) => void;
}) {
  const none = nights === 0;
  const most = nights === MAX_NIGHTS;
  return (
    <div
      role="group"
      aria-label={`Nights in ${place}`}
      className="border-field bg-page flex shrink-0 items-center overflow-hidden rounded-lg border"
    >
      <button
        type="button"
        aria-label="One night less"
        aria-disabled={none}
        onClick={() => !none && onChange(nights - 1)}
        className={BUTTON}
      >
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <output className="min-w-8 text-center font-semibold tabular-nums">
        {nights}
      </output>
      <button
        type="button"
        aria-label="One night more"
        aria-disabled={most}
        onClick={() => !most && onChange(nights + 1)}
        className={BUTTON}
      >
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
