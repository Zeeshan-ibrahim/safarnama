"use client";

import {
  Bus,
  Car,
  CircleCheck,
  CircleDot,
  KeyRound,
  LocateFixed,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import type { PlaceOption } from "@/lib/places";
import { type Answers, planHref, type Step, STEPS } from "@/lib/trip";
import type { Places } from "./answers";
import {
  EMPTY,
  PlaceField,
  type PlaceValue,
  resolvePlace,
} from "./place-field";

const TITLES: Record<Step, string> = {
  from: "Where are you starting from?",
  to: "Where do you want to go?",
  by: "How will you travel?",
  style: "How do you like to travel?",
};

const QUICK = [
  { ref: "place:karimabad", text: "Karimabad, Hunza" },
  { ref: "place:naran", text: "Naran" },
  { ref: "place:skardu", text: "Skardu" },
  { ref: "place:gilgit", text: "Gilgit" },
];

function Option({
  name,
  value,
  title,
  text,
  Icon,
  disabled = false,
  checked,
  onChange,
  children,
}: {
  name: string;
  value: string;
  title: string;
  text?: string;
  Icon?: LucideIcon;
  disabled?: boolean;
  checked: boolean;
  onChange: () => void;
  children?: ReactNode;
}) {
  return (
    <label
      className={`has-[:focus-visible]:outline-lake relative block rounded-lg border p-4 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 ${
        disabled
          ? "border-field bg-panel text-muted"
          : checked
            ? "border-pine bg-pine-tint outline-pine cursor-pointer outline-1"
            : "border-field hover:bg-panel cursor-pointer"
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="sr-only"
      />
      <span className="flex items-center gap-4">
        {Icon && (
          <Icon
            aria-hidden="true"
            className={`size-6 shrink-0 ${disabled ? "" : "text-pine"}`}
          />
        )}
        <span className="flex-1 pr-8">
          <span className="block font-semibold">{title}</span>
          {text && <span className="text-muted block text-sm">{text}</span>}
        </span>
      </span>
      {checked && (
        <CircleCheck
          aria-hidden="true"
          className="text-pine absolute top-4 right-4 size-6"
        />
      )}
      {children}
    </label>
  );
}

/** A small road, with solid stones for nights and open ones for breaks. */
function StyleRoad({
  d,
  stones,
}: {
  d: string;
  stones: [number, number, boolean][];
}) {
  return (
    <svg
      viewBox="0 0 220 84"
      aria-hidden="true"
      className="mt-3 w-full max-w-72"
    >
      <path d={d} fill="none" strokeWidth={4} className="stroke-pine" />
      {stones.map(([x, y, night]) => (
        <path
          key={x}
          d={`M${x - 5} ${y}v-8a5 5 0 0 1 10 0v8z`}
          strokeWidth={1.8}
          className={`stroke-pine ${night ? "fill-pine" : "fill-page"}`}
        />
      ))}
    </svg>
  );
}

function LocationButton({
  onFound,
  onError,
}: {
  onFound: (place: PlaceOption) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function locate() {
    setBusy(true);
    try {
      const { coords } = await new Promise<GeolocationPosition>((ok, fail) =>
        navigator.geolocation.getCurrentPosition(ok, fail, { timeout: 10_000 }),
      );
      // About a kilometre is enough to find a town, so nothing more exact leaves the device.
      const round = (value: number) => Math.round(value * 100) / 100;
      const response = await fetch("/api/places/nearest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lat: round(coords.latitude),
          lon: round(coords.longitude),
        }),
      });
      if (response.status === 404) {
        onError("There is no town we know near you. Type a town instead.");
      } else if (!response.ok) {
        throw new Error("unavailable");
      } else {
        onFound((await response.json()) as PlaceOption);
      }
    } catch {
      onError("We couldn't get your location. Type your town instead.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        disabled={busy}
        onClick={locate}
        className="btn btn-second"
      >
        <LocateFixed aria-hidden="true" className="size-5" />
        {busy ? "Finding your town…" : "Use my location"}
      </button>
      <p className="text-muted mt-2 text-sm">
        We only use it to find the nearest town. Your browser will ask you
        first.
      </p>
    </div>
  );
}

export function Question({
  step,
  answers,
  places,
}: {
  step: Step;
  answers: Answers;
  places: Places;
}) {
  const router = useRouter();
  const [moving, startMove] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const asksPlace = step === "from" || step === "to";
  const known = asksPlace ? places[step] : undefined;
  const [place, setPlace] = useState<PlaceValue>(
    known ? { text: known.name, ref: known.ref } : EMPTY,
  );
  const [by, setBy] = useState(answers.by ?? "own");
  const [style, setStyle] = useState(answers.style ?? "explore");
  const [error, setError] = useState<string>();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    // A place question puts the cursor in its field instead.
    if (!asksPlace) heading.current?.focus();
  }, [asksPlace]);

  const go = (answer: Answers) =>
    startMove(() => router.push(planHref({ ...answers, ...answer })));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step === "by") return go({ by });
    if (step === "style") return go({ style });
    setChecking(true);
    const { ref, error: problem } = await resolvePlace(place);
    setChecking(false);
    const other = step === "from" ? answers.to : answers.from;
    if (!ref) {
      setError(
        problem ??
          (step === "from"
            ? "Choose where you start, then continue."
            : "Choose where you want to go, then continue."),
      );
    } else if (ref === other) {
      setError("You start and end in the same place. Choose somewhere else.");
    } else {
      go({ [step]: ref });
    }
  }

  function change(value: PlaceValue) {
    setPlace(value);
    setError(undefined);
  }

  const index = STEPS.indexOf(step);
  const busy = moving || checking;
  return (
    <form onSubmit={submit} noValidate>
      <h1 ref={heading} tabIndex={-1} className="text-title mt-6 outline-none">
        {TITLES[step]}
      </h1>
      <div className="mt-6">
        {asksPlace && (
          <PlaceField
            label={step === "from" ? "Starting point" : "Destination"}
            placeholder={
              step === "from" ? "City or town" : "Hunza, Naran, Skardu"
            }
            Icon={step === "from" ? CircleDot : undefined}
            value={place}
            error={error}
            autoFocus
            onChange={change}
          />
        )}
        {step === "from" && (
          <LocationButton
            onFound={({ name, ref }) => change({ text: name, ref })}
            onError={setError}
          />
        )}
        {step === "to" && (
          <fieldset className="mt-5">
            <legend className="text-muted text-sm">Or pick one of these</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {QUICK.map((quick) => (
                <button
                  key={quick.ref}
                  type="button"
                  aria-pressed={place.ref === quick.ref}
                  onClick={() => change(quick)}
                  className="btn btn-second aria-pressed:border-pine aria-pressed:bg-pine-tint px-4"
                >
                  {quick.text}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {step === "by" && (
          <fieldset className="space-y-3">
            <legend className="sr-only">{TITLES.by}</legend>
            <Option
              name="by"
              value="own"
              title="Own car"
              Icon={Car}
              checked={by === "own"}
              onChange={() => setBy("own")}
            />
            <Option
              name="by"
              value="rental"
              title="Rental car"
              text="Same route. We don't include the hire price."
              Icon={KeyRound}
              checked={by === "rental"}
              onChange={() => setBy("rental")}
            />
            <Option
              name="by"
              value="public"
              title="Public transport"
              text="We can't plan this yet"
              Icon={Bus}
              disabled
              checked={false}
              onChange={() => undefined}
            />
          </fieldset>
        )}
        {step === "style" && (
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">{TITLES.style}</legend>
            <Option
              name="style"
              value="direct"
              title="Go direct"
              text="Fewer nights, with breaks on the way"
              checked={style === "direct"}
              onChange={() => setStyle("direct")}
            >
              <StyleRoad
                d="M16 72C80 66 150 44 204 18"
                stones={[
                  [16, 74, true],
                  [76, 63, false],
                  [140, 45, false],
                  [204, 20, true],
                ]}
              />
            </Option>
            <Option
              name="style"
              value="explore"
              title="Explore along the way"
              text="More places and nights on the route"
              checked={style === "explore"}
              onChange={() => setStyle("explore")}
            >
              <StyleRoad
                d="M16 72C36 72 44 50 62 50S84 74 104 72 118 32 138 32 158 48 174 44 192 24 204 18"
                stones={[
                  [16, 74, true],
                  [62, 51, true],
                  [82, 64, false],
                  [104, 74, true],
                  [120, 46, false],
                  [138, 33, true],
                  [174, 46, false],
                  [204, 20, true],
                ]}
              />
            </Option>
          </fieldset>
        )}
      </div>
      <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row">
        {index > 0 && (
          <button
            type="button"
            onClick={() =>
              startMove(() => router.push(planHref(answers, STEPS[index - 1])))
            }
            className="btn btn-quiet"
          >
            Back
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="btn btn-main min-h-12 sm:min-w-44"
        >
          {step === "style" ? "Show my journey" : "Continue"}
        </button>
      </div>
    </form>
  );
}
