# Milestone 5, task 1: routing

- **Status:** approved by the owner on 29 December 2026.
- **Date:** 29 December 2026
- **Parent:** [product foundation](../00_Product_Foundation.md), section 9

## Goal

Given an ordered list of points, return the real driving route between them: the line on the road, distance and drive time for each leg. When a leg can't be worked out, say so and never guess.

This task has no screens. It ends with a route report you can read, and the building block that the journey API (task 3) and map (task 4) use.

**Not included:** break suggestions, pass warnings, the public API endpoint, the map, public transport, and avoiding closed roads.

## What we checked

| Question | Finding |
|---|---|
| Does the map data cover the whole route? | Yes. Geofabrik's Pakistan file covers Lahore, Islamabad, Naran, Karimabad, Khunjerab Pass, Gilgit and Skardu |
| How big is it? | 160 MB, refreshed daily |
| Is there a ready-made Valhalla image? | Yes, `valhalla-scripted` 3.9.3, for Intel and Apple computers |
| Licences? | Valhalla: MIT. OpenStreetMap data: ODbL, which requires visible credit |

## Rules

1. **Straight-line distance is never shown as driving distance.** It is used only to check how far a point is from the nearest road.
2. **Every leg is either resolved or unresolved with a reason.** One failed leg does not hide the others.
3. **Totals appear only when every leg is resolved.** A partial sum would look like the full trip.
4. **Every route says where it came from:** engine, version, map data date and when it was calculated.
5. **Drive times are estimates.** They ignore traffic, weather, closures and breaks. They stay unverified until local drivers check them.

## Design

```
journey code (task 3)
      │  ordered points
      ▼
routing service        our rules: legs, totals, reasons
      │  one leg at a time
      ▼
RouteProvider          a small interface
      │
      ▼
Valhalla adapter  ───► Valhalla in Docker (local)
```

**One request per leg.** This keeps failures separate and means that editing one stop recalculates only the legs it touches.

### Result

| Item | Contents |
|---|---|
| Resolved leg | distance in metres, duration in seconds, route line |
| Unresolved leg | a reason (below) |
| Route | legs in order, total distance and duration (or none), provenance |

| Reason | Meaning |
|---|---|
| `no_road_nearby` | The point is too far from a drivable road |
| `no_route` | No drivable connection between the points |
| `routing_unavailable` | The engine is down, slow or returned something unusable |

### Why `no_road_nearby` matters

Valhalla looks up to 35 km away for a road by default. It could answer for a remote lake with a route that stops far short of it, and look correct. We will compare where the route really starts and ends with the points requested, and reject the leg if the gap is over a limit. The proposed limit is **1 km**, set in configuration and checked against our 39 places.

### Settings

| Setting | Default |
|---|---|
| `SAFARNAMA_ROUTING_URL` | not set: legs return `routing_unavailable` |
| `SAFARNAMA_ROUTING_TIMEOUT_SECONDS` | 5 |
| `SAFARNAMA_ROUTING_MAX_ROAD_GAP_METERS` | 1000 |

Requests are retried once on a connection failure, never on a "no route" answer.

## Steps

### Step 1: run Valhalla locally
- Add a `valhalla` service to `compose.yaml`, fixed to version 3.9.3 and reachable only from this computer. It is optional, so existing commands don't start it.
- Add `make routing-setup` (download the map file, verify its checksum, build the road network) and `make routing-up`.
- Record the map file's date and checksum. The file itself stays out of Git.
- Build with administrative borders, so Valhalla knows Pakistan drives on the left.

**Done when:** a new developer can get a Lahore to Islamabad route by following the README.

### Step 2: routing rules
- Types for points, legs, routes and reasons. Coordinates are validated.
- The service that splits points into legs, combines results and calculates totals.
- Tests use a fake provider, so they need no engine.

**Done when:** rules 1 to 4 each have a test.

### Step 3: Valhalla adapter
- Send the request, read the response, convert units and decode the route line.
- Turn each kind of failure into one of the three reasons. Log the detail without exposing it to users.
- Move `httpx` from a development to a normal dependency. No other new packages.

**Done when:** recorded real responses, timeouts, broken responses and a stopped engine all give the right result.

### Step 4: route report
- `make route-report` calculates a fixed list of sample legs and prints a table: distance, time, road gap and any reason.
- The list covers the first route, each destination to its attractions, and points that should fail.
- The table has an empty column for local drivers to fill in.

**Done when:** you have the report and we have reviewed anything surprising.

## Tests

| Case | Expected |
|---|---|
| Lahore to Islamabad | Resolved, with a sensible line and distance |
| Lahore, Islamabad, Naran, Karimabad | Three legs, totals equal the sum of the legs |
| One failed leg out of three | Two resolved, one reason, no totals |
| Point in the sea or far from a road | `no_road_nearby` |
| Two places with no road between them | `no_route` |
| Engine stopped, slow or returning nonsense | `routing_unavailable`, no crash |
| Fewer than two points, or invalid coordinates | Rejected with a clear message |
| Same point twice in a row | Rejected with a clear message |

Rule and adapter tests run in the normal test suite. Tests against the real engine carry a `routing` label and run locally, because GitHub checks won't have the map file.

## What we learned while building

- **The road network must live in a Docker volume.** Building it in a folder shared with macOS crashed Valhalla 3.9.3 every time. The same build works in a Docker volume.
- **Valhalla starts even on a broken road network.** The health check therefore asks for a real route from Lahore to Islamabad.
- **Extra downloads are switched off.** The container would otherwise fetch a default speeds file and time zones when it starts.
- **Different engines choose different roads.** Lahore to Islamabad is 390 km here, using toll and highway sections. The feasibility test found 291 km.
- **Mountain times are far too optimistic.** Naran to Babusar Pass averages about 90 km/h. The owner accepts fixed times during development. Real users need live times (see the decision log).

## Risks

| Risk | What we do |
|---|---|
| Mountain drive times are too optimistic | Label them as estimates. Local drivers review 10 to 20 legs before launch |
| A route uses a pass that is closed | Task 3 adds warnings where a route passes Babusar or Khunjerab, both already in our data. Valhalla can also avoid given places once we have dated closure information |
| OpenStreetMap is missing a road or has it wrong | The leg shows as unresolved, or stands out in the report. We can correct OpenStreetMap |
| Many attractions have no drivable road | Expected, for example where the last stretch is a jeep track or walk. Report the number, then decide how to show it |
| Results change when the map file is updated | Update on purpose, then compare the route report before and after |

The earlier feasibility figures came from a different engine using the same map data. They are a rough comparison, not proof that either is right.

## Before we start

1. Merge Milestone 4 into `main`, then create `feat/m5-routing`.
2. Approve two downloads to your computer: the Pakistan map file (`pakistan-latest.osm.pbf`, 160 MB, from Geofabrik) and the Valhalla 3.9.3 Docker image (from GitHub's container registry, size not checked).
