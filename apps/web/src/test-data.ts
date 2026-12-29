// Fictional records for tests only.
import type { Attraction, DestinationDetail, Provenance } from "@/lib/api";

export const provenance: Provenance = {
  source: {
    name: "Example source",
    source_type: "open_data",
    url: "https://example.org/a",
    license: "CC0-1.0",
    accessed_at: "2026-11-24",
  },
  verification_status: "unverified",
  verified_at: null,
  confidence: "unknown",
  freshness: "not_assessed",
};

export const attraction: Attraction = {
  slug: "fictional-lake",
  name: "Fictional Lake",
  aliases: [],
  category: "lake",
  tags: [],
  pictures: [],
  is_synthetic: false,
  provenance,
  location: null,
  visit_duration: null,
  seasonal_windows: [],
};

export const detail: DestinationDetail = {
  slug: "fictional-town",
  name: "Fictional Town",
  aliases: ["Old Town"],
  category: "town",
  tags: [],
  pictures: [],
  is_synthetic: false,
  provenance,
  region: {
    slug: "fictional-region",
    name: "Fictional Region",
    coverage_status: "unsupported",
    is_synthetic: false,
  },
  location: { lat: 0.1, lon: 0.2, source: provenance.source },
  seasonal_windows: [],
  attractions: [attraction],
};
