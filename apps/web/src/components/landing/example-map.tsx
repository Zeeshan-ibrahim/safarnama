"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MapMarker } from "@/components/journey/map-canvas";
import { ItemStone, StopStone } from "@/components/journey/markers";
import { type JourneyView, legItems } from "@/lib/journey-view";

const MapCanvas = dynamic(() => import("@/components/journey/map-canvas"), {
  ssr: false,
});

const REST = { selected: false, hovered: false, seen: false };
const NAME =
  "absolute top-full left-1/2 -translate-x-1/2 pt-0.5 text-sm font-bold whitespace-nowrap [paint-order:stroke] [-webkit-text-stroke:4px_var(--page)]";

/** A picture of the journey. The list beside it says the same in words. */
export function ExampleMap({
  view,
  across = "(min-width: 48rem)",
  className = "mt-6 h-[30rem] rounded-2xl md:h-[27rem]",
}: {
  view: JourneyView;
  across?: string; // screens where the box is wider than it is tall
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Null until it is about to be seen, so that nobody downloads a map they never reach.
  const [bearing, setBearing] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        // The journey runs north, so it only fits a wide box when the map is turned.
        const wide = window.matchMedia(across).matches;
        setBearing(wide ? -65 : 0);
        watch.disconnect();
      },
      { rootMargin: "300px" },
    );
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [across]);

  const lines = useMemo(
    () => view.legs.map((leg) => ({ id: leg.id, points: leg.line })),
    [view],
  );
  const markers: MapMarker[] = [
    ...view.legs
      .flatMap(legItems)
      .filter((item) => item.kind === "pass")
      .map((item) => ({
        id: item.id,
        position: [item.location.lon, item.location.lat] as [number, number],
        main: false,
        layer: 1,
        content: <ItemStone item={item} {...REST} />,
      })),
    ...view.stops.map((stop) => ({
      id: stop.id,
      position: [stop.location.lon, stop.location.lat] as [number, number],
      main: true,
      layer: 2,
      content: (
        <div className="relative">
          <StopStone stop={stop} {...REST} />
          <span className={NAME}>{stop.name}</span>
        </div>
      ),
    })),
  ];

  if (failed) return null;
  return (
    <div ref={box} className={`bg-panel overflow-hidden ${className}`}>
      {bearing !== null && (
        <MapCanvas
          lines={lines}
          markers={markers}
          selectedLine={null}
          focus={null}
          overview={0}
          still={{ bearing }}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
