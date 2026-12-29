# Safarnama: product foundation

- **Last updated:** 29 December 2026
- **Owner:** product owner
- **Purpose:** the reference for what we are building and why. Check every milestone against it.

Sections 1 to 6 are the product owner's vision. Sections 7 to 10 cover the current state, the evidence and the plan. The owner approved the Milestone 5 scope, first route and tools on 29 December 2026. Milestones 6 and later are still proposals.

## 1. The promise

> Tell us where you want to go, how you want to travel, and what you want to spend. We'll turn that into a beautiful, practical, and interactive travel experience.

Safarnama makes road trip planning easy, intuitive and visually beautiful. A traveller gives a few basic requirements and gets a complete, interactive travel plan, without researching routes, stops, stays and destinations across several platforms.

It is more than a route calculator or a hotel recommendation platform. It helps people plan, experience and eventually preserve their journeys. The first version should solve the planning problem exceptionally well.

## 2. Principles

- **Simplicity first.** Planning never feels overwhelming. No long forms, unnecessary inputs or piles of options.
- **Map first.** The map is the centre of the experience, not an extra feature on a separate page.
- **Beautiful.** It feels like a polished consumer travel product, not an admin dashboard.
- **Practical.** Suggestions fit the actual route, travel preferences and budget.
- **Progressive.** People see information when they need it, not all at once.
- **Consistent.** One design language across every screen.
- **Ready to grow.** Keep journey documentation and sharing in mind, without building them early.
- **Honest.** Travel facts come from a named source. Missing facts are left out rather than guessed, safety warnings are always shown, and estimates are never presented as quotes. (An existing project rule, in [`CLAUDE.md`](../CLAUDE.md).)

## 3. The core journey

### Step 1: Travel requirements

A simple, conversational flow collects:

- **Companions:** how many people are travelling.
- **Transport:** own car, rental car, or local/public transport.
- **Start:** where the journey begins.
- **Destination:** where they want to go.
- **Style:** travel direct, or explore along the way.

### Step 2: Stops

**Short breaks** are always suggested, based on the route and travel time:

- restaurants and food stops
- fuel stations, and charging stations where relevant
- scenic viewpoints
- rest areas
- popular attractions along the route

**Overnight and multi-day stops** let someone spend time in a place on the way. For example, a traveller going from Lahore to Islamabad might spend a day in another city. They can:

- add an intermediate destination
- choose how many days to stay
- explore accommodation
- discover attractions and activities there

These stops are part of the journey itself, not a separate list of recommendations.

### Step 3: Budget

An approximate budget shapes transport, accommodation, food, activities and other expected costs. The plan should be realistic and respect the budget. Expensive options are not shown to someone with a limited budget unless they ask for alternatives.

## 4. The journey on a map

This is where Safarnama should stand out: the familiarity of Google Maps combined with a modern travel discovery platform.

Start → intermediate destination → overnight stay → attractions → final destination

The map shows the starting point, the complete route, intermediate destinations, suggested short breaks, overnight accommodation and the final destination. Selecting a stop shows its details in an elegant panel.

### The map and the itinerary work as one

This interaction should become one of the product's defining characteristics.

- Clicking an overnight stop on the map shows its accommodation and activities in the itinerary panel.
- Selecting a stop, stay or activity in the itinerary highlights it on the map and brings it into view.
- Changing the journey in one place updates the other straight away.

There is only ever one selected stop, shared by both. Neither view keeps its own copy of the journey.

At any point, people should understand where they will stay, what they can explore, and how the journey continues.

| For each accommodation, eventually | For each destination |
|---|---|
| Name and images | Popular places to visit |
| Estimated price | Restaurants and food spots |
| Ratings and reviews, where available | Activities and experiences |
| Location on the map | Estimated costs |
| Relevant amenities | Images and useful information |
| Distance from nearby attractions | |

## 5. Future direction: journeys as memories

Eventually, travellers can:

- upload pictures and attach them to specific stops
- build a visual timeline of the trip
- save the complete journey as a travel memory
- share it with friends, or publish it for others to discover

Other people can explore published journeys and use them as inspiration for their own trips.

**None of this is built until core planning is properly established.** For now, giving every stop a stable ID is enough preparation.

## 6. How we work

- Check each milestone against this vision before starting it.
- Preserve features that already work.
- Add a feature, dependency or architectural change only when it has a clear purpose.

## 7. Where we are (29 December 2026)

| Part of the vision | Status |
|---|---|
| Destinations and attractions | Partial: 39 unverified places in three northern regions. No photos, seasons or visit times |
| Sources and honesty about gaps | Done |
| Question flow | Missing |
| Route and interactive map | Missing |
| Short breaks | Missing |
| Overnight stops in the journey | Missing |
| Budget | Missing, with no cost data |
| Accommodation | Missing |
| Saving and sharing | Missing |

