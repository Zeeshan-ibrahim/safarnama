"use client";

import {
  Bookmark,
  Copy,
  type LucideIcon,
  Pencil,
  Share2,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState, useTransition } from "react";
import {
  deleteTrip,
  duplicateTrip,
  renameTrip,
  saveTrip,
} from "@/app/trips/actions";
import { journeyHref } from "@/lib/journey";
import { nightsLabel } from "@/lib/journey-view";
import { MAX_TRIP_NAME, type Trip, tripHref, tripName } from "@/lib/trips";
import { Dialog } from "../dialog";
import { ShareDialog } from "../journey/share-dialog";
import { Message } from "../notice";
import { RouteShape } from "./route-shape";

export type ListedTrip = Trip & { day: string };

/** Runs one action at a time and keeps what went wrong. */
function useAction() {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<string | null>, done?: () => void) =>
    start(async () => {
      let problem: string | null;
      try {
        problem = await action();
      } catch {
        problem = "We couldn't reach Safarnama. Try again in a moment.";
      }
      setError(problem);
      if (!problem) done?.();
    });
  return { busy, error, run };
}

function Problem({ error }: { error: string | null }) {
  return (
    <div role="alert" className={error ? "mt-3" : ""}>
      {error && <Message tone="alert">{error}</Message>}
    </div>
  );
}

function IconButton({
  Icon,
  label,
  disabled,
  onClick,
}: {
  Icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="btn btn-second size-11 p-0"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}

function RenameDialog({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const [name, setName] = useState(tripName(trip));
  const { busy, error, run } = useAction();
  function submit(event: FormEvent) {
    event.preventDefault();
    // The route's own title isn't a chosen name, so it can still follow later changes.
    const chosen = name.trim() === trip.title ? "" : name;
    run(() => renameTrip(trip.id, chosen), onClose);
  }
  return (
    <Dialog title="Rename this trip" onClose={onClose}>
      <form onSubmit={submit} className="mt-3">
        <label htmlFor="trip-name" className="label">
          Name
        </label>
        <input
          id="trip-name"
          value={name}
          maxLength={MAX_TRIP_NAME}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          aria-describedby="trip-name-help"
          className="field mt-1.5"
        />
        <p id="trip-name-help" className="text-muted mt-1.5 text-sm">
          {`Leave it empty to use "${trip.title}".`}
        </p>
        <Problem error={error} />
        <button
          type="submit"
          disabled={busy}
          className="btn btn-main mt-4 min-h-12 w-full"
        >
          Save name
        </button>
      </form>
    </Dialog>
  );
}

function DeleteDialog({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Delete "${tripName(trip)}"?`} onClose={onClose}>
      <p className="mt-3">
        This removes it from your account, and it can&apos;t be undone. Links
        you have already shared keep working.
      </p>
      <Problem error={error} />
      <button
        type="button"
        disabled={busy}
        onClick={() => run(() => deleteTrip(trip.id), onClose)}
        className="btn bg-alert text-page mt-4 min-h-12 w-full hover:opacity-90"
      >
        Delete this trip
      </button>
      <button
        type="button"
        onClick={onClose}
        className="btn btn-second mt-3 min-h-12 w-full"
      >
        Keep it
      </button>
    </Dialog>
  );
}

function TripRow({ trip }: { trip: ListedTrip }) {
  const [open, setOpen] = useState<"rename" | "share" | "delete" | null>(null);
  const { busy, error, run } = useAction();
  const close = () => setOpen(null);
  const name = tripName(trip);
  const { stops } = trip.journey;
  const nights = stops.reduce((total, stop) => total + stop.nights, 0);
  const about = [
    nights > 0 && nightsLabel(nights),
    `${trip.saved ? "Edited" : "Planned"} ${trip.day}`,
  ];
  return (
    <li className="border-line border-b py-5 last:border-b-0">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
        <RouteShape
          trip={trip}
          className="aspect-[8/5] w-full rounded-2xl sm:w-56"
        />
        <div className="min-w-0 flex-1 sm:min-w-48">
          <h3 className="text-subheading break-words">{name}</h3>
          <p className="mt-1 text-sm break-words">
            {trip.preview.stops
              .slice(1)
              .map((stop) => stop.name)
              .join(", ")}
          </p>
          <p className="text-muted mt-1 text-sm">
            {about.filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={tripHref(trip.journey, trip.id)}
            aria-label={`Open ${name}`}
            className="btn btn-main"
          >
            Open
          </Link>
          {trip.saved ? (
            <>
              <IconButton
                Icon={Pencil}
                label={`Rename ${name}`}
                onClick={() => setOpen("rename")}
              />
              <IconButton
                Icon={Copy}
                label={`Make a copy of ${name}`}
                disabled={busy}
                onClick={() => run(() => duplicateTrip(trip.id))}
              />
              <IconButton
                Icon={Share2}
                label={`Share ${name}`}
                onClick={() => setOpen("share")}
              />
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              aria-label={`Save ${name}`}
              onClick={() => run(() => saveTrip(trip.id))}
              className="btn btn-second"
            >
              <Bookmark aria-hidden="true" className="size-5" />
              Save
            </button>
          )}
          <IconButton
            Icon={Trash2}
            label={`Delete ${name}`}
            onClick={() => setOpen("delete")}
          />
        </div>
      </div>
      <Problem error={error} />
      {open === "rename" && <RenameDialog trip={trip} onClose={close} />}
      {open === "delete" && <DeleteDialog trip={trip} onClose={close} />}
      {open === "share" && (
        <ShareDialog
          title={name}
          href={`${journeyHref(trip.journey)}&shared=1`}
          onClose={close}
        />
      )}
    </li>
  );
}

export function TripList({
  label,
  trips,
}: {
  label: string;
  trips: ListedTrip[];
}) {
  return (
    <ul aria-label={label} className="mt-3">
      {trips.map((trip) => (
        <TripRow key={trip.id} trip={trip} />
      ))}
    </ul>
  );
}
