"use client";

import { CircleDot } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { EMPTY, PlaceField, resolvePlace } from "@/components/plan/place-field";
import { planHref } from "@/lib/trip";

/** The road runs across the hills and ends at whatever this is inside of: the destination
 * field, or the button for a new account. */
export function HeroRoad() {
  const road = "fill-none [stroke-linecap:round]";
  const both = (d: string, className: string) => (
    <svg
      aria-hidden="true"
      width={1}
      height={1}
      className={`absolute top-full -z-10 mt-1 overflow-visible ${className}`}
    >
      <path d={d} strokeWidth={11} className={`${road} stroke-page`} />
      <path d={d} strokeWidth={6} className={`${road} stroke-pine`} />
    </svg>
  );
  return (
    <>
      {both(
        "M0 0C0 80 70 110 170 122S420 180 420 250 260 345 160 378-90 420-190 396-380 330-480 372-700 440-800 445",
        "left-1/2 hidden md:block",
      )}
      {both(
        "M0 0C6 60 28 120 22 205S-40 330-110 326-230 300-290 330-350 372-420 380",
        "right-10 md:hidden",
      )}
    </>
  );
}

export function StartForm() {
  const router = useRouter();
  const [moving, startMove] = useTransition();
  const [checking, setChecking] = useState(false);
  const [from, setFrom] = useState(EMPTY);
  const [to, setTo] = useState(EMPTY);
  const [errors, setErrors] = useState<{ from?: string; to?: string }>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    setChecking(true);
    const [start, end] = await Promise.all([
      resolvePlace(from),
      resolvePlace(to),
    ]);
    setChecking(false);
    const same = start.ref && start.ref === end.ref;
    const found = {
      from: start.error,
      to: same
        ? "You start and end in the same place. Choose somewhere else to go."
        : end.error,
    };
    setErrors(found);
    // The questions ask for anything left empty here.
    if (!found.from && !found.to) {
      startMove(() => router.push(planHref({ from: start.ref, to: end.ref })));
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-8 grid gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,20rem)_auto] md:justify-start"
    >
      <PlaceField
        label="From"
        placeholder="City or town"
        Icon={CircleDot}
        value={from}
        error={errors.from}
        onChange={(value) => {
          setFrom(value);
          setErrors({ ...errors, from: undefined });
        }}
      />
      <div className="relative">
        <PlaceField
          label="To"
          placeholder="Hunza, Naran, Skardu"
          value={to}
          error={errors.to}
          onChange={(value) => {
            setTo(value);
            setErrors({ ...errors, to: undefined });
          }}
        />
        <HeroRoad />
      </div>
      <button
        type="submit"
        disabled={moving || checking}
        // Opaque while busy, because the road runs behind it.
        className="btn btn-main min-h-12 disabled:opacity-100 md:mt-[1.625rem] md:self-start"
      >
        Plan my journey
      </button>
    </form>
  );
}
