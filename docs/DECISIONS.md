# Decision log

Add newest accepted decisions at the top with date, status, context, decision, consequences, and owner.

## 2026-12-29: Saved trips
- **Status:** asked for by the owner. The rules below are proposed. **Owner:** product owner. Replaces the earlier rule that journeys are only kept in their address.
- **Decision:**
  - Every journey someone plans is kept in their account by itself, as a recent journey. The last 20 stay. Planning the same journey again doesn't repeat it. The example and other people's shared journeys are not kept.
  - "Save" keeps a journey until it is deleted. An account can hold 100 saved trips.
  - Editing a journey changes its trip straight away. "Make a copy" keeps the first version. Only opening a trip never changes it, so an old link can't overwrite a newer version.
  - We store the stops, nights and choices, plus names and a rough line for the list. Routes, times and warnings are worked out again on every visit.
  - Only the owner of a trip can reach it. Admins have no page for other people's trips. Trips are deleted with their account.
  - Shared links still hold the whole journey, so they keep working after a trip is changed or deleted. The delete window says so, unlike the design.
- **Data:** table `trips`, migration 0010. `make review-backup` and `make copy-to-hosted` include it.

## 2026-12-29: Adding places while browsing
- **Status:** proposed. **Owner:** product owner.
- **Decision:**
  - The browser remembers the last journey someone had open, as an address in a cookie for 60 days. Signing out deletes it. The example and shared journeys are not remembered.
  - "Add to my journey" offers two positions: where the stop adds the least driving, and after the destination as a new last stop. Each one shows what it adds. The first is chosen at the start, because it keeps the destination.
  - A place without a known road can't be added.
  - The design's "as a day out" choice is left out, because journeys have no day trips yet. That belongs with the day-by-day plan in Milestone 6.
  - A destination page shows its attractions as a list and a map with one selection. Fictional places are never put on the map.

## Planning and exploring need an account: 29 December 2026
- **Status:** asked for by the owner. The details below are proposed. **Owner:** product owner. Replaces the earlier rule that planning needs no account.
- **Behind sign-in, for any role:** `/plan`, `/journey`, `/explore`, each destination page, and the place search and stop preview they use. After signing in, people return to the page they wanted.
- **Public:** the landing page, signing in and signing up.
- **Shared links stay public, for reading.** The share box promises that. Making a copy or changing anything needs an account. The landing page's example opens the same way.
- **Two home pages at `/`:** visitors see what Safarnama does and how to join. People who are signed in see "Where are you going?".
- **Navigation:** one header for everyone. Users see Plan a journey, Explore and a menu under their name with Account and Sign out. Reviewers also see Travel data, and admins and the superadmin also see Team. On phones everything is in one menu. The account page follows T16, with only the parts that work today. Everyone starts on the home page after signing in.
- **Limits:** the web app enforces this. The API's own place and journey addresses still answer anyone who knows them. They hold no personal data.
- **Cost:** a new visitor can't try planning until an admin approves them.

## Changing and sharing a journey: 29 December 2026
- **Status:** the owner approved building this from the supplied screens. The rules below are proposed, for owner review.
- **Decision:**
  - **The page address is the journey.** Every change updates it, and the server works the route out again. We store nothing, so there are no accounts and nothing to delete.
  - A new stop goes where it adds the least driving, using real routes (`POST /journeys/add`). It never goes before the start or after the destination, but people can move it.
  - Nothing is added without a preview of its effect. A place we know no road to can't be added.
  - The start can't be moved or removed. A journey has 2 to 10 stops, including the start.
  - A stop with 0 nights is a pass-through stop. It has an icon in place of a number, so numbers count overnight stops and the destination.
  - Changes happen at once and can be undone. If a new route can't be worked out, the change is kept and the last route stays on screen, marked as old.
  - A shared link opens for reading. "Make my own copy" opens the same journey for changes. This is a courtesy, not protection: the link contains the whole journey.
  - Search engines are asked not to list journeys.
- **Differences from the designs:** links are long, because short ones need stored journeys. The link's preview picture shows the route without a map behind it.
- **Limits:** a sent link can't be changed or withdrawn. Off Vercel, set `metadataBase` in the web app, or preview pictures will point to the wrong address.

