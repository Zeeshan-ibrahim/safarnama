import { ArrowLeft, LoaderCircle, MapPin, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Message } from "@/components/notice";
import { EMPTY, PlaceField } from "@/components/plan/place-field";
import type { Addition } from "@/lib/journey";
import {
  effectOf,
  type Idea,
  type JourneyView,
  toView,
} from "@/lib/journey-view";
import { ItemStone, StopStone } from "./markers";
import { NightsStepper } from "./nights-stepper";

export interface Place {
  ref: string;
  name: string;
}

function Back({
  children,
  onClick,
}: {
  children: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-pine -ml-1 flex min-h-11 cursor-pointer items-center gap-2 px-1 font-semibold hover:underline"
    >
      <ArrowLeft aria-hidden="true" className="size-5" />
      {children}
    </button>
  );
}

export function AddPanel({
  ideas,
  used,
  picking,
  hovered,
  onHover,
  onPick,
  onPlace,
  onBack,
}: {
  ideas: Idea[];
  used: (ref: string) => boolean;
  picking: boolean; // on a phone, with the map in full view
  hovered: string | null;
  onHover: (id: string | null) => void;
  onPick: () => void;
  onPlace: (place: Place) => void;
  onBack: () => void;
}) {
  const [search, setSearch] = useState(EMPTY);
  const [error, setError] = useState<string>();
  return (
    <>
      <Back onClick={onBack}>Edit your journey</Back>
      <h1 tabIndex={-1} className="text-heading outline-none">
        {picking ? "Choose a stone on the map" : "Add a stop"}
      </h1>
      <div className="mt-4">
        <PlaceField
          label="Search for a place"
          placeholder="Town, lake or fort"
          Icon={Search}
          value={search}
          error={error}
          onChange={(value) => {
            setSearch(value);
            setError(undefined);
            if (!value.ref) return;
            if (used(value.ref)) {
              setError(`${value.text} is already in your journey.`);
            } else {
              onPlace({ ref: value.ref, name: value.text });
            }
          }}
        />
      </div>
      {ideas.length > 0 && (
        <>
          <button
            type="button"
            onClick={onPick}
            className="btn btn-second mt-3 w-full md:hidden"
          >
            <MapPin aria-hidden="true" className="size-5" />
            Pick from the map
          </button>
          <h2 className="mt-5 text-base font-bold">Along your route</h2>
          <ul className="mt-1">
            {ideas.map(({ item, detail }) => (
              <li key={item.id} className="border-line border-b">
                <button
                  type="button"
                  onClick={() => onPlace(item)}
                  onMouseEnter={() => onHover(item.id)}
                  onMouseLeave={() => onHover(null)}
                  onFocus={() => onHover(item.id)}
                  onBlur={() => onHover(null)}
                  className="hover:bg-panel flex w-full cursor-pointer items-center gap-3 py-2 text-left"
                >
                  <ItemStone
                    item={item}
                    selected={false}
                    hovered={hovered === item.id}
                    seen={false}
                  />
                  <span className="flex-1">
                    <span className="sr-only">Add </span>
                    <span className="block font-semibold">{item.name}</span>
                    <span className="text-muted block text-sm">{detail}</span>
                  </span>
                  <Plus aria-hidden="true" className="text-pine size-5" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** What a new stop does to the journey, with its warnings. */
export function Effect({
  effect,
  place,
}: {
  effect: ReturnType<typeof effectOf>;
  place: string;
}) {
  return (
    <>
      {effect.totals ? (
        <div className="bg-panel rounded-lg p-4">
          {effect.title && <p className="text-subheading">{effect.title}</p>}
          <p className="text-muted mt-1 text-sm">{effect.totals}</p>
        </div>
      ) : (
        <Message tone="alert">
          {effect.noRoad
            ? `We don't know a road to ${place}, so we can't add it.`
            : "Part of this journey has no road that we know, so there are no totals."}
        </Message>
      )}
      {effect.alerts.map((text) => (
        <Message key={text} tone="alert">
          {text}
        </Message>
      ))}
    </>
  );
}

export interface Preview {
  place: Place;
  /** Null while it is being worked out. */
  result: Addition | "failed" | null;
}

export function PreviewPanel({
  preview: { place, result },
  before,
  onRetry,
  onAdd,
  onBack,
}: {
  preview: Preview;
  before: JourneyView;
  onRetry: () => void;
  onAdd: (nights: number) => void;
  onBack: () => void;
}) {
  const [nights, setNights] = useState(0);
  const done = result !== null && result !== "failed" ? result : null;
  const after = done && toView(done.journey);
  const effect = after && effectOf(before, after, done.index);
  return (
    <>
      <Back onClick={onBack}>Add a stop</Back>
      <div className="mt-1 flex items-center gap-3">
        {after && (
          <StopStone
            stop={{ ...after.stops[done.index]!, number: null }}
            selected
            hovered={false}
            seen={false}
          />
        )}
        <div>
          <h1 tabIndex={-1} className="text-heading outline-none">
            {place.name}
          </h1>
          {effect && <p className="text-muted text-sm">{effect.detail}</p>}
        </div>
      </div>
      <div role="status" className="mt-4 space-y-2">
        {result === null && (
          <p className="flex items-center gap-2">
            <LoaderCircle
              aria-hidden="true"
              className="text-pine size-5 motion-safe:animate-spin"
            />
            Working out the new route
          </p>
        )}
        {result === "failed" && (
          <Message tone="info">
            We couldn&apos;t work out the new route.
          </Message>
        )}
        {effect && <Effect effect={effect} place={place.name} />}
      </div>
      {effect && !effect.noRoad && (
        <>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span>
              <span className="block font-semibold">Nights here</span>
              <span className="text-muted block text-sm">
                0 nights makes it a pass-through stop
              </span>
            </span>
            <NightsStepper
              place={place.name}
              nights={nights}
              onChange={setNights}
            />
          </div>
          <button
            type="button"
            onClick={() => onAdd(nights)}
            className="btn btn-main mt-4 min-h-12 w-full"
          >
            <Plus aria-hidden="true" className="size-5" />
            Add stop
          </button>
        </>
      )}
      {result === "failed" && (
        <button
          type="button"
          onClick={onRetry}
          className="btn btn-main mt-4 min-h-12 w-full"
        >
          Try again
        </button>
      )}
      <button
        type="button"
        onClick={onBack}
        className="btn btn-quiet mt-2 w-full"
      >
        Not this one
      </button>
    </>
  );
}
