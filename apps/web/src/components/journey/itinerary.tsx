import { Car, ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { Message } from "@/components/notice";
import {
  type Item,
  type JourneyView,
  KIND_LABELS,
  kmLabel,
  legItems,
  type LegView,
  ownerOf,
  type StopView,
  timeLabel,
} from "@/lib/journey-view";
import { ItemStone, roleLabel, StopStone } from "./markers";
import { NightsStepper } from "./nights-stepper";

/** What the traveller can change from here. Missing while reading a shared journey. */
export interface Actions {
  /** Null for a stop that is being changed right now. */
  nightsAt: (stop: StopView) => number | null;
  onNights: (stop: StopView, nights: number) => void;
  canAdd: (item: Item) => boolean;
  onAdd: (item: Item) => void;
  onUndo: (() => void) | null;
  onEdit: () => void;
}

export interface Selection {
  selected: string | null;
  hovered: string | null;
  seen: ReadonlySet<string>;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  actions?: Actions;
}

const hoverProps = (id: string, onHover: Selection["onHover"]) => ({
  onMouseEnter: () => onHover(id),
  onMouseLeave: () => onHover(null),
  onFocus: () => onHover(id),
  onBlur: () => onHover(null),
});

/** The apricot outline matches the marker on the map. */
const rowClass = (selected: boolean, hovered: boolean) =>
  `relative flex w-full cursor-pointer flex-wrap items-center justify-between gap-x-3 rounded-lg border-2 px-3 py-2 text-left ${
    selected
      ? "border-selected bg-panel"
      : `border-transparent ${hovered ? "bg-panel" : "hover:bg-panel"}`
  }`;

// Every row leaves this much room on the left for the road and its stones.
const RAIL = "relative pl-12";
const STONE = "absolute -left-[50px] flex w-10 justify-center";

/** The road down the side of the itinerary. Dotted where we don't know a road. */
function Road({ className = "", known = true }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute left-[18px] ${known ? "bg-pine w-1" : "border-field w-0 border-l-4 border-dotted"} ${className}`}
    />
  );
}

function ItemRow({
  item,
  selected,
  hovered,
  seen,
  onSelect,
  onHover,
  actions,
}: Selection & { item: Item }) {
  const isSelected = selected === item.id;
  const { lat, lon } = item.location;
  const facts = [
    item.type ?? KIND_LABELS[item.kind],
    item.detourMinutes === null
      ? null
      : item.detourMinutes > 0
        ? `adds about ${item.detourMinutes} min`
        : "on your way",
  ]
    .filter((fact) => fact && fact !== item.name)
    .join(" · ");
  return (
    <li data-row={item.id} className={RAIL}>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={() => onSelect(isSelected ? null : item.id)}
        {...hoverProps(item.id, onHover)}
        className={`${rowClass(isSelected, hovered === item.id)} min-h-11`}
      >
        <span className={`${STONE} top-0.5`}>
          <ItemStone
            item={item}
            selected={isSelected}
            hovered={hovered === item.id}
            seen={seen.has(item.id)}
          />
        </span>
        <span className="font-medium">{item.name}</span>
        {facts && (
          <span className="text-muted text-sm first-letter:uppercase">
            {facts}
          </span>
        )}
      </button>
      {isSelected && (
        <div className="space-y-2 px-3 py-2 text-sm">
          {item.localName && item.localName !== item.name && (
            <p lang="ur" dir="auto">
              {item.localName}
            </p>
          )}
          {item.alert && <Message tone="alert">{item.alert}</Message>}
          <a
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`}
            rel="noopener noreferrer"
            className="link inline-block py-1"
          >
            See {item.name} on OpenStreetMap
          </a>
          {actions?.canAdd(item) && (
            <button
              type="button"
              onClick={() => actions.onAdd(item)}
              className="btn btn-main w-full"
            >
              <Plus aria-hidden="true" className="size-5" />
              Add to my journey
            </button>
          )}
        </div>
      )}
    </li>
  );
}

const SHOWN = 4;

function ItemGroup({
  title,
  items,
  ...selection
}: Selection & { title: string; items: Item[] }) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  // Something picked on the map must be in the list, however far down it is.
  const open =
    all || items.findIndex((i) => i.id === selection.selected) >= SHOWN;
  return (
    <section className="mt-3">
      <h3 className="mb-1 text-base font-bold">{title}</h3>
      <ul>
        {(open ? items : items.slice(0, SHOWN)).map((item) => (
          <ItemRow key={item.id} item={item} {...selection} />
        ))}
      </ul>
      {!open && items.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="btn btn-quiet ml-12 text-sm"
        >
          Show {items.length - SHOWN} more
        </button>
      )}
    </section>
  );
}

