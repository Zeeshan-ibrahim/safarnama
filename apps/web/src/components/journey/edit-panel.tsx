import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Plus,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { type PointerEvent, type ReactNode, useState } from "react";
import type { Stop } from "@/lib/journey";
import { isFull, moveStop, removeStop, setNights } from "@/lib/journey-edit";
import { nightsLabel, type StopLook } from "@/lib/journey-view";
import { StopStone } from "./markers";
import { NightsStepper } from "./nights-stepper";

const REST = { selected: false, hovered: false, seen: false };

export interface EditRow {
  look: StopLook;
  name: string;
}

function IconButton({
  label,
  Icon,
  disabled,
  onClick,
}: {
  label: string;
  Icon: LucideIcon;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      className="hover:bg-panel flex size-11 cursor-pointer items-center justify-center rounded-lg aria-disabled:cursor-default aria-disabled:opacity-35"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}

interface Drag {
  index: number;
  from: number; // where the pointer went down
  by: number;
  height: number;
}

export function EditPanel({
  stops,
  rows,
  summary,
  onChange,
  onAdd,
  onDone,
}: {
  stops: Stop[];
  rows: EditRow[];
  summary: ReactNode;
  onChange: (stops: Stop[], text: string, routeChanged?: boolean) => void;
  onAdd: () => void;
  onDone: () => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const full = isFull(stops);
  // Rows stay where they are in the page while dragging, and only look moved.
  const target =
    drag &&
    Math.min(
      stops.length - 1,
      Math.max(1, drag.index + Math.round(drag.by / drag.height)),
    );

  function move(from: number, to: number) {
    const moved = moveStop(stops, from, to);
    if (moved) onChange(moved, `Moved ${rows[from]!.name}.`);
  }

  function shift(index: number): number {
    if (!drag || target === null) return 0;
    if (index === drag.index) return drag.by;
    if (index > drag.index && index <= target) return -drag.height;
    if (index < drag.index && index >= target) return drag.height;
    return 0;
  }

  const handle = (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      const height = event.currentTarget.closest("li")!.offsetHeight;
      setDrag({ index, from: event.clientY, by: 0, height });
    },
    onPointerMove: (event: PointerEvent) =>
      setDrag((now) => now && { ...now, by: event.clientY - now.from }),
    onPointerUp: () => {
      if (drag && target !== null) move(drag.index, target);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
  });

  // A round trip visits a place twice, so its ref alone isn't a unique key.
  const keys = stops.map(
    ({ ref }, i) =>
      `${ref} ${stops.slice(0, i).filter((s) => s.ref === ref).length}`,
  );

  return (
    <>
      <h1 tabIndex={-1} className="text-heading outline-none">
        Edit your journey
      </h1>
      {summary}
      <button
        type="button"
        aria-disabled={full}
        onClick={() => !full && onAdd()}
        className="btn btn-second mt-3 w-full aria-disabled:opacity-50"
      >
        <Plus aria-hidden="true" className="size-5" />
        Add stop
      </button>
      {full && (
        <p className="text-muted mt-2 text-sm">
          This journey is full. Remove a stop to add another.
        </p>
      )}
      <ol aria-label="Stops" className="mt-3">
        {rows.map(({ look, name }, i) => {
          const dragged = drag?.index === i;
          if (i === 0) {
            return (
              <li
                key={keys[i]}
                className="border-line flex items-center gap-3 border-b py-3"
              >
                <StopStone stop={look} {...REST} />
                <span className="font-heading flex-1 text-lg font-bold">
                  {name}
                </span>
                <span className="text-muted text-sm">Start</span>
              </li>
            );
          }
          return (
            <li
              key={keys[i]}
              style={{ transform: `translateY(${shift(i)}px)` }}
              className={`border-line bg-page relative border-b py-2 ${
                dragged
                  ? "z-10 rounded-lg shadow-lg"
                  : drag
                    ? "transition-transform motion-reduce:transition-none"
                    : ""
              }`}
            >
              <div className="flex items-center gap-2">
                {/* The arrows do the same for the keyboard and for screen readers. */}
                <span
                  aria-hidden="true"
                  {...handle(i)}
                  className={`text-muted flex h-11 w-7 shrink-0 touch-none items-center justify-center ${dragged ? "cursor-grabbing" : "cursor-grab"}`}
                >
                  <GripVertical className="size-5" />
                </span>
                <StopStone stop={look} {...REST} selected={dragged} />
                <span className="font-heading min-w-0 flex-1 truncate text-lg font-bold">
                  {name}
                </span>
                <span className="flex">
                  <IconButton
                    label={`Move ${name} up`}
                    Icon={ArrowUp}
                    disabled={!moveStop(stops, i, i - 1)}
                    onClick={() => move(i, i - 1)}
                  />
                  <IconButton
                    label={`Move ${name} down`}
                    Icon={ArrowDown}
                    disabled={!moveStop(stops, i, i + 1)}
                    onClick={() => move(i, i + 1)}
                  />
                  <IconButton
                    label={`Remove ${name}`}
                    Icon={Trash2}
                    disabled={!removeStop(stops, i)}
                    onClick={() => {
                      onChange(removeStop(stops, i)!, `Removed ${name}.`);
                    }}
                  />
                </span>
              </div>
              <div className="flex items-center justify-between pl-9">
                <span className="text-muted">
                  {look.role === "stop" && look.nights === 0
                    ? "Pass-through stop"
                    : "Nights"}
                </span>
                <NightsStepper
                  place={name}
                  nights={look.nights}
                  onChange={(nights) =>
                    onChange(
                      setNights(stops, i, nights),
                      nightsText(name, nights),
                      false,
                    )
                  }
                />
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={onDone}
        className="btn btn-main mt-4 min-h-12 w-full"
      >
        Done
      </button>
    </>
  );
}

export const nightsText = (name: string, nights: number) =>
  nights === 0 ? `No nights in ${name}.` : `${nightsLabel(nights)} in ${name}.`;
