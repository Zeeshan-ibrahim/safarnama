import type { StyleSpecification } from "maplibre-gl";
import { quietStyle } from "./map-style";

const vector = { source: "map" };
const style = {
  version: 8,
  sources: {},
  layers: [
    { id: "background", type: "background" },
    { id: "water", type: "fill", ...vector, "source-layer": "water" },
    {
      id: "road_motorway",
      type: "line",
      ...vector,
      "source-layer": "transportation",
      paint: { "line-color": "#f00", "line-width": 3 },
    },
    { id: "boundary_2", type: "line", ...vector, "source-layer": "boundary" },
    {
      id: "boundary_disputed",
      type: "line",
      ...vector,
      "source-layer": "boundary",
    },
    { id: "label_town", type: "symbol", ...vector, "source-layer": "place" },
    { id: "label_state", type: "symbol", ...vector, "source-layer": "place" },
    { id: "poi_r1", type: "symbol", ...vector, "source-layer": "poi" },
  ],
} as StyleSpecification;

describe("quietStyle", () => {
  it.each([false, true])(
    "never draws borders or region names (dark: %s)",
    (dark) => {
      expect(quietStyle(style, dark).layers.map((l) => l.id)).toEqual([
        "background",
        "water",
        "road_motorway",
        "label_town",
      ]);
    },
  );

  it("changes a road's colour but not its width", () => {
    const road = quietStyle(style, false).layers.find(
      (l) => l.id === "road_motorway",
    );
    expect(road?.paint).toEqual({ "line-color": "#ffffff", "line-width": 3 });
  });
});
