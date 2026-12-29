"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { Sources } from "@/components/data-status";
import { formatDate } from "@/lib/format";
import type { Journey, LonLat } from "@/lib/journey";
import {
  focusPoints,
  type Item,
  type ItemKind,
  KIND_LABELS,
  kmLabel,
  legItems,
  nightsLabel,
  ownerOf,
  timeLabel,
  toView,
} from "@/lib/journey-view";
import { Alert, Itinerary } from "./itinerary";
import type { MapMarker } from "./map-canvas";
import { ItemMarker, StopMarker } from "./markers";

const MapCanvas = dynamic(() => import("./map-canvas"), {
  ssr: false,
  loading: () => (
    <p role="status" className="text-muted p-6">
      Loading the map…
    </p>
  ),
});

// Phones only. From `md` up, the itinerary is a column beside the map. The map ends where
// the sheet begins, so a marker the map brings into view is never behind the sheet.
const SHEETS = {
  peek: { panel: "h-32", map: "bottom-28", next: "half" },
  half: { panel: "h-1/2", map: "bottom-[calc(50%-1rem)]", next: "full" },
  full: { panel: "h-[94%]", map: "bottom-[calc(50%-1rem)]", next: "peek" },
} as const;
type Sheet = keyof typeof SHEETS;
const ORDER: Sheet[] = ["peek", "half", "full"];

const lonLat = (l: { lat: number; lon: number }): LonLat => [l.lon, l.lat];

