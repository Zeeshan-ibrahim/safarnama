"use client";

import { MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

const PointMap = dynamic(() => import("./point-map"), { ssr: false });

function parse(lat: string, lon: string) {
  if (!lat.trim() || !lon.trim()) return null;
  const point = { lat: Number(lat), lon: Number(lon) };
  return Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180 ? point : null;
}

/** Latitude and longitude, typed or picked on a map. */
export function PointFields({
  lat: startLat = "",
  lon: startLon = "",
  required = false,
}: {
  lat?: string;
  lon?: string;
  required?: boolean;
}) {
  const [lat, setLat] = useState(startLat);
  const [lon, setLon] = useState(startLon);
  const [open, setOpen] = useState(false);
  const input = (
    name: string,
    label: string,
    limit: number,
    value: string,
    change: (value: string) => void,
  ) => (
    <label className="label">
      {label}
      <input
        type="number"
        inputMode="decimal"
        step="any"
        min={-limit}
        max={limit}
        name={name}
        required={required}
        value={value}
        onChange={(event) => change(event.target.value)}
        className="field mt-1.5"
      />
    </label>
  );
  return (
    <>
      {input("lat", "Latitude", 90, lat, setLat)}
      {input("lon", "Longitude", 180, lon, setLon)}
      <div className="sm:col-span-2">
        {open ? (
          <>
            <div className="bg-panel h-80 overflow-hidden rounded-lg">
              <PointMap
                point={parse(lat, lon)}
                onPick={(point) => {
                  // Six decimals is about 10 cm.
                  setLat(point.lat.toFixed(6));
                  setLon(point.lon.toFixed(6));
                }}
              />
            </div>
            <p className="text-muted mt-1.5 text-sm">
              Zoom in and click the spot, or drag the pin.
            </p>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="btn btn-second w-full sm:w-auto"
          >
            <MapPin aria-hidden="true" className="size-5" />
            Choose on a map
          </button>
        )}
      </div>
    </>
  );
}
