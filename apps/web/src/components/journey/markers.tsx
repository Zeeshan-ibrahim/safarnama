import type { ReactNode } from "react";
import {
  type Item,
  type ItemKind,
  KIND_LABELS,
  type StopView,
} from "@/lib/journey-view";

// 24 × 24 outlines, so that kinds differ by shape and not only by colour.
const ICONS: Record<ItemKind, ReactNode> = {
  fuel: (
    <path d="M5 20V5h8v15M3 20h12M7 9h4M13 12h2v5a1.5 1.5 0 0 0 3 0V9l-3-3" />
  ),
  charging: <path d="M13 3 6 13h5l-1 8 8-11h-5z" />,
  food: <path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-3 8 0 10" />,
  rest_area: <path d="M6 19V5h6a4 4 0 0 1 0 8H6" />,
  viewpoint: (
    <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zm10-2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" />
  ),
  attraction: (
    <path d="m12 4 2.4 5 5.6.7-4.1 3.800 1.1 5.5-5-2.800L7 19l1.1-5.5L4 9.700 9.600 9z" />
  ),
  stay: <path d="M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6M7 13h.01" />,
  town: <path d="M4 20V10l5-4 5 4v10M14 20v-7h6v7M2 20h20M9 14v2" />,
  destination: <path d="M6 21V4h11l-2 4 2 4H6" />,
  pass: <path d="M12 4 2.5 20h19zM12 10v5M12 17.5v.01" />,
};

export function KindIcon({
  kind,
  className = "size-4",
}: {
  kind: ItemKind;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {ICONS[kind]}
    </svg>
  );
}

/** A roadside kilometre stone: rounded top, flat base. */
export function Stone({
  number,
  selected,
  hovered = false,
}: {
  number: number;
  selected: boolean;
  hovered?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`border-page flex h-9 w-8 items-center justify-center rounded-t-full rounded-b-sm border-2 text-sm font-bold ${selected ? "bg-selected text-on-selected" : "bg-accent text-page"} ${hovered ? "ring-accent ring-2" : ""}`}
    >
      {number}
    </span>
  );
}

export interface MarkerState {
  selected: boolean;
  hovered: boolean;
  onSelect: () => void;
  onHover: (over: boolean) => void;
}

const hoverHandlers = (onHover: (over: boolean) => void) => ({
  onMouseEnter: () => onHover(true),
  onMouseLeave: () => onHover(false),
  onFocus: () => onHover(true),
  onBlur: () => onHover(false),
});

export function StopMarker({
  stop,
  selected,
  hovered,
  onSelect,
  onHover,
}: MarkerState & { stop: StopView }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Stop ${stop.number}: ${stop.name}`}
      onClick={onSelect}
      {...hoverHandlers(onHover)}
      className={`flex min-w-11 cursor-pointer flex-col items-center drop-shadow-md transition-transform motion-reduce:transition-none ${selected || hovered ? "-translate-y-1" : ""}`}
    >
      <span className="bg-page text-ink mb-1 rounded px-1.5 py-0.5 text-xs font-semibold">
        {stop.name}
      </span>
      <Stone number={stop.number} selected={selected} hovered={hovered} />
    </button>
  );
}

export function ItemMarker({
  item,
  selected,
  hovered,
  onSelect,
  onHover,
}: MarkerState & { item: Item }) {
  const colour = selected
    ? "bg-selected text-on-selected border-on-selected scale-125"
    : item.alert
      ? "bg-alert text-page border-page"
      : `bg-page border-current ${item.kind === "viewpoint" ? "text-lake" : "text-accent"}`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${KIND_LABELS[item.kind]}: ${item.name}`}
      title={item.name}
      onClick={onSelect}
      {...hoverHandlers(onHover)}
      className="flex size-11 cursor-pointer items-center justify-center"
    >
      <span
        className={`flex size-7 items-center justify-center rounded-full border-2 shadow transition-transform motion-reduce:transition-none ${colour} ${hovered && !selected ? "ring-accent scale-110 ring-2" : ""}`}
      >
        <KindIcon kind={item.kind} />
      </span>
    </button>
  );
}
