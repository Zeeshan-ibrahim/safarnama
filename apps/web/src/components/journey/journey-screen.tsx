"use client";

import {
  Bookmark,
  BookmarkCheck,
  CopyPlus,
  Layers,
  LoaderCircle,
  Pencil,
  Scan,
  Share2,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { Sources } from "@/components/data-status";
import { Message } from "@/components/notice";
import { formatDate } from "@/lib/format";
import {
  type Addition,
  type Journey,
  journeyHref,
  type JourneyRequest,
  type Stop,
  type StopInfo,
} from "@/lib/journey";
import { insertStop, isFull, setNights, timeChange } from "@/lib/journey-edit";
import {
  focusPoints,
  ideasFor,
  type Item,
  type ItemKind,
  KIND_LABELS,
  legItems,
  lonLat,
  ownerOf,
  stopLooks,
  stopName,
  summaryOf,
  toView,
  unanswered,
} from "@/lib/journey-view";
import { rememberJourney } from "@/lib/last-journey";
import type { OpenTrip } from "@/lib/trips";
import { AddPanel, type Place, type Preview, PreviewPanel } from "./add-panel";
import { EditPanel, nightsText } from "./edit-panel";
import { type Actions, Itinerary } from "./itinerary";
import type { MapMarker } from "./map-canvas";
import { ItemMarker, StopMarker } from "./markers";
import { ShareDialog } from "./share-dialog";
import { Toast, TOAST_ACTION } from "./toast";
import { useTrip } from "./use-trip";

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
  peek: { panel: "h-[132px]", map: "bottom-[116px]", next: "half" },
  half: { panel: "h-1/2", map: "bottom-[calc(50%-1rem)]", next: "full" },
  full: { panel: "h-[94%]", map: "bottom-[calc(50%-1rem)]", next: "peek" },
} as const;
type Sheet = keyof typeof SHEETS;
const ORDER: Sheet[] = ["peek", "half", "full"];

interface ScreenProps {
  /** What the address asks for. The address is the only place a journey is kept. */
  request: JourneyRequest;
  /** Opened from a shared link: for reading, until someone makes a copy. */
  shared?: boolean;
  /** The number of a stop to open first, for links from other pages. */
  show?: number | null;
  /** Someone's own journey, and not the example or a shared one. It is kept for them. */
  own?: boolean;
  /** Where it is kept in their account, when it already is. */
  trip?: OpenTrip | null;
  /** Another page has just changed it, so the trip has to follow. */
  changed?: boolean;
}

/** Keeps the last journey that worked on screen when a change can't be worked out. */
export function JourneyScreen({
  journey,
  problem,
  ...props
}: ScreenProps & { journey: Journey | null; problem?: ReactNode }) {
  const { request, own, trip } = props;
  const tripId = trip?.id ?? null;
  useEffect(() => {
    // Other pages can then add to it.
    if (own) rememberJourney(request, tripId);
  }, [own, request, tripId]);
  const [last, setLast] = useState(journey);
  if (
    journey &&
    journey !== last &&
    (!last || unanswered(last) || !unanswered(journey))
  ) {
    setLast(journey);
  }
  if (!last) return problem;
  return <Screen {...props} journey={last} failed={journey !== last} />;
}

interface Change {
  id: number;
  text: string;
  href: string;
  before: Stop[];
  /** Driving time before a change of route. Null when there is nothing to compare. */
  minutes: number | null;
}

type Mode = "journey" | "edit" | "add" | "preview";

