# Hosting plan: Vercel first, AWS later

**Status:** Vercel first is accepted, and the owner is doing the deployment. Neon is a suggestion. **Checked:** 29 December 2026.

**Goal:** a reviewer can sign in and check our data from their own laptop.

## What goes where

| Part | Where | Notes |
|---|---|---|
| Web app | Vercel project 1, root `apps/web` | Runs as it is |
| API | Vercel project 2, root `apps/api` | Vercel [runs FastAPI](https://vercel.com/docs/frameworks/backend/fastapi) and [supports Python 3.13](https://vercel.com/docs/functions/runtimes/python) |
| Database | A hosted PostgreSQL with PostGIS | Vercel can't run our Docker database. [Neon](https://neon.com/docs/extensions/postgis) supports PostGIS, and its [free plan](https://neon.com/docs/introduction/plans) allows 1 GB. Ours is 22 MB |
| Routing engine (Valhalla) | Stays on our computer for now | It needs a server that is always on, with a disk. Vercel functions don't offer that |

Milestone 5 needs live routing for travellers' own trips, so the routing engine needs its own small server before travellers can plan online. That can be the first part we put on AWS.

## What is ready

- **The API runs from its own folder.** Vercel starts it from `apps/api/app.py`. A test checks that it needs nothing else from the repository.
- **The drives are stored in the database** by `make drives-load`, so the review page works without the routing engine. Run it again after a map update or after map points were corrected.
- **One command fills the hosted database:** `make copy-to-hosted`. It sets up the tables, copies our data and compares the counts. It refuses a database that already has places, reviewers or reviews.

This was rehearsed on 29 December 2026 against a separate throwaway database. It has not been run on Vercel or Neon.

## Steps for the owner

1. **Choose the Vercel plan.** Vercel's [terms](https://vercel.com/legal/terms) limit the free Hobby plan to personal or non-commercial use, so check whether Safarnama qualifies or needs Pro.
2. **Create the hosted database** (PostgreSQL 18 with PostGIS available) and copy its direct connection address.
3. **Fill it.** Have Docker running, then:

   ```bash
   make db-up db-migrate data-load stops-load drives-load
   read -rs HOSTED_DATABASE_URL && export HOSTED_DATABASE_URL   # paste the address, press Enter
   make copy-to-hosted
   ```

   A `pg_dump` warning about "circular foreign-key constraints" on `places` is expected.
4. **Create two Vercel projects** from this repository, with these settings. Enter them in Vercel, never in Git.

   | Project | Root directory | Setting | Value |
   |---|---|---|---|
   | API | `apps/api` | `SAFARNAMA_DATABASE_URL` | The hosted database address |
   | API | `apps/api` | `SAFARNAMA_REVIEW_ENABLED` | `true` |
   | API | `apps/api` | `SAFARNAMA_DATABASE_CONNECT_TIMEOUT_SECONDS` | `7`, to give a sleeping database time to wake |
   | API | `apps/api` | `SAFARNAMA_CLOUDINARY_URL` | Secret. See [Pictures](#pictures) |
   | Web | `apps/web` | `API_BASE_URL` | Address of the live API project |

5. **Check the API:** `/health/ready` on its address should say `"status":"ready"`.
6. **Make yourself the first admin,** in the same terminal as step 3. After that, approve or invite everyone else at `/review/team`:

   ```bash
   make reviewer-invite LOCAL_DATABASE_URL="$HOSTED_DATABASE_URL" WEB_URL=https://your-web-address EMAIL=... NAME="..." ROLE=admin
   ```

## Pictures

Photos are kept on Cloudinary. Its [free plan](https://cloudinary.com/pricing) has a monthly limit. Check that its terms fit Safarnama.

1. Create a Cloudinary account.
2. In its dashboard, find the API keys and copy the address that looks like `cloudinary://key:secret@cloud`. It is a password: never put it in Git or a message.
3. On your computer, add it to `.env` in the main folder as `SAFARNAMA_CLOUDINARY_URL=...`, without quotes, and restart `make dev-api`.
4. On Vercel, add the same setting to the API project.

Local and hosted copies can share one account. Then removing a picture in one also deletes the file the other uses, so once you are online, change pictures only there.

## Before inviting anyone

- [ ] Sign in, save an answer and see it on the public page
- [ ] Turn on database backups. The free Neon plan keeps only 6 hours of history
- [ ] Enter reviews only online from then on, so there is one true copy

## Later updates

When new code changes the database, update the hosted one before the new code goes live:

```bash
cd apps/api && SAFARNAMA_DATABASE_URL="$HOSTED_DATABASE_URL" uv run alembic upgrade head
```

- **New places or map data:** `make data-load` and `make stops-load` still refuse a hosted database. We need a safe way to update it once reviewers are working there.

## Moving to AWS later

Copy the database and run the same web app and API there. Accounts and reviews move with the database, and nothing in our code depends on Vercel.
