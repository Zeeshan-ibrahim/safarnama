// Filters live in the URL, so a search can be shared and bookmarked.

export type SearchParams = Record<string, string | string[] | undefined>;

export interface Filters {
  q: string;
  region: string;
  month: string;
  tags: string[];
  page: number;
}

export const PAGE_SIZE = 24;
const MAX_PAGE = 400; // keeps the offset within the API's limit

function list(value: string | string[] | undefined): string[] {
  return (Array.isArray(value) ? value : [value ?? ""])
    .map((v) => v.trim())
    .filter(Boolean);
}

// Unrecognised values are kept: the API rejects them and the page says so, rather than
// showing unfiltered results as if the filter had worked.
export function parseFilters(params: SearchParams): Filters {
  const page = Number(list(params.page)[0]);
  return {
    q: list(params.q)[0] ?? "",
    region: list(params.region)[0] ?? "",
    month: list(params.month)[0] ?? "",
    tags: [...new Set(list(params.tag))],
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

function baseQuery(filters: Filters): URLSearchParams {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.region) query.set("region", filters.region);
  if (filters.month) query.set("month", filters.month);
  for (const tag of filters.tags) query.append("tag", tag);
  return query;
}

export function hasFilters(filters: Filters): boolean {
  return baseQuery(filters).size > 0;
}

export function apiQuery(filters: Filters): URLSearchParams {
  const query = baseQuery(filters);
  query.set("limit", String(PAGE_SIZE));
  query.set("offset", String((filters.page - 1) * PAGE_SIZE));
  return query;
}

export function pageHref(filters: Filters, page: number): string {
  const query = baseQuery(filters);
  if (page > 1) query.set("page", String(page));
  return query.size > 0 ? `/explore?${query}` : "/explore";
}