function StopSection({
  stop,
  next,
  previous,
  ...selection
}: Selection & {
  stop: StopView;
  next: LegView | undefined;
  previous: LegView | undefined;
}) {
  const { selected, hovered, seen, onSelect, onHover, actions } = selection;
  const nights =
    stop.role === "start" ? null : (actions?.nightsAt(stop) ?? null);
  const isSelected = selected === stop.id;
  const label = roleLabel(stop);
  const open = selected !== null && ownerOf(selected) === stop.id;
  const hasDetails =
    stop.sights.length + stop.stays.length > 0 || nights !== null;
  return (
    <li data-row={stop.id} className="relative">
      {previous && <Road known={!previous.problem} className="top-0 h-6" />}
      {next && <Road known={!next.problem} className="top-6 bottom-0" />}
      <div className={RAIL}>
        <button
          type="button"
          aria-pressed={isSelected}
          aria-expanded={hasDetails ? open : undefined}
          onClick={() => onSelect(isSelected ? null : stop.id)}
          {...hoverProps(stop.id, onHover)}
          className={`${rowClass(isSelected, hovered === stop.id)} min-h-12`}
        >
          <span className={`${STONE} top-0`}>
            <StopStone
              stop={stop}
              selected={isSelected}
              hovered={hovered === stop.id}
              seen={seen.has(stop.id)}
            />
          </span>
          <span className="font-heading text-lg font-bold">{stop.name}</span>
          {label && <span className="text-muted text-sm">{label}</span>}
        </button>
      </div>
      {open && (
        <div className="ml-12 pt-1 pb-3">
          {nights !== null && (
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <span>
                <span className="block font-semibold">Nights here</span>
                <span className="text-muted block text-sm">
                  0 nights makes it a pass-through stop
                </span>
              </span>
              <NightsStepper
                place={stop.name}
                nights={nights}
                onChange={(value) => actions?.onNights(stop, value)}
              />
            </div>
          )}
          <ItemGroup
            title="Things to see nearby"
            items={stop.sights}
            {...selection}
          />
          <ItemGroup
            title="Places to stay nearby"
            items={stop.stays}
            {...selection}
          />
          {next && (
            <button
              type="button"
              onClick={() => onSelect(next.id)}
              className="btn btn-quiet ml-12 text-sm"
            >
              Drive on to {next.to}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function LegSection({ leg, ...selection }: Selection & { leg: LegView }) {
  const { selected, hovered, onSelect, onHover, actions } = selection;
  const isSelected = selected === leg.id;
  const open = selected !== null && ownerOf(selected) === leg.id;
  const count = legItems(leg).length;
  return (
    <li data-row={leg.id} className={RAIL}>
      <Road known={!leg.problem} className="inset-y-0" />
      <button
        type="button"
        aria-pressed={isSelected}
        aria-expanded={count > 0 ? open : undefined}
        aria-label={`Drive from ${leg.from} to ${leg.to}`}
        aria-describedby={`${leg.id}-facts`}
        onClick={() => onSelect(open ? null : leg.id)}
        {...hoverProps(leg.id, onHover)}
        className={`min-h-11 w-full cursor-pointer rounded-lg px-3 py-3 text-left ${
          isSelected || hovered === leg.id ? "bg-panel" : "hover:bg-panel"
        }`}
      >
        <span id={`${leg.id}-facts`} className="block">
          {leg.problem ? (
            leg.problem
          ) : (
            <span className="flex items-center gap-2 tabular-nums">
              <Car aria-hidden="true" className="text-muted size-5 shrink-0" />
              {[
                leg.km !== null && kmLabel(leg.km),
                leg.minutes !== null && timeLabel(leg.minutes, leg.confirmed),
              ]
                .filter(Boolean)
                .join(", ")}
            </span>
          )}
          {count > 0 && (
            <span className="text-pine mt-2 flex items-center gap-1 font-semibold">
              {open ? "Hide" : "Show"} {count} suggested{" "}
              {count === 1 ? "stop" : "stops"}
              <ChevronDown
                aria-hidden="true"
                className={`size-5 ${open ? "rotate-180" : ""}`}
              />
            </span>
          )}
        </span>
      </button>
      {leg.problem && !leg.retry && actions && (
        <div className="flex flex-wrap gap-2 px-3 pb-3">
          {actions.onUndo && (
            <button
              type="button"
              onClick={actions.onUndo}
              className="btn btn-main"
            >
              Undo the last change
            </button>
          )}
          <button
            type="button"
            onClick={actions.onEdit}
            className="btn btn-second"
          >
            Choose another stop
          </button>
        </div>
      )}
      {leg.warnings.length > 0 && (
        <div className="space-y-2 py-1">
          {leg.warnings.map((text) => (
            <Message key={text} tone="alert">
              {text}
            </Message>
          ))}
        </div>
      )}
      {open && (
        <ol className="-ml-12 pb-2">
          {leg.pauses.map((pause) => (
            <li key={pause.options[0]!.id} className="mt-2">
              {pause.title && (
                <h3 className="text-muted ml-[62px] text-sm font-semibold">
                  {pause.title}
                  {pause.options.length > 1 && ": pick one"}
                </h3>
              )}
              <ul>
                {pause.options.map((item) => (
                  <ItemRow key={item.id} item={item} {...selection} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

export function Itinerary({
  view,
  ...selection
}: Selection & { view: JourneyView }) {
  return (
    <ol aria-label="Itinerary">
      {view.stops.flatMap((stop, i) => {
        const leg = view.legs[i];
        return [
          <StopSection
            key={stop.id}
            stop={stop}
            next={leg}
            previous={view.legs[i - 1]}
            {...selection}
          />,
          leg && <LegSection key={leg.id} leg={leg} {...selection} />,
        ];
      })}
    </ol>
  );
}