## Landing page, questions and overnight stops: 29 December 2026
- **Status:** the owner approved building this from the supplied screens. The rules below are proposed, for owner review.
- **Decision:**
  - `/` asks where people are going, `/plan` asks what is left, and the list of places moved to `/explore`.
  - Answers stay in the address, so going back or refreshing keeps them. Nothing is stored.
  - Place search covers our own places and the towns and cities in the OpenStreetMap data. Our own record wins when both have a place.
  - "Use my location" sends a position rounded to about 1 km, once, to find the nearest town. We don't store it.
  - **Overnight stops are chosen by rule, not by AI.** Going direct aims for up to 8 hours of driving a day, exploring for up to 4. A stop must be near the route with places to stay. Our own destinations and towns with more places to stay are preferred. Exploring gives 2 nights at our destinations and 1 elsewhere. The numbers are in `journey/overnight.py`.
  - The landing page's example journey is planned for real and kept for ten minutes. If planning fails, that section is left out.
- **Differences from the designs:** "How it works" doesn't mention changing stops until task 6 is built. The location explanation sits under the button, not in a window. Public transport is shown but can't be chosen.
- **Limits:** drive times in the mountains are too short until reviewers confirm them, so some suggested days are longer than they look. The choice between own and rental car doesn't change the plan yet. Needs the routing engine, so planning won't work on Vercel yet.

## Design foundations and the screens folder: 29 December 2026
- **Status:** the owner asked us to build from the supplied screens, starting with the foundations. The details below are proposed, for owner review.
- **Decision:**
  - Colours, type and control styles live in `apps/web/src/app/globals.css`. Components use the names there, never raw colours.
  - Headings use Overpass and the interface uses Public Sans. Both are downloaded when the app is built and served by us. The Urdu name is drawn as an outline, so the large Urdu font isn't sent.
  - Icons come from `lucide-react` (ISC licence).
  - Only stops use the kilometre-stone shape, apart from the logo. The start has no number, so the first stop after it is 1.
  - Place pictures are drawn from terrain by category. They show a kind of place, never the real one.
  - The map uses one OpenFreeMap style, recoloured for light and dark in `map-style.ts`. Borders are still hidden. **Country and region names are now hidden too,** as in the designs.
- **Differences from the designs:** map relief is soft and fades out when you zoom in, because detailed relief needs another data source. Times keep the word "estimate". Navigation shows only pages that exist.
- **Built with the screen that first needs them:** place search, option cards, number stepper, dialog, undo message, view switch, danger button and grouped markers.
- **The `screens/` folder** is 142 MB, so Git ignores it. The owner will delete it when it is no longer needed.
- **Mobile app:** the owner is considering one. It stays outside the MVP until approved. Planning rules stay in the API, so a mobile app could use them unchanged.

## Journey map screen: 29 December 2026
- **Status:** proposed, for owner review.
- **Decision:**
  - `/journey` shows a journey on a map beside its itinerary. Stops are in the address, for example `?stop=osm:node/1886594378&stop=place:naran,2`, where the number is nights. Without stops it shows the example, Lahore to Karimabad.
  - The map and the itinerary share one selected id. Neither keeps its own selection.
  - What is around a stop appears on the map only while that stop is open. Each break shows one choice until its drive is open.
  - Orange means "selected" and nothing else.
  - **No borders are drawn.** The map data marks some borders here as disputed, so we hide them all. Country and region names are hidden too (see the entry above).
  - Route lines are simplified by a few metres for drawing. Distances and times always come from the planner.
  - MapLibre and OpenFreeMap are used in one file, `map-canvas.tsx`, so the map provider can be replaced.
- **Limits:** needs the routing engine, so it won't show routes on Vercel yet. The map needs WebGL 2; without it, the itinerary still works.
- **Before launch:** decide how to show borders and region names, taking local legal advice.