**User experience.** The current screens are clear but feel like a catalogue. The home page opens with filters rather than "Where are you going?", detail pages lead nowhere, and there are no maps or photos.

**Architecture.** The current stack can support the vision without a rewrite. PostGIS handles location queries, and destinations and attractions share one `places` table, so either can be a stop. Routing, stops along a route and the journey itself still have to be added.

## 8. Evidence so far

Tested on 29 December 2026 with OpenStreetMap data and the public OSRM demo router.

| Route | Distance | Estimated drive |
|---|---|---|
| Lahore to Islamabad | 291 km | 3.9 h |
| Islamabad to Naran | 252 km | 3.1 h |
| Islamabad to Karimabad | 574 km | 7.0 h |
| Islamabad to Skardu | 643 km | 8.0 h |

These figures are feasibility results, **not travel advice**. Drive times look optimistic for mountain roads and have not been checked by local drivers.

| Named places within about 3 km of the route | Lahore to Islamabad | Islamabad to Karimabad |
|---|---|---|
| Fuel | 255 | 64 |
| Restaurants | 415 | 216 |
| Places to stay | 276 | 268 |
| Places to stay with a phone number or website | 39 | 36 |
| Viewpoints | 28 | 24 |
| EV charging | 0 | 0 |

What this tells us:

- Routes and short breaks are feasible with open data.
- The router does not warn about seasonal closures. Its Karimabad route appears to cross Babusar Pass, so we need our own warnings.
- Accommodation is the hardest part. We have no source yet for prices, photos or ratings.
- Public transport has no timetable source yet.

## 9. Roadmap

| Milestone | Outcome | Status |
|---|---|---|
| 5. See your journey | Enter a start and destination, see the road trip on a map, and shape it with stops | Approved |
| 6. Plan your days and budget | Traveller count, budget, and a day-by-day plan | Proposed |
| 7. Stay and save | Richer accommodation, saved trips and accounts | Proposed |
| Later | Photos, timelines and public journeys | Proposed |

### Milestone 5 scope

1. A short question flow: from, to, transport, and direct or exploring.
2. A full-screen map with the route, distance and drive time, linked both ways to an itinerary panel. On phones, the panel slides up from the bottom.
3. Suggested breaks spaced along the drive.
4. Intermediate destinations with a number of nights, included in the route.
5. Add, remove and reorder stops, with the route updating each time.
6. A warning when a route crosses a mountain pass whose access is not confirmed.
7. A link that reopens the same journey without an account.

Traveller count and budget are part of Step 1 and Step 3 of the vision. They move to Milestone 6, when the answers will change the plan.

**Transport in Milestone 5:** own car works fully. Rental uses the same route without a hire price. Public transport is shown as not available yet.

### Milestone 5 technical changes

- **Routing:** Valhalla, an open-source routing engine, run locally behind a replaceable adapter.
- **Map:** MapLibre with OpenFreeMap. Check how it draws disputed borders before launch.
- **Stops:** OpenStreetMap towns, fuel, food, stays and viewpoints in their own table, with source credit.
- **API:** one endpoint that turns a journey into a route, stops and warnings.
- **Not needed yet:** accounts, AI, Redis or paid services.

### Milestone 5 tasks

1. **Routing:** engine, adapter, and tests for unknown or failed routes. See the [routing plan](plans/M5-1-routing.md).
2. **Stop data:** import, quality checks and a search for stops near a route.
3. **Journey API:** route legs, break suggestions and pass warnings.
4. **Map screen:** route, markers and the itinerary panel, with selection linked both ways from the start. In Milestone 5 an overnight stop shows our attractions and nearby named places to stay, without prices, photos or ratings. The owner reviews a working map here.
5. **Question flow:** becomes the home page. The current list moves to "Explore".
6. **Editing:** stops, nights, order and the shareable link.
7. **Connect Explore:** an "Add to my journey" button and calmer data labels.
8. **Quality:** browser and accessibility tests, automatic GitHub checks back on, and 10 to 20 drive times reviewed by local drivers.

## 10. Decisions still open

| Decision | Recommendation |
|---|---|
| Where will hotel prices, photos and ratings come from? | Decide before Milestone 7. Google is an option, but its [content rules](https://developers.google.com/maps/documentation/places/web-service/policies) limit storage |
| Where will cost data come from? | Decide before Milestone 6 |

## Related documents

- Product requirements, planning logic and architecture: documents 04, 05 and 06 in this folder.
- Accepted decisions: [`DECISIONS.md`](DECISIONS.md)
- Other open questions: [`OPEN_QUESTIONS.md`](OPEN_QUESTIONS.md)
