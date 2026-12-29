import { type ReactNode, useState } from "react";
import {
  type Item,
  type JourneyView,
  KIND_LABELS,
  kmLabel,
  legItems,
  type LegView,
  nightsLabel,
  ownerOf,
  type StopView,
  timeLabel,
} from "@/lib/journey-view";
import { KindIcon, Stone } from "./markers";

export interface Selection {
  selected: string | null;
  hovered: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="bg-alert-tint text-ink flex gap-2 rounded-md p-3 text-sm">
      <span className="text-alert mt-0.5 shrink-0">
        <KindIcon kind="pass" />
      </span>
      <div>{children}</div>
    </div>
  );
}

const hoverProps = (id: string, onHover: Selection["onHover"]) => ({
  onMouseEnter: () => onHover(id),
  onMouseLeave: () => onHover(null),
  onFocus: () => onHover(id),
  onBlur: () => onHover(null),
});

/** The apricot bar and tint match the marker on the map. */
const rowClass = (selected: boolean, hovered: boolean) =>
  `w-full cursor-pointer rounded-md text-left ${
    selected
      ? "bg-selected text-on-selected"
      : hovered
        ? "bg-panel"
        : "hover:bg-panel"
  }`;

function ItemRow({
  item,
  selected,
  hovered,
  onSelect,
  onHover,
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
    <li data-row={item.id}>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={() => onSelect(isSelected ? null : item.id)}
        {...hoverProps(item.id, onHover)}
        className={`${rowClass(isSelected, hovered === item.id)} flex min-h-11 items-center gap-3 px-2 py-1.5`}
      >
        <KindIcon kind={item.kind} className="size-5 shrink-0" />
        <span>
          <span className="block text-sm font-medium">{item.name}</span>
          {facts && (
            <span
              className={`block text-xs first-letter:uppercase ${isSelected ? "" : "text-muted"}`}
            >
              {facts}
            </span>
          )}
        </span>
      </button>
      {isSelected && (
        <div className="space-y-2 px-2 py-2 text-sm">
          {item.localName && item.localName !== item.name && (
            <p lang="ur" dir="auto">
              {item.localName}
            </p>
          )}
          {item.alert && <Alert>{item.alert}</Alert>}
          <a
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`}
            rel="noopener noreferrer"
            className="link inline-block py-1"
          >
            See {item.name} on OpenStreetMap
          </a>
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
      <h3 className="px-2 text-sm font-semibold">{title}</h3>
      <ul>
        {(open ? items : items.slice(0, SHOWN)).map((item) => (
          <ItemRow key={item.id} item={item} {...selection} />
        ))}
      </ul>
      {!open && items.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="link min-h-11 px-2 text-sm"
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
  ...selection
}: Selection & { stop: StopView; next: LegView | undefined }) {
  const { selected, hovered, onSelect, onHover } = selection;
  const isSelected = selected === stop.id;
  const open = selected !== null && ownerOf(selected) === stop.id;
  const hasDetails = stop.sights.length + stop.stays.length > 0;
  return (
    <li data-row={stop.id} className="relative">
      <button
        type="button"
        aria-pressed={isSelected}
        aria-expanded={hasDetails ? open : undefined}
        onClick={() => onSelect(isSelected ? null : stop.id)}
        {...hoverProps(stop.id, onHover)}
        className={`${rowClass(isSelected, hovered === stop.id)} flex items-center gap-3 p-1.5`}
      >
        <Stone number={stop.number} selected={isSelected} />
        <span>
          <span className="block font-semibold">{stop.name}</span>
          {stop.nights > 0 && (
            <span className={`text-sm ${isSelected ? "" : "text-muted"}`}>
              {nightsLabel(stop.nights)}
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="ml-10 pb-3">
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
              className="link min-h-11 px-2 text-sm"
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
  const { selected, hovered, onSelect, onHover } = selection;
  const isSelected = selected === leg.id;
  const open = selected !== null && ownerOf(selected) === leg.id;
  const count = legItems(leg).length;
  return (
    <li data-row={leg.id} className="border-accent ml-5 border-l-4 pl-5">
      <button
        type="button"
        aria-pressed={isSelected}
        aria-expanded={count > 0 ? open : undefined}
        aria-label={`Drive from ${leg.from} to ${leg.to}`}
        aria-describedby={`${leg.id}-facts`}
        onClick={() => onSelect(open ? null : leg.id)}
        {...hoverProps(leg.id, onHover)}
        className={`min-h-11 w-full cursor-pointer rounded-md px-2 py-2 text-left text-sm ${
          isSelected || hovered === leg.id ? "bg-panel" : "hover:bg-panel"
        }`}
      >
        <span id={`${leg.id}-facts`} className="block">
          {leg.problem ? (
            <span className="text-alert">{leg.problem}</span>
          ) : (
            <span className="tabular-nums">
              {[
                leg.km !== null && kmLabel(leg.km),
                leg.minutes !== null && timeLabel(leg.minutes, leg.confirmed),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
          {count > 0 && (
            <span className="text-accent block font-medium">
              {open ? "Hide" : "Show"} {count} suggested{" "}
              {count === 1 ? "stop" : "stops"}
            </span>
          )}
        </span>
      </button>
      {leg.warnings.length > 0 && (
        <div className="space-y-2 py-1">
          {leg.warnings.map((text) => (
            <Alert key={text}>{text}</Alert>
          ))}
        </div>
      )}
      {open && (
        <ol className="pb-2">
          {leg.pauses.map((pause) => (
            <li key={pause.options[0]!.id} className="mt-2">
              {pause.title && (
                <h3 className="text-muted px-2 text-xs font-semibold">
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
    <ol aria-label="Itinerary" className="space-y-1">
      {view.stops.flatMap((stop, i) => {
        const leg = view.legs[i];
        return [
          <StopSection key={stop.id} stop={stop} next={leg} {...selection} />,
          leg && <LegSection key={leg.id} leg={leg} {...selection} />,
        ];
      })}
    </ol>
  );
}
