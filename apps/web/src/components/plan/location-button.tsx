"use client";

import { LocateFixed } from "lucide-react";
import { useState } from "react";
import type { PlaceOption } from "@/lib/places";

export function LocationButton({
  onFound,
  onError,
}: {
  onFound: (place: PlaceOption) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function locate() {
    setBusy(true);
    try {
      const { coords } = await new Promise<GeolocationPosition>((ok, fail) =>
        navigator.geolocation.getCurrentPosition(ok, fail, { timeout: 10_000 }),
      );
      // About a kilometre is enough to find a town, so nothing more exact leaves the device.
      const round = (value: number) => Math.round(value * 100) / 100;
      const response = await fetch("/api/places/nearest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lat: round(coords.latitude),
          lon: round(coords.longitude),
        }),
      });
      if (response.status === 404) {
        onError("There is no town we know near you. Type a town instead.");
      } else if (!response.ok) {
        throw new Error("unavailable");
      } else {
        onFound((await response.json()) as PlaceOption);
      }
    } catch {
      onError("We couldn't get your location. Type your town instead.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        disabled={busy}
        onClick={locate}
        className="btn btn-second"
      >
        <LocateFixed aria-hidden="true" className="size-5" />
        {busy ? "Finding your town…" : "Use my location"}
      </button>
      <p className="text-muted mt-2 text-sm">
        We only use it to find the nearest town. Your browser will ask you
        first.
      </p>
    </div>
  );
}
