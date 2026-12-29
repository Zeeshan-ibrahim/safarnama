# Hosting plan: Vercel first, AWS later

**Status:** proposed, for owner review. **Checked:** 29 December 2026.

**Goal:** a reviewer can sign in and check our data from their own laptop.

## What goes where

| Part | Where | Notes |
|---|---|---|
| Web app | Vercel project 1, root `apps/web` | Works as it is |
| API | Vercel project 2, root `apps/api` | Vercel [runs FastAPI](https://vercel.com/docs/frameworks/backend/fastapi) and [supports Python 3.13](https://vercel.com/docs/functions/runtimes/python) |
| Database | A hosted PostgreSQL with PostGIS | Vercel can't run our Docker database. [Neon](https://neon.com/docs/extensions/postgis) supports PostGIS, and its [free plan](https://neon.com/docs/introduction/plans) allows 1 GB. Ours is 22 MB |
| Routing engine (Valhalla) | Stays on our computer for now | It needs a server that is always on, with a disk. Vercel functions don't offer that |

## What we need to build first

1. **Store the drives in the database.** Calculate the 34 drives on our computer and save their distance, time and route line. The review page then works online without the routing engine. Without this, the Stops tab won't work online and drives show no computer estimate.
2. **Make the API self-contained.** It reads two files from outside `apps/api`: `config/freshness_policies.yaml` and `data/routing/report.yaml`. Vercel's docs don't say whether a project can read files outside its root, so move or package them.
3. **Tell Vercel where the API starts:** `safarnama_api.main:app`, in `apps/api/pyproject.toml`.
4. **A safe way to fill the hosted database.** Our load commands refuse anything but a local database, on purpose. Copy the local database once, before reviewers start.

Milestone 5 needs live routing for travellers' own trips, so the routing engine needs its own small server before travellers can plan online. That can be the first part we put on AWS.

## What the owner does

- Choose the Vercel plan. Vercel's [terms](https://vercel.com/legal/terms) limit the free Hobby plan to personal or non-commercial use, so check whether Safarnama qualifies or needs Pro.
- Create the Vercel projects and the hosted database.
- Enter the settings in Vercel, never in Git:

| Project | Setting | Value |
|---|---|---|
| API | `SAFARNAMA_DATABASE_URL` | From the database provider |
| API | `SAFARNAMA_REVIEW_ENABLED` | `true` |
| Web | `API_BASE_URL` | Address of the API project |

- Apply the migrations and invite the reviewer, using the hosted database's address.

## Before inviting anyone

- [ ] Sign in, save an answer and see it on the public page
- [ ] Turn on database backups. The free Neon plan keeps only 6 hours of history
- [ ] Reviews are entered online only from then on, so there is one true copy

## Moving to AWS later

Copy the database and run the same web app and API there. Accounts and reviews move with the database, and nothing in our code depends on Vercel.
