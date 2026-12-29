// Finding a place by name. Types mirror apps/api/src/safarnama_api/places/service.py. The
// functions are for the server; the browser asks /api/places.

import { get, post } from "./api";

export interface PlaceOption {
  ref: string;
  kind: "destination" | "attraction" | "city" | "town";
  name: string;
  local_name: string | null;
  category: string | null;
  region: string | null;
  near: string | null;
  exact: boolean;
}

export const MAX_QUERY = 100;

const encode = encodeURIComponent;
export const searchPlaces = (query: string) =>
  get<PlaceOption[]>(`/places/search?q=${encode(query)}`);
export const lookUpPlaces = (refs: string[]) =>
  get<PlaceOption[]>(
    `/places/lookup?${refs.map((ref) => `ref=${encode(ref)}`).join("&")}`,
  );
export const nearestPlace = (position: { lat: number; lon: number }) =>
  post<PlaceOption>("/places/nearest", position);

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What tells this place apart from others with the same name. */
export function placeDetail(place: PlaceOption): string {
  if (place.kind === "city") return "City";
  if (place.kind === "town") {
    return place.near ? `Town near ${place.near}` : "Town";
  }
  return [place.category && capital(place.category), place.region]
    .filter(Boolean)
    .join(" · ");
}
