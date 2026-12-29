"use client";

// The only file that knows about MapLibre and OpenFreeMap. To change the map provider,
// write another component with the same props.

import "maplibre-gl/dist/maplibre-gl.css";
import {
  type GeoJSONSource,
  getVersion,
  LngLatBounds,
  Map as LibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { LonLat } from "@/lib/journey";

export interface MapLine {
  id: string;
  points: LonLat[];
}

export interface MapMarker {
  id: string;
  position: LonLat;
  anchor: "bottom" | "center";
  layer: number; // higher is drawn on top
  content: ReactNode;
}

export interface MapCanvasProps {
  lines: MapLine[];
  markers: MapMarker[];
  selectedLine: string | null;
  /** What to bring into view. Null goes back to where the map was before. */
  focus: { id: string; points: LonLat[] } | null;
  /** Raise it to show the whole journey again. */
  overview: number;
  onSelectLine: (id: string) => void;
  onError: () => void;
}

const STYLES = "https://tiles.openfreemap.org/styles";
const ROUTE = "journey-route";
// Room for the buttons and for the name above a marker.
const PADDING = { top: 110, right: 60, bottom: 50, left: 60 };
const DARK = "(prefers-color-scheme: dark)";

setWorkerUrl(`/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);

const styleUrl = (dark: boolean) => `${STYLES}/${dark ? "dark" : "liberty"}`;

function boundsOf(points: LonLat[]): LngLatBounds {
  return points.reduce((bounds, p) => bounds.extend(p), new LngLatBounds());
}

function routeData(lines: MapLine[]) {
  return {
    type: "FeatureCollection" as const,
    features: lines
      .filter((line) => line.points.length > 1)
      .map((line) => ({
        type: "Feature" as const,
        properties: { id: line.id },
        geometry: { type: "LineString" as const, coordinates: line.points },
      })),
  };
}

/** Borders here are disputed, so we don't draw any until the owner decides how to. */
function hideBorders(map: LibreMap) {
  for (const layer of map.getStyle().layers) {
    if ("source-layer" in layer && layer["source-layer"] === "boundary") {
      map.setLayoutProperty(layer.id, "visibility", "none");
    }
  }
}

function addRoute(map: LibreMap, lines: MapLine[], dark: boolean) {
  if (map.getSource(ROUTE)) return;
  map.addSource(ROUTE, { type: "geojson", data: routeData(lines) });
  // Above every road, but below the place names that follow them.
  const { layers } = map.getStyle();
  const lastShape = layers.map((l) => l.type !== "symbol").lastIndexOf(true);
  const names = layers[lastShape + 1]?.id;
  const layout = { "line-cap": "round", "line-join": "round" } as const;
  map.addLayer(
    {
      id: `${ROUTE}-edge`,
      type: "line",
      source: ROUTE,
      layout,
      paint: { "line-color": dark ? "#111613" : "#ffffff", "line-width": 9 },
    },
    names,
  );
  map.addLayer(
    {
      id: ROUTE,
      type: "line",
      source: ROUTE,
      layout,
      paint: { "line-color": dark ? "#7fd6a9" : "#0b5d3b", "line-width": 4 },
    },
    names,
  );
}

function PlacedMarker({ map, marker }: { map: LibreMap; marker: MapMarker }) {
  const [element] = useState(() => document.createElement("div"));
  const placed = useRef<Marker | null>(null);
  const [lon, lat] = marker.position;
  const { anchor, layer } = marker;

  useEffect(() => {
    placed.current = new Marker({ element, anchor })
      .setLngLat([lon, lat])
      .addTo(map);
    return () => {
      placed.current?.remove();
    };
  }, [map, element, anchor, lon, lat]);

  useEffect(() => {
    placed.current?.getElement().style.setProperty("z-index", String(layer));
  }, [layer]);

  return createPortal(marker.content, element);
}

export default function MapCanvas(props: MapCanvasProps) {
  const { lines, markers, selectedLine, focus, overview } = props;
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LibreMap | null>(null);
  const [styled, setStyled] = useState(0);
  const latest = useRef(props);
  const before = useRef<{ center: LonLat; zoom: number } | null>(null);
  const shown = useRef({ overview, focus: null as string | null });

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!container.current) return;
    const dark = window.matchMedia(DARK);
    let ready = false;
    let created: LibreMap;
    try {
      created = new LibreMap({
        container: container.current,
        style: styleUrl(dark.matches),
        bounds: boundsOf(latest.current.markers.map((m) => m.position)),
        fitBoundsOptions: { padding: PADDING },
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      latest.current.onError();
      return;
    }
    created.touchZoomRotate.disableRotation();
    created.addControl(
      new NavigationControl({ showCompass: false }),
      "top-right",
    );
    created.on("style.load", () => {
      ready = true;
      hideBorders(created);
      addRoute(created, latest.current.lines, dark.matches);
      setStyled((n) => n + 1);
    });
    // Before the style loads there is no map at all. After that, a missing tile is minor.
    created.on("error", () => {
      if (!ready) latest.current.onError();
    });
    created.on("click", ROUTE, (event) => {
      const id: unknown = event.features?.[0]?.properties.id;
      // Markers sit on the route, and a click on one isn't a click on the road.
      if (
        event.originalEvent.target === created.getCanvas() &&
        typeof id === "string"
      ) {
        latest.current.onSelectLine(id);
      }
    });
    created.on("mouseenter", ROUTE, () => {
      created.getCanvas().style.cursor = "pointer";
    });
    created.on("mouseleave", ROUTE, () => {
      created.getCanvas().style.cursor = "";
    });
    const changeStyle = () => created.setStyle(styleUrl(dark.matches));
    dark.addEventListener("change", changeStyle);
    setMap(created);
    return () => {
      dark.removeEventListener("change", changeStyle);
      created.remove();
      setMap(null);
    };
  }, []);

  useEffect(() => {
    if (!map || styled === 0) return;
    map.getSource<GeoJSONSource>(ROUTE)?.setData(routeData(lines));
  }, [map, styled, lines]);

  useEffect(() => {
    if (!map || styled === 0 || !map.getLayer(ROUTE)) return;
    map.setPaintProperty(ROUTE, "line-width", [
      "case",
      ["==", ["get", "id"], selectedLine ?? ""],
      7,
      4,
    ]);
  }, [map, styled, selectedLine]);

  useEffect(() => {
    if (!map) return;
    const last = shown.current;
    if (last.overview === overview && last.focus === (focus?.id ?? null)) {
      return;
    }
    shown.current = { overview, focus: focus?.id ?? null };
    // The itinerary may just have changed the space the map has.
    map.resize();

    if (last.overview !== overview) {
      before.current = null;
      const points = latest.current.markers
        .filter((m) => m.anchor === "bottom")
        .map((m) => m.position);
      map.fitBounds(boundsOf(points), { padding: PADDING });
      return;
    }
    if (!focus) {
      if (before.current) map.easeTo(before.current);
      before.current = null;
      return;
    }
    before.current ??= {
      center: map.getCenter().toArray(),
      zoom: map.getZoom(),
    };
    const [point] = focus.points;
    if (focus.points.length > 1) {
      map.fitBounds(boundsOf(focus.points), { padding: PADDING, maxZoom: 13 });
    } else if (point) {
      map.easeTo({ center: point, zoom: Math.max(map.getZoom(), 10) });
    }
  }, [map, focus, overview]);

  return (
    // Isolated, so that no marker is ever drawn over the itinerary or the buttons.
    <div className="relative isolate size-full">
      <div ref={container} className="size-full" />
      {map &&
        markers.map((marker) => (
          <PlacedMarker key={marker.id} map={map} marker={marker} />
        ))}
    </div>
  );
}