## Journey planner rules: 29 December 2026
- **Status:** proposed, for owner review. The numbers are our own starting points, not travel facts. They are in `journey/rules.py`.
- **Decision:**
  - `POST /journeys/plan` takes 2 to 10 stops in order, nights at each, direct or exploring, and an optional month. It saves nothing, so times are always worked out again.
  - **Rest breaks:** food or a rest area at least every 2 hours of driving. **Fuel:** a suggestion at least every 150 km. Each offers up to 3 choices.
  - **Only easy stops are suggested.** The routing engine works out the real detour: at most 10 minutes for breaks and 15 for sights. A stop whose detour can't be checked is left out.
  - **Sights** are suggested only when exploring, up to 5 per leg, our own places first.
  - **Times:** a time our team confirmed replaces the engine's, in both directions. If they reported a problem with the drive, earlier answers aren't used and the traveller is warned.
  - **Totals** are given only when every leg has a route.
- **Warnings:** a mountain pass whose open months aren't confirmed, or that is out of season; a road that needs a jeep; a reported problem; an unconfirmed time on a mountain road; more than 100 km without a listed fuel station; and more than 8 hours of driving between nights.
- **Limits:**
  - Unconfirmed mountain times are too short, so the 8-hour warning can miss long days, and breaks may be too far apart. Confirming the main drives on the review page fixes both.
  - Confirmed times apply only between the two places that were checked. Adding a stop between them goes back to estimates.
  - The planner needs the routing engine. Where there isn't one, legs come back as `routing_unavailable`.
  - Each plan makes many routing requests. Add a rate limit before the planner is public.

## Reviewer sign-in and hosting: 29 December 2026
- **Status:** accepted: reviewers work from their own laptops and need a sign-in; host on Vercel first and move to AWS later. The sign-in design is proposed. **Owner:** product owner.
- **Decision:**
  - Accounts are for our reviewers only and live in our own database, so no paid service is needed and nothing changes when we move to AWS. Traveller accounts are a separate, later decision.
  - Invite-only. We create a link that works once, for 7 days, and the reviewer chooses their own password. A new link also resets a forgotten password.
  - Passwords are stored as scrypt hashes. Invite links and sessions are stored only as hashes. Sessions last 14 days.
  - Ten wrong passwords lock the account for 15 minutes. The error never says whether an email has an account.
  - Each answer is saved under the signed-in account, so nobody can answer as someone else.
  - The API never calls the routing engine. The drives to review are calculated on our computer and stored in `drives`.
- **Next:** [plans/hosting.md](plans/hosting.md).

## Accounts, roles, and adding places: 29 December 2026
- **Status:** the owner asked for sign-up with admin approval, changeable roles, and adding and editing places and routes. The details below are proposed. **Owner:** product owner.
- **Accounts:**
  - Anyone can ask for an account at `/create-account`. They can't sign in until an admin approves them.
  - Four roles, asked for by the owner. Every sign-up starts as a user.

    | Role | Can |
    |---|---|
    | User | Sign in. No access to our data |
    | Reviewer | Check, add and edit data |
    | Admin | Also approve, invite and block users and reviewers, and switch people between those two roles |
    | Superadmin | Also add, change and block admins. Exactly one account |

  - Only the superadmin can make someone an admin. The superadmin is set with `make superadmin`, never in the app, and the database refuses a second one.
  - Nobody can change their own account on the Team page.
  - The sign-in pages are always on. They used to disappear when `SAFARNAMA_REVIEW_ENABLED` was missing, so that setting was removed.
  - Declining a request deletes it. Blocking keeps the account and its answers.
  - No emails are sent. An admin tells people they are approved, and makes a link for a forgotten password.
  - Sign-up says when an email already has an account, as in the T14 design. At most 30 requests an hour are accepted.
  - Passwords need 12 characters, not the 8 in the design, because some accounts can change live data.
- **Places and drives:**
  - A reviewer can add a destination, attraction, region or drive, and edit a name, type or region. It goes live without a second approval, like reviews.
  - Each change is a new row in `data_changes` with who, how they know and when. Changes are applied again after `make data-load`.
  - Places are hidden, never deleted. A hidden mountain pass still gives its warning.
  - New regions always start as `unsupported`. Only the owner changes that.
  - Editing a name doesn't mark a place as checked. Adding one does, because the person states how they know.