export function JourneyScreen({ journey }: { journey: Journey }) {
  const view = useMemo(() => toView(journey), [journey]);
  // One selection for the map and the itinerary. Neither keeps its own.
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<ItemKind>>(new Set());
  const [overview, setOverview] = useState(0);
  const [sheet, setSheet] = useState<Sheet>("half");
  const [mapFailed, setMapFailed] = useState(false);
  const [retrying, startRetry] = useTransition();
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef({ from: 0, moved: false });

  function select(id: string | null) {
    setSelected(id);
    // Show the itinerary and the map together, whichever one was used.
    if (id) setSheet("half");
  }

  useEffect(() => {
    const box = panel.current;
    if (!selected || !box) return;
    const row = [...box.querySelectorAll<HTMLElement>("[data-row]")].find(
      (r) => r.dataset.row === selected,
    );
    if (!row) return;
    const top =
      row.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (top >= 0 && top < box.clientHeight * 0.6) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({
      top: box.scrollTop + top - 12,
      behavior: still ? "auto" : "smooth",
    });
  }, [selected]);

  useEffect(() => {
    // The lowest height only has room for the title and totals.
    if (sheet === "peek" && panel.current) panel.current.scrollTop = 0;
  }, [sheet]);

  const lines = useMemo(
    () => view.legs.map((leg) => ({ id: leg.id, points: leg.line })),
    [view],
  );
  const focus = useMemo(
    () =>
      selected ? { id: selected, points: focusPoints(view, selected) } : null,
    [view, selected],
  );

  const active = selected && ownerOf(selected);
  const kinds = [
    ...new Set(
      [
        ...view.legs.flatMap(legItems),
        ...view.stops.flatMap((s) => [...s.sights, ...s.stays]),
      ].map((i) => i.kind),
    ),
  ].filter((kind) => kind !== "pass"); // a warning can't be switched off

  const state = (id: string) => ({
    selected: selected === id,
    hovered: hovered === id,
    onSelect: () => select(selected === id ? null : id),
    onHover: (over: boolean) => setHovered(over ? id : null),
  });
  const layer = (id: string, base: number) =>
    selected === id ? 30 : hovered === id ? 20 : base;
  const itemMarker = (item: Item): MapMarker => ({
    id: item.id,
    position: lonLat(item.location),
    anchor: "center",
    layer: layer(item.id, item.alert ? 5 : 1),
    content: <ItemMarker item={item} {...state(item.id)} />,
  });

  const items = [
    // One choice per break until its drive is open, to keep the whole journey readable.
    ...view.legs.flatMap((leg) =>
      leg.pauses.flatMap((pause) =>
        active === leg.id ? pause.options : pause.options.slice(0, 1),
      ),
    ),
    // What is around a stop appears when that stop is open.
    ...view.stops
      .filter((stop) => stop.id === active)
      .flatMap((stop) => [...stop.sights, ...stop.stays]),
  ].filter((item) => !hidden.has(item.kind) || item.id === selected);

  const markers: MapMarker[] = [
    ...items.map(itemMarker),
    ...view.stops.map((stop) => ({
      id: stop.id,
      position: lonLat(stop.location),
      anchor: "bottom" as const,
      layer: layer(stop.id, 10),
      content: <StopMarker stop={stop} {...state(stop.id)} />,
    })),
  ];

  const summary = [
    view.km !== null && kmLabel(view.km),
    view.minutes !== null &&
      `${timeLabel(view.minutes, view.confirmed)} driving`,
    view.nights > 0 && nightsLabel(view.nights),
  ].filter(Boolean);

  function endDrag(event: PointerEvent) {
    const distance = event.clientY - drag.current.from;
    drag.current.moved = Math.abs(distance) > 24;
    if (!drag.current.moved) return;
    const step = ORDER.indexOf(sheet) + (distance < 0 ? 1 : -1);
    setSheet(ORDER[step] ?? sheet);
  }

  return (
    <div data-map-screen className="relative h-full overflow-hidden md:flex">
      <section
        aria-label="Your journey"
        className={`bg-page absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-2xl shadow-[0_-4px_20px_rgb(0_0_0/0.2)] md:static md:h-full md:w-[340px] md:shrink-0 md:rounded-none md:shadow-none lg:w-[420px] ${SHEETS[sheet].panel}`}
      >
        <button
          type="button"
          aria-label={
            sheet === "full" ? "Shrink the itinerary" : "Show more itinerary"
          }
          onPointerDown={(e) => {
            drag.current = { from: e.clientY, moved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={endDrag}
          onClick={() => {
            // A drag also ends in a click.
            if (!drag.current.moved) setSheet(SHEETS[sheet].next);
            drag.current.moved = false;
          }}
          className="flex h-8 shrink-0 cursor-pointer touch-none items-center justify-center md:hidden"
        >
          <span className="bg-field h-1 w-10 rounded-full" />
        </button>
        <div
          ref={panel}
          className={`relative min-h-0 flex-1 px-4 pb-6 md:overflow-y-auto md:pt-5 ${sheet === "peek" ? "overflow-hidden" : "overflow-y-auto"}`}
        >
          <h1 className="text-2xl font-semibold">{view.title}</h1>
          {summary.length > 0 && (
            <p className="text-muted mt-1 text-sm tabular-nums">
              {summary.join(" · ")}
            </p>
          )}
          <div
            // Reaching anything below the summary by keyboard opens the sheet.
            onFocus={() => sheet === "peek" && setSheet("half")}
          >
            {view.km === null && (
              <p className="mt-2 text-sm">
                There is no total, because part of the route is missing.
              </p>
            )}
            {view.legs.some((leg) => leg.retry) && (
              <button
                type="button"
                disabled={retrying}
                onClick={() => startRetry(() => router.refresh())}
                className="bg-accent text-page mt-3 min-h-11 rounded-md px-4 font-medium disabled:opacity-60"
              >
                {retrying ? "Finding the road…" : "Try the route again"}
              </button>
            )}
            {view.alerts.length > 0 && (
              <div className="mt-4 space-y-2">
                {view.alerts.map((alert) => (
                  <Alert key={alert.legId + alert.text}>{alert.text}</Alert>
                ))}
              </div>
            )}
            <div className="mt-4">
              <Itinerary
                view={view}
                selected={selected}
                hovered={hovered}
                onSelect={select}
                onHover={setHovered}
              />
            </div>
            <p className="text-muted mt-6 text-sm">
              Check roads and weather before you travel.
            </p>
            <Sources
              sources={[
                {
                  name: `Places and roads: ${journey.source.map_source}${journey.source.map_date ? `, map of ${formatDate(journey.source.map_date)}` : ""}`,
                  source_type: "open_data",
                  url: "https://www.openstreetmap.org/copyright",
                  license: null,
                  accessed_at: null,
                },
                {
                  name: "Some places: Wikidata",
                  source_type: "open_data",
                  url: "https://www.wikidata.org/",
                  license: "CC0",
                  accessed_at: null,
                },
                {
                  name: `Routes: ${journey.source.engine}`,
                  source_type: "open_data",
                  url: null,
                  license: null,
                  accessed_at: null,
                },
              ]}
            />
          </div>
        </div>
      </section>

      <section
        aria-label="Map"
        className={`bg-panel absolute inset-x-0 top-0 md:relative md:inset-auto md:h-full md:flex-1 ${SHEETS[sheet].map}`}
      >
        {mapFailed ? (
          <div role="alert" className="p-6">
            <p className="font-semibold">The map can&apos;t load right now.</p>
            <p className="text-muted mt-1">
              Your whole journey is still in the itinerary.
            </p>
          </div>
        ) : (
          <>
            <MapCanvas
              lines={lines}
              markers={markers}
              selectedLine={active?.startsWith("leg-") ? active : null}
              focus={focus}
              overview={overview}
              onSelectLine={select}
              onError={() => setMapFailed(true)}
            />
            <div className="absolute top-2.5 left-2.5 flex items-start gap-2 text-sm">
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  setOverview((n) => n + 1);
                }}
                className="bg-page min-h-11 cursor-pointer rounded-md px-3 font-medium shadow-md"
              >
                Whole journey
              </button>
              {kinds.length > 0 && (
                <details className="bg-page rounded-md shadow-md">
                  <summary className="flex min-h-11 cursor-pointer items-center px-3 font-medium">
                    Show
                  </summary>
                  <fieldset className="px-3 pb-2">
                    <legend className="sr-only">
                      Kinds of stops on the map
                    </legend>
                    {kinds.map((kind) => (
                      <label
                        key={kind}
                        className="flex min-h-9 items-center gap-2"
                      >
                        <input
                          type="checkbox"
                          checked={!hidden.has(kind)}
                          onChange={() => {
                            const changed = new Set(hidden);
                            if (!changed.delete(kind)) changed.add(kind);
                            setHidden(changed);
                          }}
                          className="accent-accent size-4"
                        />
                        {KIND_LABELS[kind]}
                      </label>
                    ))}
                  </fieldset>
                </details>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
