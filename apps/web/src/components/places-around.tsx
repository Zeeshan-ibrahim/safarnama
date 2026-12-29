"use client";

import dynamic from "next/dynamic";
import { type ReactNode, useMemo, useState, useSyncExternalStore } from "react";
import type { Picture } from "@/lib/api";
import type { LatLon } from "@/lib/journey";
import { type Item, lonLat } from "@/lib/journey-view";
import type { MapMarker } from "./journey/map-canvas";
import { HereMarker, ItemMarker, ItemStone } from "./journey/markers";
import { PlacePicture } from "./place-picture";

const MapCanvas = dynamic(() => import("./journey/map-canvas"), {
  ssr: false,
  loading: () => <p className="text-muted p-6">Loading the map…</p>,
});

export interface AroundPlace {
  slug: string;
  name: string;
  category: string | null;
  location: LatLon | null;
  picture: Picture | undefined;
  /** Beside the name, e.g. "Lake · about 1 h". */
  summary: string;
  /** Shown when the place is open. */
  details: ReactNode;
}

const NO_LINES: [] = [];

function onHashChange(changed: () => void) {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

function toItem(place: AroundPlace, location: LatLon): Item {
  return {
    id: place.slug,
    ref: `place:${place.slug}`,
    kind: place.category?.includes("viewpoint") ? "viewpoint" : "attraction",
    name: place.name,
    type: place.category,
    localName: null,
    location,
    detourMinutes: null,
    alert: null,
  };
}

/** The attractions of a destination, as a list and a map with one shared selection. */
export function PlacesAround({
  here,
  places,
  showMap,
}: {
  here: { name: string; location: LatLon | null };
  places: AroundPlace[];
  showMap: boolean;
}) {
  // A link may point at one attraction, until someone chooses another or closes it.
  const linked = useSyncExternalStore(
    onHashChange,
    () => window.location.hash.slice(1),
    () => "",
  );
  const [chosen, setChosen] = useState<string | null>();
  const [hovered, setHovered] = useState<string | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const wanted = chosen === undefined ? linked : chosen;
  const open = places.find((place) => place.slug === wanted);
  const selected = open?.slug ?? null;

  const state = (slug: string) => ({
    selected: selected === slug,
    hovered: hovered === slug,
    seen: false,
    onSelect: () => setChosen(selected === slug ? null : slug),
    onHover: (over: boolean) => setHovered(over ? slug : null),
  });

  const west = (place: LatLon) =>
    here.location !== null && place.lon < here.location.lon;
  const markers: MapMarker[] = places.flatMap((place) =>
    place.location
      ? [
          {
            id: place.slug,
            position: lonLat(place.location),
            main: true,
            layer:
              selected === place.slug ? 30 : hovered === place.slug ? 20 : 1,
            content: (
              <ItemMarker
                item={toItem(place, place.location)}
                named
                side={west(place.location) ? "left" : "right"}
                {...state(place.slug)}
              />
            ),
          },
        ]
      : [],
  );
  const mapped = showMap && !mapFailed && markers.length > 0;
  if (here.location) {
    markers.push({
      id: "here",
      position: lonLat(here.location),
      main: true,
      layer: 10,
      content: <HereMarker name={here.name} />,
    });
  }
  const focus = useMemo(
    () =>
      open?.location
        ? { id: open.slug, points: [lonLat(open.location)] }
        : null,
    [open],
  );

  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
      {mapped && (
        <section
          aria-label={`Map of places around ${here.name}`}
          className="bg-panel h-80 overflow-hidden rounded-2xl lg:sticky lg:top-6 lg:order-2 lg:h-[30rem]"
        >
          <MapCanvas
            lines={NO_LINES}
            markers={markers}
            selectedLine={null}
            focus={focus}
            overview={0}
            inPage
            onError={() => setMapFailed(true)}
          />
        </section>
      )}
      <ul className={`border-line border-t ${mapped ? "" : "lg:col-span-2"}`}>
        {places.map((place) => {
          const { onSelect, onHover, ...look } = state(place.slug);
          return (
            <li
              key={place.slug}
              id={place.slug}
              className={`scroll-mt-4 ${look.selected ? "outline-selected rounded-lg outline-2" : "border-line border-b"}`}
            >
              <h3>
                <button
                  type="button"
                  aria-expanded={look.selected}
                  onClick={onSelect}
                  onMouseEnter={() => onHover(true)}
                  onMouseLeave={() => onHover(false)}
                  className="hover:bg-panel flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-left"
                >
                  <ItemStone
                    item={toItem(place, place.location ?? { lat: 0, lon: 0 })}
                    {...look}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">
                      {place.name}
                    </span>
                    {place.summary && (
                      <span className="text-muted block text-sm">
                        {place.summary}
                      </span>
                    )}
                  </span>
                  <PlacePicture
                    picture={place.picture}
                    category={place.category}
                    seed={place.slug}
                    className="h-14 w-20 shrink-0 rounded-lg"
                  />
                </button>
              </h3>
              {look.selected && (
                <div className="px-3 pt-1 pb-4">{place.details}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
