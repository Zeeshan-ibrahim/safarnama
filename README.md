# Safarnama

A trip planner for domestic travel in Pakistan, built planning-first. Product and architecture documents are in [`docs/`](docs/). Project rules are in [`CLAUDE.md`](CLAUDE.md).

**Status:** Milestone 5 (see your journey), in progress. Once signed in, you can plan a journey and see it on a map with its itinerary; this needs `make routing-up`. Make your own account with `make superadmin`. `/explore` lists the places we know. You can change its stops and share it by link.

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js + TypeScript + Tailwind frontend (pnpm) |
| `apps/api` | FastAPI backend, Python 3.13 (uv) |
| `compose.yaml` | Local PostgreSQL + PostGIS for development only |
| `.github/workflows/ci.yml` | Lint, type-check, test and build. Started by hand from the Actions tab |

## Prerequisites

- Node 24 (see `.nvmrc`), with pnpm via corepack: `corepack enable pnpm`
- [uv](https://docs.astral.sh/uv/). It installs Python 3.13 itself if needed.
- Docker, for the local database

## Setup

```bash
cp .env.example .env     # local placeholders only, never real credentials
make setup               # install web + API dependencies from lockfiles
make db-up               # start local PostGIS on 127.0.0.1:5433
```

## Commands

| Command | Does |
|---|---|
| `make dev-api` | API on http://127.0.0.1:8000 (`/health`, `/health/ready`, `/docs`) |
| `make superadmin EMAIL=... NAME="..."` | Print a one-time link for the one superadmin, or reset their password. `REPLACE=1` hands the role to someone else. Add `WEB_URL=...` if the web app isn't on port 3000 |
| `make reviewer-list` | List accounts and their roles |
| `make reviewer-invite EMAIL=... NAME="..."` | Print a one-time link to join, or to reset a password. `ROLE=` can be `user`, `reviewer` or `admin` |
| `make reviewer-disable EMAIL=...` | Block an account |
| `make review-backup` | Save review answers and reviewer accounts to `.backups/` (not in Git) |
| `make dev-web` | Web on http://localhost:3000 |
| `make lint` / `make format` / `make typecheck` | ESLint + Ruff / Prettier + Ruff / tsc + mypy |
| `make test` | Unit tests (no database needed) |
| `make test-integration` | API tests against local PostGIS (needs `make db-up`) |
| `make test-routing` | Tests against the local routing engine (needs `make routing-up`) |
| `make check` | All non-integration CI checks |
| `make db-down` | Stop the database and keep its data |
| `make db-reset` | **Destructive:** delete the local database volume |

`make help` lists all commands.

## See the app

With Docker running, load the data once:

```bash
make db-up db-migrate data-load
```

Then run `make dev-api` and `make dev-web` in two terminals and open http://localhost:3000.

## Routing

Drive times and distances come from [Valhalla](https://github.com/valhalla/valhalla), running locally with OpenStreetMap data (© OpenStreetMap contributors, ODbL).

```bash
make routing-setup   # first time, or to update the map: 160 MB map, 700 MB image, 1 to 2 minutes to build
make routing-up      # start it again later
make route-report    # write docs/reports/route-report.md
make stops-load      # load fuel, food, stays and other stops from the same map file (needs make db-up db-migrate)
make drives-load     # store the drives our team checks (needs make data-load)
make stops-report    # write docs/reports/stops-report.md
```

To get one route, Lahore to Islamabad:

```bash
curl -s http://127.0.0.1:8002/route -d '{"locations":[{"lat":31.549722,"lon":74.343611},{"lat":33.698889,"lon":73.036944}],"costing":"auto","directions_type":"none"}'
```

Drive times are estimates. They ignore traffic, weather, closures and breaks, and nobody has checked them locally.

## Discovery endpoints

These read from the local database, so load it first with `make db-up db-migrate data-load`.

| Endpoint | Returns |
|---|---|
| `GET /regions` | Regions with coverage status and destination count |
| `GET /tags` | Interest tags in use (none on real data until the tag list is agreed) |
| `GET /destinations` | Destinations filtered by `q`, `region`, `tag` (repeatable, matches any) and `month`, with `limit` and `offset` |
| `GET /places/search` | Places and towns by name, for the start and destination fields. `/places/lookup` and `POST /places/nearest` go with it |
| `POST /journeys/suggest` | Overnight stops for a start, a destination and a travel style. Needs `make routing-up` |
| `POST /journeys/add` | A journey with one more stop, where it adds the least driving. Needs `make routing-up` |
| `POST /journeys/plan` | Route, suggested breaks and warnings for a journey. Needs `make routing-up` |
| `/review/*` | Internal: team checks. Everything except signing up and in needs an account with the right role |
| `GET /destinations/{slug}` | One destination with its attractions, sources and freshness |

- `month` leaves out destinations stated to be out of season. Destinations with no season data are kept and marked `not_stated`.
- `null` means no source states the value.
- Fictional fixture records are hidden. To see them, run `SAFARNAMA_INCLUDE_SYNTHETIC_DATA=true make dev-api`.

## Health endpoints

- `GET /health`: liveness check. Always returns 200 if the process is up.
- `GET /health/ready`: returns 200 when the database is reachable and PostGIS is installed, otherwise 503 with an error code. Connection details are never included.

## Safety

Use local and synthetic data only. Nothing in this repo connects to production, cloud or paid services. Never commit `.env` or real credentials.
