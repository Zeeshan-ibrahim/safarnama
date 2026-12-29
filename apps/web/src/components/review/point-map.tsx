"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Map as LibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { applyStyle, DARK } from "@/components/journey/map-canvas";

export interface PointMapProps {
  point: { lat: number; lon: number } | null;
  onPick: (point: { lat: number; lon: number }) => void;
}

const PAKISTAN = { center: [71.5, 32.5] as [number, number], zoom: 4.3 };

/** Click the map or drag the pin. The number fields beside it do the same by keyboard. */
export default function PointMap({ point, onPick }: PointMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LibreMap | null>(null);
  const pick = useRef(onPick);
  const start = useRef(point);

  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    if (!container.current) return;
    const dark = window.matchMedia(DARK);
    const from = start.current;
    let created: LibreMap;
    try {
      created = new LibreMap({
        container: container.current,
        ...(from
          ? { center: [from.lon, from.lat] as [number, number], zoom: 12 }
          : PAKISTAN),
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      return; // no map: the fields still work
    }
    created.touchZoomRotate.disableRotation();
    created.on("click", (event) => {
      pick.current({ lat: event.lngLat.lat, lon: event.lngLat.lng });
    });
    created.getCanvas().style.cursor = "crosshair";
    applyStyle(created, dark.matches);
    setMap(created);
    return () => {
      created.remove();
      setMap(null);
    };
  }, []);

  const lat = point?.lat;
  const lon = point?.lon;
  useEffect(() => {
    if (!map || lat === undefined || lon === undefined) return;
    const pin = new Marker({ color: "#a8321a", draggable: true })
      .setLngLat([lon, lat])
      .addTo(map);
    pin.on("dragend", () => {
      const at = pin.getLngLat();
      pick.current({ lat: at.lat, lon: at.lng });
    });
    if (!map.getBounds().contains([lon, lat])) {
      map.easeTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 10) });
    }
    return () => {
      pin.remove();
    };
  }, [map, lat, lon]);

  return <div ref={container} className="size-full" />;
}
