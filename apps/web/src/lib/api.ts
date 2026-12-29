// Server-side client for the discovery API. Types mirror
// apps/api/src/safarnama_api/discovery/schemas.py. `null` means no source states the value.

import { getApiBaseUrl } from "./config";

export type CoverageStatus = "supported" | "partial" | "unsupported";
export type Confidence = "high" | "medium" | "low" | "unknown";
export type Freshness =
  "not_assessed" | "unverified" | "current" | "review_due" | "stale";
export type SeasonStatus =
  "in_stated_season" | "outside_stated_season" | "not_stated";

export interface Source {
  name: string;
  source_type: "open_data" | "official" | "reference" | "other" | "synthetic";
  url: string | null;
  license: string | null;
  accessed_at: string | null;
}

export interface Provenance {
  source: Source;
  verification_status: "unverified" | "verified";
  verified_at: string | null;
  confidence: Confidence;
  freshness: Freshness;
}

export interface Region {
  slug: string;
  name: string;
  coverage_status: CoverageStatus;
  is_synthetic: boolean;
}

export interface RegionWithCount extends Region {
  destination_count: number;
}

export interface Tag {
  slug: string;
  label: string;
}

export interface Picture {
  small: string;
  large: string;
  alt: string;
}

interface Place {
  slug: string;
  pictures: Picture[]; // the main one first
  name: string;
  aliases: string[];
  category: string | null;
  tags: Tag[];
  is_synthetic: boolean;
  provenance: Provenance;
}

export interface MatchReason {
  filter: "q" | "tag" | "month";
  value: string;
  place_slug: string;
  place_name: string;
}

export interface DestinationSummary extends Place {
  region: Region;
  attraction_count: number;
  season_status: SeasonStatus | null;
  match_reasons: MatchReason[];
}

export interface DestinationPage {
  items: DestinationSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface Location {
  lat: number;
  lon: number;
  source: Source;
}

export interface SeasonalWindow {
  start_month: number;
  end_month: number;
  access_note: string | null;
  provenance: Provenance;
}

export interface Attraction extends Place {
  location: Location | null;
  visit_duration: {
    min_minutes: number;
    max_minutes: number;
    source: Source;
    freshness: Freshness;
  } | null;
  seasonal_windows: SeasonalWindow[];
}

export interface DestinationDetail extends Place {
  region: Region;
  location: Location | null;
  seasonal_windows: SeasonalWindow[];
  attractions: Attraction[];
}

export type ApiFailure = {
  ok: false;
  reason: "not_found" | "invalid_filter" | "unavailable";
  code: string;
};
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

const TIMEOUT_MS = 8_000;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

async function errorCode(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "detail" in body) {
      if (typeof body.detail === "string") return body.detail;
    }
  } catch {
    // Not JSON: fall through to the status code.
  }
  return `http_${response.status}`;
}

export async function request<T>(
  path: string,
  init: RequestInit,
  timeoutMs = TIMEOUT_MS,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.ok) {
      const data = response.status === 204 ? undefined : await response.json();
      return { ok: true, data: data as T };
    }
    const code = await errorCode(response);
    if (response.status === 404)
      return { ok: false, reason: "not_found", code };
    if (response.status === 422) {
      return { ok: false, reason: "invalid_filter", code };
    }
    return { ok: false, reason: "unavailable", code };
  } catch {
    // Network failure, timeout or an unreadable body. The address stays out of the UI.
    return { ok: false, reason: "unavailable", code: "api_unreachable" };
  }
}

export const get = <T>(path: string, token?: string) =>
  request<T>(path, {
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
  });

export const post = <T>(path: string, body: unknown, timeoutMs?: number) =>
  request<T>(
    path,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    timeoutMs,
  );

export const getRegions = () => get<RegionWithCount[]>("/regions");
export const getTags = () => get<Tag[]>("/tags");
export const searchDestinations = (query: URLSearchParams) =>
  get<DestinationPage>(`/destinations?${query}`);

export async function getDestination(
  slug: string,
): Promise<ApiResult<DestinationDetail>> {
  if (!SLUG.test(slug)) {
    return { ok: false, reason: "not_found", code: "destination_not_found" };
  }
  return get<DestinationDetail>(`/destinations/${slug}`);
}
