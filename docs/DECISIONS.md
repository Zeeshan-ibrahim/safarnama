# Decision log

Add newest accepted decisions at the top with date, status, context, decision, consequences, and owner.

## Product foundation and Milestone 5: 29 December 2026
- **Status:** accepted. **Owner:** product owner.
- **Context:** the owner reviewed progress against the original vision. The app was a place catalogue, not yet a journey planner.
- **Decision:**
  - [`00_Product_Foundation.md`](00_Product_Foundation.md) is the reference for the product vision.
  - Milestone 5 is "See your journey": enter a start and destination, see the road trip on a map, and shape it with stops. It replaces the planned integration and QA milestone, and includes that QA work.
  - The first route to perfect is Lahore, Islamabad, Naran, Hunza.
  - The map and the itinerary panel share one selected stop. Selecting in either one updates the other.
  - The map uses MapLibre with OpenFreeMap. Routing uses Valhalla with OpenStreetMap data, run locally.
- **Consequences:**
  - Route planning starts before the go/no-go decision. Milestone 5 is the prototype that informs it. Budget and day-by-day planning still wait for that decision.
  - Choosing a first route does not verify any data. Every region stays `unsupported` until the owner changes it.

## Milestone 4, discovery screens: 28 December 2026
- **Status:** milestone start approved by the product owner. The choices below are proposed, awaiting owner review.
- **Decision:**
  - The home page is the destination list. Filters are kept in the URL. Each destination has its own page at `/destinations/{slug}`.
  - Every place shows its verification status and source. Missing facts read "Not stated by our sources".
  - The interest filter appears only once places have tags.
  - Locations link to OpenStreetMap. No maps API is used, and the maps provider is still undecided.
  - Pages are rendered on the server, so the browser never calls the API directly.

## Milestone 3, discovery API: 28 December 2026
- **Status:** milestone start approved by the product owner. The choices below are proposed, awaiting owner review.
- **Decision:**
  - Read-only endpoints: `/regions`, `/tags`, `/destinations`, `/destinations/{slug}`. Destinations are addressed by slug.
  - The month filter leaves out only destinations stated to be out of season. Places with no season data stay in the results, marked `not_stated` and sorted last.
  - A destination matches a filter if it or any of its attractions does. Each result lists which place matched.
  - Synthetic records are hidden unless `SAFARNAMA_INCLUDE_SYNTHETIC_DATA=true`.
  - Unsupported regions are returned with their coverage status, not hidden.
- **Consequences:** the duration filter in the backlog is not included, because no real place has a sourced visit duration.

## Initial real-data collection: 24 November 2026
- **Status:** accepted. **Owner:** product owner.
- **Context:** the owner asked for real place data without any hallucinated facts.
- **Decision:**
  - Collect cited data from open and official sources (Wikidata, CC0) one page at a time, not with a bulk scraper. Content from competitors and tour operators is not used.
  - Collect a small sample (12–15 places) from each candidate cluster (Hunza–Gilgit, Skardu–Shigar–Khaplu, Naran–Kaghan). No cluster has been chosen.
  - All real data is `unverified` with confidence `unknown`. Every region's `coverage_status` is `unsupported`.
  - The data may be loaded into the local development database.
  - `safarnama-data verify-wikidata` re-checks every name, alias, country and coordinate against Wikidata.
- **Consequences:**
  - Seasonal windows and visit durations stay empty until an official source states them. This first pass found none, only news reports of a single year's road reopening.
  - Interest tags stay empty until the taxonomy is agreed.

## Data model: 24 November 2026
- **Status:** proposed in [ADR 0001](adr/0001-place-data-model.md), awaiting owner review. Destinations and attractions share one `places` table.

## Delivery approach and first slice: 24 November 2026
- **Status:** accepted. **Owner:** product owner.
- **Context:** the roadmap (doc 07) asks for interviews, competitor research, a pilot dataset and prototype validation before committing to the full MVP.
- **Decision:**
  - The first slice is provenance-first destination discovery (PRD FR-02), split into five milestones: foundation, data foundation, backend discovery, frontend discovery, and integration and QA.
  - Each milestone gets its own branch and PR and needs owner review before the next one starts.
  - Product validation runs alongside the foundation work. Approving a milestone does not commit us to the full MVP. The go/no-go decision still happens before itinerary, budget or editing work.
- **Consequences:** only Milestone 1 is approved so far. Later milestones need separate approval.

## Milestone 1 stack and tooling: 24 November 2026
- **Status:** accepted. **Owner:** product owner.
- **Decision:**
  - Monorepo with `apps/web` (Next.js 16, TypeScript, Tailwind CSS 4, pnpm) and `apps/api` (FastAPI, Python 3.13, uv).
  - PostgreSQL 18 + PostGIS 3.7 runs locally through Docker Compose on `127.0.0.1:5433`.
  - SQLAlchemy 2 and Alembic are approved. They will be added in Milestone 2.
  - Tooling: pytest, Vitest + Testing Library, Ruff, mypy (strict), ESLint, Prettier. CI runs on GitHub Actions.
  - TypeScript is pinned to 6.0.x because typescript-eslint does not support TypeScript 7 (it requires `<6.1.0`).
  - ESLint is pinned to 9.x because the React, jsx-a11y and import plugins used by `eslint-config-next` only support up to ESLint 9.
- **Constraints:**
  - No paid maps or LLM APIs.
  - No Redis or worker until a feature needs one.
  - No production resources, deployments or real secrets.
- **Consequences:** revisit the TypeScript and ESLint pins when the lint plugins add support for newer versions.

## Data and discovery constraints: 24 November 2026
- **Status:** accepted. **Owner:** product owner.
- Regions are configurable database records with a coverage status. No pilot region is hardcoded.
- The four initial freshness data types are `destination_profile`, `attraction_profile`, `seasonal_access` and `visit_duration`. Their policies stay unset until verification rules are agreed. Records without a policy show as "not assessed".
- Automated tests use fictional fixtures. The UI must always label synthetic data visibly and never present it as a real recommendation.
- Discovery filters by month. Interest tags are configurable, and the final taxonomy will be agreed before real curated data is added.
- Milestone 2 will include a short ADR on a shared `places` table versus separate destination and attraction tables. It will pick the simplest model that doesn't block route planning.

## Accepted direction: 24 November 2026
- Pakistan-first domestic leisure travel.
- Planning-first MVP: discovery, itinerary preview, route feasibility, transparent estimates, manual editing, saved trips.
- Marketplace, provider booking, payments, full hotel inventory, native apps, and international travel are later phase.
- Hybrid engine: deterministic rules and structured data enforce route feasibility and cost arithmetic; AI interprets preferences and explains supported options.
- Proposed stack: Next.js/TypeScript, FastAPI/Python, PostgreSQL/PostGIS, Redis/worker, provider-agnostic LLM adapter, maps provider TBD, object storage if needed.

## Still open
See `OPEN_QUESTIONS.md`. Do not silently hard-code unresolved decisions.