function Screen({
  request,
  shared = false,
  show = null,
  own = false,
  trip: initialTrip = null,
  changed = false,
  journey,
  failed,
}: ScreenProps & { journey: Journey; failed: boolean }) {
  const view = useMemo(() => toView(journey), [journey]);
  // One selection for the map and the itinerary. Neither keeps its own.
  const [selected, setSelected] = useState<string | null>(
    show !== null && journey.stops[show] ? `stop-${show}` : null,
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [hidden, setHidden] = useState<ReadonlySet<ItemKind>>(new Set());
  const [overview, setOverview] = useState(0);
  const [sheet, setSheet] = useState<Sheet>("half");
  const [mapFailed, setMapFailed] = useState(false);
  const [retrying, startRetry] = useTransition();
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef({ from: 0, moved: false });

  // Edits show at once, and the address and the route follow.
  const [stops, showStops] = useOptimistic(request.stops);
  const [changing, startChange] = useTransition();
  const [change, setChange] = useState<Change | null>(null);
  const [mode, setMode] = useState<Mode>("journey");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [added, setAdded] = useState<Record<string, StopInfo>>({});
  const [sharing, setSharing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const kept = useTrip({
    own,
    initial: initialTrip && {
      id: initialTrip.id,
      saved: initialTrip.saved,
      name: initialTrip.name,
    },
    edited: changed,
    request,
    journey,
    ready: !changing && !failed,
  });
  const title = kept.trip?.name ?? view.title;
  const href = journeyHref(request);

  // Ids count from the start, so they mean something else once the stops change.
  const route = journey.stops.map((s) => s.ref).join(" ");
  const [shownRoute, setShownRoute] = useState(route);
  if (route !== shownRoute) {
    setShownRoute(route);
    setSelected(null);
    setSeen(new Set());
    setOverview((n) => n + 1);
  }

  function go(next: Stop[]) {
    kept.markEdited();
    setJustSaved(false);
    startChange(() => {
      showStops(next);
      router.replace(kept.hrefFor({ ...request, stops: next }), {
        scroll: false,
      });
    });
  }

  function edit(next: Stop[], text: string, routeChanged = true) {
    setChange((last) => ({
      id: (last?.id ?? 0) + 1,
      text,
      href: journeyHref({ ...request, stops: next }),
      before: stops,
      minutes: routeChanged && !changing && !failed ? view.minutes : null,
    }));
    go(next);
  }

  function undo() {
    if (!change) return;
    setChange(null);
    go(change.before);
  }

  function open(next: Mode) {
    setMode(next);
    setHovered(null);
    setSelected(null);
    if (next !== "preview") setPreview(null);
    setSheet(next === "edit" || next === "add" ? "full" : "half");
  }

  async function openPreview(place: Place) {
    const waiting: Preview = { place, result: null };
    open("preview");
    setPreview(waiting);
    let result: Preview["result"] = "failed";
    try {
      const response = await fetch("/api/journeys/add", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          journey: { ...request, stops },
          ref: place.ref,
        }),
      });
      if (response.ok) {
        const addition = (await response.json()) as Addition;
        if (!unanswered(addition.journey)) result = addition;
      }
    } catch {
      // Offline, or an answer we can't read. The panel offers another try.
    }
    // Someone may have gone back or chosen another place in the meantime.
    setPreview((now) => (now === waiting ? { place, result } : now));
  }

  function addPreviewed(nights: number) {
    const result = preview?.result;
    if (!result || result === "failed") return;
    const info = result.journey.stops[result.index]!;
    setAdded((all) => ({ ...all, [info.ref]: info }));
    edit(
      insertStop(stops, result.index, { ref: info.ref, nights }),
      `Added ${stopName(info)}.`,
    );
    open("journey");
  }

  useEffect(() => {
    if (mode === "journey" && !change) return;
    panel.current?.querySelector("h1")?.focus({ preventScroll: true });
    if (panel.current) panel.current.scrollTop = 0;
    // Only when the panel is replaced, not when a change comes in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  function select(id: string | null) {
    setSelected(id);
    // Show the itinerary and the map together, whichever one was used.
    if (id) {
      setMode("journey");
      setSheet("half");
      setSeen((before) => new Set(before).add(id));
    }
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

  const addition =
    preview?.result && preview.result !== "failed" ? preview.result : null;
  // While a new stop is considered, the map shows the journey as it would be.
  const mapView = useMemo(
    () => (addition ? toView(addition.journey) : view),
    [addition, view],
  );
  const lines = useMemo(
    () => mapView.legs.map((leg) => ({ id: leg.id, points: leg.line })),
    [mapView],
  );
  const focus = useMemo(() => {
    if (addition) {
      const around = mapView.stops.slice(
        addition.index - 1,
        addition.index + 2,
      );
      return {
        id: `preview ${addition.index}`,
        points: around.map((stop) => lonLat(stop.location)),
      };
    }
    return selected
      ? { id: selected, points: focusPoints(view, selected) }
      : null;
  }, [addition, mapView, view, selected]);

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
    seen: seen.has(id),
    onSelect: () => select(selected === id ? null : id),
    onHover: (over: boolean) => setHovered(over ? id : null),
  });
  const layer = (id: string, base: number) =>
    selected === id ? 30 : hovered === id ? 20 : base;
  const itemMarker = (item: Item): MapMarker => ({
    id: item.id,
    position: lonLat(item.location),
    main: false,
    layer: layer(item.id, item.alert ? 5 : 1),
    content: <ItemMarker item={item} {...state(item.id)} />,
  });

  const ideas = ideasFor(view, stops);
  const suggestions = [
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
    ...(mode === "add"
      ? ideas.map(({ item }) => ({
          ...itemMarker(item),
          content: (
            <ItemMarker
              item={item}
              {...state(item.id)}
              onSelect={() => openPreview(item)}
            />
          ),
        }))
      : mode === "preview"
        ? []
        : suggestions.map(itemMarker)),
    ...mapView.stops.map((stop, i) => ({
      id: stop.id,
      position: lonLat(stop.location),
      main: true,
      layer: layer(stop.id, 10),
      content: (
        <StopMarker
          stop={stop}
          {...state(stop.id)}
          {...(addition && {
            selected: i === addition.index,
            seen: false,
            onSelect: () => undefined,
          })}
        />
      ),
    })),
  ];

  const summary = summaryOf(view);
  const status = changing ? (
    <p role="status" className="mt-1 flex items-center gap-2">
      <LoaderCircle
        aria-hidden="true"
        className="text-pine size-5 motion-safe:animate-spin"
      />
      Working out the new route
    </p>
  ) : (
    summary.length > 0 && (
      <p className="mt-1 tabular-nums">
        {summary.join(" · ")}
        {failed && ", from before your change"}
      </p>
    )
  );
  const failure = failed && !changing && (
    <div className="mt-3">
      <Message tone="info">
        <p>We couldn&apos;t work out the new route. Your change is kept.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => startChange(() => router.refresh())}
            className="btn btn-main"
          >
            Try again
          </button>
          {change && (
            <button type="button" onClick={undo} className="btn btn-second">
              Undo the last change
            </button>
          )}
        </div>
      </Message>
    </div>
  );

  // A stop that was just added isn't in the last journey that worked.
  const known: Record<string, StopInfo> = {
    ...added,
    ...Object.fromEntries(journey.stops.map((s) => [s.ref, s])),
  };
  const infos = stops.map(({ ref, nights }) => ({
    ...(known[ref] ?? {
      name: "Your stop",
      kind: "town" as const,
      subtype: null,
    }),
    nights,
  }));
  const looks = stopLooks(infos);

  const used = (ref: string) => stops.some((stop) => stop.ref === ref);
  const indexOf = (id: string) => Number(id.replace("stop-", ""));
  const actions: Actions | undefined = shared
    ? undefined
    : {
        nightsAt: (stop) => {
          const now = stops[indexOf(stop.id)];
          return now?.ref === stop.ref ? now.nights : null;
        },
        onNights: (stop, nights) =>
          edit(
            setNights(stops, indexOf(stop.id), nights),
            nightsText(stop.name, nights),
            false,
          ),
        canAdd: (item) =>
          item.kind !== "stay" &&
          item.kind !== "pass" &&
          !used(item.ref) &&
          !isFull(stops),
        onAdd: openPreview,
        onUndo: change ? undo : null,
        onEdit: () => open("edit"),
      };

  const toast =
    change && !changing && !failed && change.href === href
      ? [change.text, timeChange(change.minutes, view.minutes)]
          .filter(Boolean)
          .join(" ")
      : null;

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
          {mode === "edit" && (
            <EditPanel
              stops={stops}
              rows={infos.map((info, i) => ({
                look: looks[i]!,
                name: stopName(info),
              }))}
              summary={
                <>
                  {status}
                  {failure}
                </>
              }
              onChange={(next, text, routeChanged) => {
                edit(next, text, routeChanged);
                // The button that was pressed goes away with its stop.
                if (next.length < stops.length) {
                  panel.current?.querySelector("h1")?.focus();
                }
              }}
              onAdd={() => open("add")}
              onDone={() => open("journey")}
            />
          )}
          {mode === "add" && (
            <AddPanel
              ideas={ideas}
              used={used}
              picking={sheet === "peek"}
              hovered={hovered}
              onHover={setHovered}
              onPick={() => setSheet("peek")}
              onPlace={openPreview}
              onBack={() => open("edit")}
            />
          )}
          {mode === "preview" && preview && (
            <PreviewPanel
              preview={preview}
              before={view}
              onRetry={() => openPreview(preview.place)}
              onAdd={addPreviewed}
              onBack={() => open("add")}
            />
          )}
          <div
            hidden={mode !== "journey"}
            // Reaching anything below the summary by keyboard opens the sheet.
            onFocus={() => sheet === "peek" && setSheet("half")}
          >
            {/* Only the panel in use has the page's heading. */}
            {mode === "journey" && (
              <h1 tabIndex={-1} className="text-heading outline-none">
                {title}
              </h1>
            )}
            {status}
            {shared ? (
              <div className="mt-1 text-sm">
                <p className="text-muted">Times updated just now</p>
                <button
                  type="button"
                  disabled={changing}
                  onClick={() => startChange(() => router.push(href))}
                  className="btn btn-main my-3 min-h-12 w-full text-base"
                >
                  <CopyPlus aria-hidden="true" className="size-5" />
                  Make my own copy
                </button>
                <p className="text-muted">
                  You are reading a shared journey. Your copy is yours to
                  change.
                </p>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSharing(true)}
                  className="btn btn-main"
                >
                  <Share2 aria-hidden="true" className="size-5" />
                  Share
                </button>
                <button
                  type="button"
                  onClick={() => open("edit")}
                  className="btn btn-second"
                >
                  <Pencil aria-hidden="true" className="size-5" />
                  Edit
                </button>
                {kept.trip?.saved ? (
                  <Link href="/trips" className="btn btn-quiet">
                    <BookmarkCheck aria-hidden="true" className="size-5" />
                    Saved
                    <span className="sr-only">. Open My trips</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={kept.busy || changing || failed}
                    onClick={async () => setJustSaved(await kept.save())}
                    className="btn btn-second"
                  >
                    <Bookmark aria-hidden="true" className="size-5" />
                    Save
                  </button>
                )}
              </div>
            )}
            {kept.problem && !shared && (
              <div role="alert" className="mt-3">
                <Message tone="alert">
                  <p>{kept.problem}</p>
                  {kept.trip?.saved && (
                    <button
                      type="button"
                      disabled={kept.busy}
                      onClick={kept.save}
                      className="btn btn-second mt-2"
                    >
                      Save my change
                    </button>
                  )}
                </Message>
              </div>
            )}
            {failure}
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
                className="btn btn-main mt-3"
              >
                {retrying ? "Finding the road…" : "Try the route again"}
              </button>
            )}
            {view.alerts.length > 0 && (
              <div className="mt-4 space-y-2">
                {view.alerts.map((alert) => (
                  <Message key={alert.legId + alert.text} tone="alert">
                    {alert.text}
                  </Message>
                ))}
              </div>
            )}
            <div
              aria-busy={changing}
              className={`mt-4 ${changing ? "opacity-60" : ""}`}
            >
              <Itinerary
                actions={actions}
                view={view}
                selected={selected}
                hovered={hovered}
                seen={seen}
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
              dimmed={changing}
              onSelectLine={mode === "journey" ? select : undefined}
              onError={() => setMapFailed(true)}
            />
            <div className="absolute top-3 right-3 flex flex-col items-end gap-2 text-sm md:top-[7.25rem]">
              <button
                type="button"
                aria-label="Whole journey"
                title="Whole journey"
                onClick={() => {
                  if (mode === "preview") open("add");
                  setSelected(null);
                  setOverview((n) => n + 1);
                }}
                className="bg-page hover:bg-panel flex size-11 cursor-pointer items-center justify-center rounded-lg shadow-md"
              >
                <Scan aria-hidden="true" className="size-5" />
              </button>
              {kinds.length > 0 && (
                <details className="bg-page rounded-lg shadow-md">
                  <summary
                    aria-label="Choose what the map shows"
                    title="Choose what the map shows"
                    className="hover:bg-panel ml-auto flex size-11 cursor-pointer items-center justify-center rounded-lg"
                  >
                    <Layers aria-hidden="true" className="size-5" />
                  </summary>
                  <fieldset className="px-4 pb-2">
                    <legend className="sr-only">
                      Kinds of stops on the map
                    </legend>
                    {kinds.map((kind) => (
                      <label
                        key={kind}
                        className="flex min-h-11 items-center gap-3"
                      >
                        <input
                          type="checkbox"
                          checked={!hidden.has(kind)}
                          onChange={() => {
                            const changed = new Set(hidden);
                            if (!changed.delete(kind)) changed.add(kind);
                            setHidden(changed);
                          }}
                          className="accent-pine size-5"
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

      <div
        role="status"
        className="pointer-events-none absolute inset-x-3 bottom-4 z-30 flex justify-center md:left-[352px] lg:left-[432px]"
      >
        {justSaved ? (
          <Toast key="saved" text="This journey is saved.">
            <Link href="/trips" className={TOAST_ACTION}>
              My trips
            </Link>
          </Toast>
        ) : (
          toast && (
            <Toast key={change!.id} text={toast}>
              <button type="button" onClick={undo} className={TOAST_ACTION}>
                Undo
              </button>
            </Toast>
          )
        )}
      </div>
      {sharing && (
        <ShareDialog
          title={title}
          href={`${href}&shared=1`}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
