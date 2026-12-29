"use client";

import { CircleAlert, type LucideIcon, MapPin } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { placeDetail, type PlaceOption } from "@/lib/places";

export interface PlaceValue {
  text: string;
  /** Set once a place is chosen. Typing clears it. */
  ref?: string;
}

export const EMPTY: PlaceValue = { text: "" };
const UNKNOWN = "We don't know that place yet. Try a nearby town.";
const UNAVAILABLE = "We can't look up places right now. Try again in a moment.";

async function find(text: string, signal?: AbortSignal) {
  const response = await fetch(`/api/places?q=${encodeURIComponent(text)}`, {
    signal,
  });
  if (!response.ok) throw new Error("unavailable");
  return (await response.json()) as PlaceOption[];
}

/** Turns what was typed into a place, or says why it can't. Empty text is no answer. */
export async function resolvePlace(
  value: PlaceValue,
): Promise<{ ref?: string; error?: string }> {
  if (value.ref) return { ref: value.ref };
  const text = value.text.trim();
  if (!text) return {};
  try {
    const found = await find(text);
    if (found.length === 0) return { error: UNKNOWN };
    const exact = found.filter((place) => place.exact);
    // One clear answer. Several towns can share a name, and only the traveller knows which.
    const only = exact.length === 1 ? exact[0] : found.length === 1 && found[0];
    return only
      ? { ref: only.ref }
      : { error: "Choose a place from the list." };
  } catch {
    return { error: UNAVAILABLE };
  }
}

export function PlaceField({
  label,
  placeholder,
  Icon = MapPin,
  value,
  error,
  autoFocus,
  onChange,
}: {
  label: string;
  placeholder: string;
  Icon?: LucideIcon;
  value: PlaceValue;
  error?: string;
  autoFocus?: boolean;
  onChange: (value: PlaceValue) => void;
}) {
  const id = useId();
  const [options, setOptions] = useState<PlaceOption[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const text = value.ref ? "" : value.text.trim();

  useEffect(() => {
    if (!text) return;
    const stop = new AbortController();
    const wait = setTimeout(() => {
      find(text, stop.signal).then(
        (found) => {
          setOptions(found);
          setActive(-1);
          setFailed(false);
        },
        () => {
          if (!stop.signal.aborted) setFailed(true);
        },
      );
    }, 150);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [text]);

  const shown = open && text !== "" && options.length > 0;
  const message = error ?? (failed && text ? UNAVAILABLE : undefined);

  function choose(place: PlaceOption) {
    onChange({ text: place.name, ref: place.ref });
    setOpen(false);
    setOptions([]);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!shown) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((active + step + options.length) % options.length);
    } else if (event.key === "Enter" && options[active]) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === "Escape") {
      // Closes the list only, and not a dialog around it.
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative mt-1.5">
        <Icon
          aria-hidden="true"
          className="text-muted pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2"
        />
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          autoFocus={autoFocus}
          maxLength={100}
          placeholder={placeholder}
          value={value.text}
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            shown && active >= 0 ? `${id}-${active}` : undefined
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? `${id}-error` : undefined}
          onChange={(event) => {
            onChange({ text: event.target.value });
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={`field pl-11 ${error ? "border-alert border-2" : ""}`}
        />
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={`${label}: suggestions`}
          hidden={!shown}
          className="bg-page border-field divide-line absolute inset-x-0 top-full z-20 mt-1.5 divide-y overflow-hidden rounded-lg border shadow-lg"
        >
          {options.map((place, i) => (
            <li
              key={place.ref}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Before the field loses focus, which would close the list first.
              onMouseDown={(event) => {
                event.preventDefault();
                choose(place);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 px-3.5 py-2.5 ${i === active ? "bg-panel" : ""}`}
            >
              <MapPin
                aria-hidden="true"
                className="text-muted size-5 shrink-0"
              />
              <span>
                <span className="block font-semibold">{place.name}</span>
                <span className="text-muted block text-sm">
                  {placeDetail(place)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      {message && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-alert bg-page mt-1.5 flex w-fit gap-2 text-sm font-medium"
        >
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          {message}
        </p>
      )}
    </div>
  );
}
