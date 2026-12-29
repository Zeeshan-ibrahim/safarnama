// Turns the OpenFreeMap "liberty" style into Safarnama's quiet map, in light or dark. Only
// colours and visible layers change, so the map stays tied to the provider's own tiles.

import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

const LIGHT = {
  land: "#eaf0e5",
  wood: "#dde8dc",
  ice: "#fbfcfc",
  water: "#5ea9b2",
  river: "#8fc3c9",
  road: "#ffffff",
  roadEdge: "#c9d4ce",
  building: "#dbe2dd",
  name: "#4d5952",
};
const DARK: typeof LIGHT = {
  land: "#19211c",
  wood: "#1c2821",
  ice: "#2c3a35",
  water: "#2f6f79",
  river: "#2b5a62",
  road: "#46534c",
  roadEdge: "#19211c",
  building: "#263029",
  name: "#aebbb3",
};

// Borders and region names are disputed here, so neither is shown until the owner decides how.
const NAMES = new Set([
  "label_other",
  "label_village",
  "label_town",
  "label_city",
  "label_city_capital",
  "water_name_point_label",
  "water_name_line_label",
  "waterway_line_label",
  "highway-name-major",
  "highway-name-minor",
]);

function restyle(
  layer: LayerSpecification,
  c: typeof LIGHT,
  dark: boolean,
): LayerSpecification | null {
  if (layer.type === "background") {
    return { ...layer, paint: { "background-color": c.land } };
  }
  if (layer.type === "raster") {
    // Shaded relief. It has no detail for close views, so it fades out.
    return {
      ...layer,
      maxzoom: 9,
      paint: {
        "raster-saturation": -1,
        "raster-contrast": 0.35,
        "raster-brightness-max": dark ? 0.35 : 1,
        "raster-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          6,
          dark ? 0.6 : 0.5,
          9,
          0,
        ],
      },
    };
  }
  if (layer.type === "symbol") {
    if (!NAMES.has(layer.id)) return null;
    const isWater = layer.id.startsWith("water");
    return {
      ...layer,
      paint: {
        "text-color": isWater && !dark ? "#0e6f7c" : c.name,
        "text-halo-color": c.land,
        "text-halo-width": 1.5,
      },
    };
  }
  const source = "source-layer" in layer ? layer["source-layer"] : undefined;
  if (layer.type === "fill") {
    const colour = {
      water: c.water,
      landcover_wood: c.wood,
      landcover_ice: c.ice,
      building: c.building,
    }[layer.id];
    return colour ? { ...layer, paint: { "fill-color": colour } } : null;
  }
  if (layer.type !== "line") return null;
  if (source === "waterway") {
    return {
      ...layer,
      paint: { ...layer.paint, "line-color": c.river },
    };
  }
  if (source !== "transportation" || /rail|path/.test(layer.id)) return null;
  return {
    ...layer,
    paint: {
      ...layer.paint,
      "line-color": layer.id.endsWith("casing") ? c.roadEdge : c.road,
    },
  };
}

export function quietStyle(
  style: StyleSpecification,
  dark: boolean,
): StyleSpecification {
  const colours = dark ? DARK : LIGHT;
  return {
    ...style,
    layers: style.layers.flatMap((layer) => {
      const changed = restyle(layer, colours, dark);
      return changed ? [changed] : [];
    }),
  };
}
