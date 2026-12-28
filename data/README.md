# Travel data import format (v1)

All travel facts enter the database through YAML import files in this format. The files are validated by `safarnama-data validate` and loaded by `safarnama-data load`. Every fact must point to a source. Anything that isn't known is left out or set to `null`, never guessed.

| Folder | Contents |
|---|---|
| `fixtures/synthetic/` | Fictional data for automated tests and development. Every record is synthetic. |
| `curated/staging/` | Real-world data collected from cited public sources. **Unverified.** Not a recommendation and not checked locally. |

## File structure

```yaml
format_version: 1
batch:
  name: hunza-gilgit-initial-research     # unique, human-readable
  is_synthetic: false                     # true only for fictional data
  collected_at: 2026-11-24                # date the research was done
  notes: "Optional free text."

sources:                                  # every fact references one of these by key
  - key: wd-Q1234567                      # unique within the file
    name: "Wikidata: Example Lake (Q1234567)"
    source_type: open_data                # open_data | official | reference | other | synthetic
    url: https://www.wikidata.org/wiki/Q1234567
    license: CC0-1.0                      # or null if unknown
    accessed_at: 2026-11-24

regions:
  - slug: hunza-gilgit                    # lowercase, digits, hyphens
    name: Hunza–Gilgit
    coverage_status: unsupported          # supported | partial | unsupported. Set by the owner.

tags:                                     # optional. Interest tags places may use (configurable)
  - slug: lakes
    label: Lakes

places:
  - slug: karimabad                       # stable key, unique across all files
    kind: destination                     # destination | attraction
    parent: null                          # attraction: slug of its destination. destination: null
    region: hunza-gilgit
    canonical_name: Karimabad
    aliases: [Baltit]                     # exactly as given by the source, may be []
    category: town                        # source's own classification (e.g. Wikidata "instance of" label), or null
    wikidata_id: Q1234567                 # required for non-synthetic places
    location:                             # or null if no source gives coordinates
      lat: 36.3167
      lon: 74.6667
      source: wd-Q1234567
    visit_duration:                       # attractions only, or null
      min_minutes: 60
      max_minutes: 120
      source: some-source-key
    tags: []                              # interest tags. Leave empty until the taxonomy is agreed
    provenance:
      source: wd-Q1234567                 # source of the place record itself
      data_type: destination_profile      # destination_profile | attraction_profile
      verified_at: null                   # set only after verification
      confidence: unknown                 # high | medium | low | unknown
      verification_status: unverified     # unverified | verified

seasonal_windows:                         # optional. Only when a source states the months explicitly
  - place: karimabad
    start_month: 5                        # 1–12. A window may wrap the year (e.g. 11 → 3)
    end_month: 10
    access_note: "Short factual note, paraphrased, not copied."
    provenance:
      source: some-official-page
      data_type: seasonal_access
      verified_at: null
      confidence: unknown
      verification_status: unverified
```

## Commands

Run these from `apps/api`:

```bash
uv run safarnama-data validate ../../data/curated/staging/*.yaml          # data-quality report
uv run safarnama-data verify-wikidata ../../data/curated/staging/*.yaml   # re-check names/coords
uv run safarnama-data load --database-url postgresql://...@127.0.0.1:5433/safarnama FILES...
```

`load` refuses to run if validation finds errors, and it only accepts a database on `localhost`, `127.0.0.1` or `::1`. Loading the same file again updates records in place instead of duplicating them.

## Rules

- **Never invent a value.** If no source states it, leave it out or set it to `null`. Missing data is reported as a warning. Invented data is a defect.
- **Real places need a Wikidata ID.** Names, aliases and coordinates for real places come from that Wikidata entity. `safarnama-data verify-wikidata` re-checks them against Wikidata.
- **Don't copy text.** Do not copy descriptions or prose from websites. Notes must be short paraphrases of facts.
- **Real data stays unverified.** Real data starts as `verification_status: unverified` and `confidence: unknown`. The verification policy hasn't been agreed yet, so no other values are allowed for now.
- **Regions are our grouping.** Which region a place belongs to, and which destination an attraction belongs to, are groupings we chose for planning. They are not facts about the place.
- **Synthetic files** must set `batch.is_synthetic: true`. All their sources must use `source_type: synthetic`.
