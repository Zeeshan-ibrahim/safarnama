"use client";

import { CircleDot, LoaderCircle, Map as MapIcon, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState, useTransition } from "react";
import {
  type Addition,
  type Journey,
  type JourneyRequest,
  MAX_STOPS,
  type Stop,
} from "@/lib/journey";
import { insertStop, isFull } from "@/lib/journey-edit";
import {
  effectOf,
  type JourneyView,
  nightsLabel,
  toView,
  unanswered,
} from "@/lib/journey-view";
import { forgetJourney, lastJourney, lastTrip } from "@/lib/last-journey";
import { tripHref } from "@/lib/trips";
import { planHref } from "@/lib/trip";
import { Dialog } from "./dialog";
import { Effect } from "./journey/add-panel";
import { NightsStepper } from "./journey/nights-stepper";
import { Message } from "./notice";
import { LocationButton } from "./plan/location-button";
import { EMPTY, PlaceField, resolvePlace } from "./plan/place-field";

interface Place {
  ref: string;
  name: string;
}

interface Option {
  index: number;
  label: string;
  effect: ReturnType<typeof effectOf>;
}

interface Found {
  before: JourneyView;
  /** Ways to add the place. None when no road to it is known. */
  options: Option[];
}

async function ask<T>(path: string, body: object): Promise<T | "refused"> {
  const response = await fetch(`/api/journeys/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 422) return "refused";
  if (!response.ok) throw new Error("unavailable");
  return (await response.json()) as T;
}

function answered(journey: Journey): Journey {
  if (unanswered(journey)) throw new Error("unavailable");
  return journey;
}

/** "refused" when the journey itself can't be planned any more, e.g. a place was removed. */
async function workOut(
  journey: JourneyRequest,
  ref: string,
): Promise<Found | "refused"> {
  const { stops } = journey;
  const adding = !isFull(stops) && !stops.some((stop) => stop.ref === ref);
  const extended = { ...journey, stops: [...stops, { ref, nights: 0 }] };
  const [now, between, last] = await Promise.all([
    ask<Journey>("plan", { journey }),
    adding ? ask<Addition>("add", { journey, ref }) : null,
    adding ? ask<Journey>("plan", { journey: extended }) : null,
  ]);
  if (now === "refused") return "refused";
  const before = toView(answered(now));
  if (!between || !last) return { before, options: [] };
  if (between === "refused" || last === "refused") {
    throw new Error("unavailable");
  }
  const inside = toView(answered(between.journey));
  const { index } = between;
  const after = toView(answered(last));
  const options: Option[] = [
    {
      index,
      label: `Between ${inside.stops[index - 1]!.name} and ${inside.stops[index + 1]!.name}`,
      effect: effectOf(before, inside, index),
    },
    {
      index: stops.length,
      label: `After ${before.stops.at(-1)!.name}, as a new last stop`,
      effect: effectOf(before, after, stops.length),
    },
  ];
  return { before, options: options.filter((o) => !o.effect.noRoad) };
}

/** The journey's address, opened with one of its stops selected. */
const showing = (journey: JourneyRequest, index: number) =>
  `${tripHref(journey, lastTrip())}&show=${index}`;

function StartJourney({ place }: { place: Place }) {
  const router = useRouter();
  const [moving, startMove] = useTransition();
  const [checking, setChecking] = useState(false);
  const [from, setFrom] = useState(EMPTY);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setChecking(true);
    const start = await resolvePlace(from);
    setChecking(false);
    if (!start.ref) {
      setError(start.error ?? "Tell us where you start.");
    } else if (start.ref === place.ref) {
      setError(
        `You are going to ${place.name}. Choose another place to start.`,
      );
    } else {
      startMove(() =>
        router.push(planHref({ from: start.ref, to: place.ref })),
      );
    }
  }

  return (
    // Tall enough for the suggestions, which open below the field.
    <form onSubmit={submit} noValidate className="mt-3 min-h-80">
      <PlaceField
        label="Where are you starting from?"
        placeholder="City or town"
        Icon={CircleDot}
        value={from}
        error={error}
        onChange={(value) => {
          setFrom(value);
          setError(undefined);
        }}
      />
      <LocationButton
        onFound={(found) => {
          setFrom({ text: found.name, ref: found.ref });
          setError(undefined);
        }}
        onError={setError}
      />
      <button
        type="submit"
        disabled={checking || moving}
        className="btn btn-main mt-4 min-h-12 w-full"
      >
        Start this journey
      </button>
    </form>
  );
}

function whereItIs(view: JourneyView, index: number, stop: Stop): string {
  const before = view.stops[index - 1]?.name;
  if (!before) return "Your journey starts there.";
  if (stop.nights > 0) {
    return `You stay there for ${nightsLabel(stop.nights)}, after ${before}.`;
  }
  return index === view.stops.length - 1
    ? `Your journey ends there, after ${before}.`
    : `You pass through it, after ${before}.`;
}

function AlreadyIn({
  journey,
  index,
  found,
  onClose,
}: {
  journey: JourneyRequest;
  index: number;
  found: Found | "failed" | null;
  onClose: () => void;
}) {
  return (
    <>
      <p role="status" className="mt-2 min-h-6">
        {found &&
          found !== "failed" &&
          whereItIs(found.before, index, journey.stops[index]!)}
      </p>
      <Link
        href={showing(journey, index)}
        className="btn btn-main mt-4 min-h-12 w-full"
      >
        <MapIcon aria-hidden="true" className="size-5" />
        See it on the map
      </Link>
      <button
        type="button"
        onClick={onClose}
        className="btn btn-quiet mt-2 w-full"
      >
        Close
      </button>
    </>
  );
}

function ChooseWhere({
  place,
  journey,
  found: { before, options },
}: {
  place: Place;
  journey: JourneyRequest;
  found: Found;
}) {
  const router = useRouter();
  const [moving, startMove] = useTransition();
  const [chosen, setChosen] = useState(0);
  const [nights, setNights] = useState(0);
  const option = options[chosen];
  if (!option) {
    return (
      <div className="mt-3">
        <Message tone="alert">
          {`We don't know a road to ${place.name}, so we can't add it.`}
        </Message>
      </div>
    );
  }

  function add({ index }: Option) {
    const stops = insertStop(journey.stops, index, { ref: place.ref, nights });
    startMove(() =>
      // The journey page keeps the change in the trip.
      router.push(`${showing({ ...journey, stops }, index)}&changed=1`),
    );
  }

  return (
    <>
      <p className="text-muted">To your journey, {before.title}</p>
      <fieldset className="mt-4">
        <legend className="font-bold">Where it fits</legend>
        {options.map(({ index, label, effect }, i) => (
          <label
            key={index}
            className="flex min-h-11 cursor-pointer items-start gap-3 py-2"
          >
            <input
              type="radio"
              name="where"
              checked={i === chosen}
              onChange={() => setChosen(i)}
              className="accent-pine mt-0.5 size-5 shrink-0"
            />
            <span>
              {label}
              {effect.title && (
                <span className="text-muted block text-sm">{effect.title}</span>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <div role="status" className="mt-3 space-y-2">
        <Effect effect={option.effect} place={place.name} />
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="font-semibold">Nights here</span>
        <NightsStepper
          place={place.name}
          nights={nights}
          onChange={setNights}
        />
      </div>
      <button
        type="button"
        disabled={moving}
        onClick={() => add(option)}
        className="btn btn-main mt-4 min-h-12 w-full"
      >
        <Plus aria-hidden="true" className="size-5" />
        Add to my journey
      </button>
    </>
  );
}

function AddDialog({
  place,
  last,
  onClose,
}: {
  place: Place;
  last: JourneyRequest | null;
  onClose: () => void;
}) {
  const [journey, setJourney] = useState(last);
  const [found, setFound] = useState<Found | "failed" | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!journey) return;
    let current = true;
    workOut(journey, place.ref).then(
      (result) => {
        if (!current) return;
        if (result === "refused") {
          forgetJourney();
          setJourney(null);
        } else setFound(result);
      },
      () => {
        if (current) setFound("failed");
      },
    );
    return () => {
      current = false;
    };
  }, [journey, place.ref, tries]);

  if (!journey) {
    return (
      <Dialog title={`Start a journey to ${place.name}`} onClose={onClose}>
        <StartJourney place={place} />
      </Dialog>
    );
  }
  const index = journey.stops.findIndex((stop) => stop.ref === place.ref);
  if (index >= 0) {
    return (
      <Dialog
        title={`${place.name} is already in your journey`}
        onClose={onClose}
      >
        <AlreadyIn {...{ journey, index, found, onClose }} />
      </Dialog>
    );
  }
  return (
    <Dialog title={`Add ${place.name}`} onClose={onClose}>
      {isFull(journey.stops) ? (
        <>
          <p className="mt-2">
            {`Your journey already has ${MAX_STOPS} stops, which is the most it can have. Remove one to make room.`}
          </p>
          <Link
            href={tripHref(journey, lastTrip())}
            className="btn btn-main mt-4 min-h-12 w-full"
          >
            Open my journey
          </Link>
        </>
      ) : found === "failed" ? (
        <div className="mt-3">
          <Message tone="info">
            We couldn&apos;t work out the new route.
          </Message>
          <button
            type="button"
            onClick={() => {
              setFound(null);
              setTries(tries + 1);
            }}
            className="btn btn-main mt-4 min-h-12 w-full"
          >
            Try again
          </button>
        </div>
      ) : found ? (
        <ChooseWhere {...{ place, journey, found }} />
      ) : (
        <p role="status" className="mt-3 flex items-center gap-2 pb-4">
          <LoaderCircle
            aria-hidden="true"
            className="text-pine size-5 motion-safe:animate-spin"
          />
          Seeing where it fits
        </p>
      )}
    </Dialog>
  );
}

export function AddToJourney({
  place,
  className = "btn-main",
}: {
  place: Place;
  className?: string;
}) {
  // The journey is read when the button is pressed, because another tab may have changed it.
  const [open, setOpen] = useState<{ last: JourneyRequest | null } | null>(
    null,
  );
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen({ last: lastJourney() })}
        className={`btn ${className}`}
      >
        <Plus aria-hidden="true" className="size-5" />
        Add to my journey
      </button>
      {open && (
        <AddDialog
          place={place}
          last={open.last}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