- **Pictures:** decided separately, below.

## Pictures of places: 29 December 2026
- **Status:** accepted by the owner: the team uploads its own pictures, kept on Cloudinary now and Amazon S3 later. The details below are proposed. **Owner:** product owner.
- **Uploading:** reviewers and admins add pictures on a place's review page. They go live straight away, up to 8 for each place. The first is the main one.
- **Privacy:** the browser shrinks each photo to at most 2,000 pixels and makes a new JPEG, which leaves out hidden details such as where it was taken. The original is never sent.
- **Words:** each picture needs a short description, for people who can't see it.
- **Removing** deletes the file for good, after a question.
- **No photo:** the place keeps its drawing on cards.
- **No photographer credit is shown,** because the pictures are our own. Pictures from anyone else need permission and a credit first, which we can't record yet.
- **Moving to S3:** the database keeps only a file name, and only `pictures/store.py` knows about Cloudinary. S3 doesn't resize pictures, so we would need to store the small and large copies ourselves.

## Team review of travel data: 29 December 2026
- **Status:** accepted: the review page and one approval being enough. The other details are proposed. **Owner:** product owner.
- **Decision:**
  - An internal page, `/review`, lists destinations, attractions, drives and stops for our own team to confirm, correct or report.
  - One person's confirmation is enough. It is used straight away, with no second approval.
  - Each answer is a new row in `reviews` with a name, how they know, an optional link and a date. Nothing is overwritten. The newest answer counts, and blank fields leave earlier values alone.
  - Confirmed place details go into the live records and are applied again after every `make data-load`. A changed value is credited to "Checked by the Safarnama team"; an unchanged one keeps its original source. Reviewer names are never shown to travellers.
  - A stop reported as a problem is no longer suggested. A place reported as a problem loses its verified status but stays visible.
  - Google Maps links are refused as a source, because its terms don't allow copying its data.
- **For task 3:** use `drive_checks` for drive times and jeep warnings before the routing engine's own times.
- **Limits:** region `coverage_status` can't be changed here.

## Stops along a route: 29 December 2026
- **Status:** proposed, for owner review.
- **Decision:**
  - Stops come from the same OpenStreetMap file as the roads (ODbL, credit required). They live in their own `route_stops` table, and each load replaces them all. A load that looks incomplete is refused.
  - Names are required except for fuel, charging and rest areas. Attractions need a Wikipedia or Wikidata entry. Hostels are left out.
  - Viewpoints must be named after scenery or have a Wikidata entry. Many map "viewpoints" are private homes, some with a person's name and address. Any stop named after a house or street number is skipped. These rules reduce personal data but cannot catch every case.
  - Distance from the route is a straight line. It is only for searching and must never be shown as driving distance.
- **For task 3:** near the road does not mean easy to reach. In a test between Lahore and Islamabad, 14 of 60 nearby fuel stations and 10 of 21 rest areas added more than 10 minutes, often because they were on the other side of the motorway. Check the real detour with the routing engine before suggesting a stop.

## Data labels stay internal: 29 December 2026
- **Status:** accepted. **Owner:** product owner.
- **Decision:** travellers no longer see verification, freshness or coverage labels, or "not stated" messages. They see a short reminder to check roads and weather, estimates marked as estimates, safety warnings, and a "Sources" list. Fictional test data is still labelled. The API still returns the full details.
- **Replaces:** the Milestone 4 choice to show a verification status on every place, and "Records without a policy show as 'not assessed'" for traveller screens.

## Live travel times: 29 December 2026
- **Status:** accepted. **Owner:** product owner.
- **Decision:** fixed travel times are fine during development. Real users must get travel times based on current conditions.
- **Consequences:**
  - A journey stores its stops, not its travel times. Times are calculated again each time it is opened.
  - The live provider is not chosen. Google's Routes API is the leading option, but its [terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) don't allow its results alongside a non-Google map. Using it means switching the map too.
  - Google's distances and times must not be copied into our route report or used to adjust our own routing.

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
