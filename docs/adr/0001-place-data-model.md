# ADR 0001: One `places` table for destinations and attractions

- **Status:** proposed (Milestone 2, needs owner review)
- **Date:** 24 November 2026

## Context

Doc 05 §3 lists `Destination` and `Attraction` as separate entities. It also defines a future `RouteEdge` as `from_place_id → to_place_id`, which implies a single "place" identity that a route can start or end at. Doc 06 §6 lists separate `destinations` and `attractions` tables.

What we need now (Milestone 2–4): store destinations and attractions with names, aliases, coordinates, region, category, provenance, season windows and tags, and support discovery queries.

What we need later: route edges between towns, attractions and (later) stay areas, without reworking the tables.

## Options

| | A. Separate `destinations` + `attractions` (doc 06 as written) | B. One `places` table with a `kind` column | C. `places` base table + extension tables |
|---|---|---|---|
| Tables now | 2 (+ season/tag tables needed for each, or polymorphic link tables) | 1 | 3 |
| Shared columns (name, aliases, location, provenance) | Duplicated in both tables | Defined once | Defined once |
| Season windows, tags | Need two link tables each, or a polymorphic `(type, id)` with no real foreign key | One foreign key to `places` | One foreign key to `places` |
| Future `route_edges` | Awkward: an edge can link a destination and an attraction, so it needs polymorphic or dual nullable foreign keys | Plain `from_place_id`/`to_place_id` foreign keys | Plain foreign keys |
| Kind-specific rules | Natural (each table has its own columns) | Check constraints, e.g. only attractions have a visit duration and a parent | Natural |
| Complexity | Low now, rework later | Lowest overall | Highest: joins on every read |

## Decision

**Option B: one `places` table with `kind` ∈ {`destination`, `attraction`}.**

- An attraction refers to its destination through `parent_id` (self-reference). A check constraint makes it required for attractions and forbidden for destinations.
- Attraction-only fields (visit duration) are nullable columns. A check constraint forbids them on destinations.
- `seasonal_windows`, `place_tags` and the future `route_edges` reference `places.id` with real foreign keys.
- Stay areas (doc 05) can be added later as a new `kind`, or as a separate table if their fields turn out to differ a lot. We aren't deciding that now.

This keeps the entities from doc 05 as separate *domain* types in code (`Destination` and `Attraction` view models), while storage uses one table.

## Consequences

- **Pro:** fewest tables, provenance defined once, real foreign keys everywhere, and route edges won't need any table rework later.
- **Con:** doc 06 §6 names two tables. This ADR replaces that logical list for these two entities, and doc 06 should be read with that in mind.
- **Con:** rules that apply to only one kind live in check constraints and the importer's validator rather than in separate columns per table. Both are covered by tests.
- **Revisit if** destinations and attractions gain many fields specific to one kind. Option C is then a mechanical migration.
