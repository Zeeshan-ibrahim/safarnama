# Local development commands. Everything here targets the local machine only.
.DEFAULT_GOAL := help
API := apps/api
LOCAL_DATABASE_URL ?= postgresql://safarnama:safarnama_dev@127.0.0.1:5433/safarnama

DATA_FILES ?= ../../data/fixtures/synthetic/*.yaml ../../data/curated/staging/*.yaml

# Written by `make routing-setup`: the date of the map data in use.
-include .routing/map.env
WEB_URL ?= http://localhost:3000
LOCAL_ROUTING_URL ?= http://127.0.0.1:8002
ROUTING_ENV = SAFARNAMA_ROUTING_URL=$(LOCAL_ROUTING_URL) $(if $(ROUTING_MAP_DATE),SAFARNAMA_ROUTING_MAP_DATE=$(ROUTING_MAP_DATE))

.PHONY: help setup db-up db-down db-reset db-migrate data-validate data-verify data-load routing-setup routing-up routing-down route-report stops-load stops-report drives-load copy-to-hosted superadmin reviewer-list reviewer-invite reviewer-disable review-backup dev-api dev-web lint format typecheck test test-integration test-routing check

help: ## List available commands
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*## "}{printf "  %-18s %s\n", $$1, $$2}'

setup: ## Install web and API dependencies from lockfiles
	pnpm install --frozen-lockfile
	cd $(API) && uv sync --locked

db-up: ## Start local PostGIS (Docker) and wait until healthy
	docker compose up -d --wait db

db-down: ## Stop local PostGIS (keeps data)
	docker compose stop db

db-reset: ## DESTRUCTIVE: delete the local database, including team reviews (run review-backup first)
	docker compose rm -sf db
	docker volume rm safarnama_pgdata

db-migrate: ## Apply Alembic migrations to the local database
	cd $(API) && SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run alembic upgrade head

data-validate: ## Validate import files and print the data-quality report
	cd $(API) && uv run safarnama-data validate $(DATA_FILES)

data-verify: ## Re-check real places' names/coordinates against Wikidata (network)
	cd $(API) && uv run safarnama-data verify-wikidata ../../data/curated/staging/*.yaml

data-load: ## Validate, then load import files into the local database
	cd $(API) && uv run safarnama-data load --database-url $(LOCAL_DATABASE_URL) $(DATA_FILES)

routing-setup: ## Download the Pakistan map and build the local road network (Docker)
	./scripts/routing-download.sh
	docker compose --profile routing up -d --wait --force-recreate valhalla

routing-up: ## Start the local routing engine
	docker compose --profile routing up -d --wait valhalla

routing-down: ## Stop the local routing engine (keeps the road network)
	docker compose --profile routing stop valhalla

route-report: ## Calculate the sample drives and write docs/reports/route-report.md
	mkdir -p docs/reports
	cd $(API) && $(ROUTING_ENV) uv run safarnama-route-report --config ../../data/routing/report.yaml --output ../../docs/reports/route-report.md ../../data/curated/staging/*.yaml

stops-load: ## Import fuel, food, stays and other stops into the local database
	@test -n "$(ROUTING_MAP_DATE)" || (echo "no map file yet: run make routing-setup" && exit 1)
	cd $(API) && uv run safarnama-stops load --map ../../.routing/pakistan.osm.pbf --map-date $(ROUTING_MAP_DATE) --database-url $(LOCAL_DATABASE_URL)

stops-report: ## Write docs/reports/stops-report.md (needs the routing engine)
	mkdir -p docs/reports
	cd $(API) && $(ROUTING_ENV) uv run safarnama-stops report --config ../../data/routing/report.yaml --output ../../docs/reports/stops-report.md --database-url $(LOCAL_DATABASE_URL) ../../data/curated/staging/*.yaml

drives-load: ## Calculate the drives our team checks and store them (needs the routing engine)
	cd $(API) && $(ROUTING_ENV) SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run safarnama-drives --config ../../data/routing/report.yaml

copy-to-hosted: ## Copy local data into an empty hosted database (set HOSTED_DATABASE_URL first)
	./scripts/copy-to-hosted.sh

superadmin: ## Make the one superadmin, or reset their password: make superadmin EMAIL=... NAME="..." [REPLACE=1]
	@cd $(API) && SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run safarnama-reviewers superadmin --email "$(EMAIL)" --name "$(NAME)" --web-url $(WEB_URL) $(if $(REPLACE),--replace)

reviewer-list: ## List accounts, with their roles
	@cd $(API) && SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run safarnama-reviewers list

reviewer-invite: ## Invite someone or reset their password: make reviewer-invite EMAIL=... NAME="..." [ROLE=admin]
	@cd $(API) && SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run safarnama-reviewers invite --email "$(EMAIL)" --name "$(NAME)" --web-url $(WEB_URL) $(if $(ROLE),--role $(ROLE))

reviewer-disable: ## Block an account: make reviewer-disable EMAIL=...
	@cd $(API) && SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run safarnama-reviewers disable --email "$(EMAIL)"

review-backup: ## Save the team's reviews, added places, accounts and trips to .backups/ (they exist only in your local database)
	mkdir -p .backups
	docker compose exec -T db sh -c 'pg_dump -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" --data-only -t reviewers -t reviews -t data_changes -t place_pictures -t trips' > .backups/reviews-$$(date +%Y%m%d-%H%M%S).sql
	@ls -t .backups | head -1

dev-api: ## Run the API with reload on http://127.0.0.1:8000
	@# The Cloudinary address is a secret, so it is read from the environment or .env, never shown.
	@export SAFARNAMA_CLOUDINARY_URL="$${SAFARNAMA_CLOUDINARY_URL:-$$(sed -n 's/^SAFARNAMA_CLOUDINARY_URL=//p' .env 2>/dev/null)}"; \
	cd $(API) && $(ROUTING_ENV) SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run uvicorn safarnama_api.main:app --reload --host 127.0.0.1 --port 8000

dev-web: ## Run the web app on http://localhost:3000
	pnpm dev

lint: ## Lint web (ESLint) and API (Ruff)
	pnpm lint
	cd $(API) && uv run ruff check .

format: ## Format web (Prettier) and API (Ruff)
	pnpm format
	cd $(API) && uv run ruff format .

typecheck: ## Type-check web (tsc) and API (mypy)
	pnpm typecheck
	cd $(API) && uv run mypy

test: ## Unit tests (no database needed)
	pnpm test
	cd $(API) && uv run pytest

test-integration: ## API tests against local PostGIS (run `make db-up` first)
	cd $(API) && SAFARNAMA_DATABASE_URL=$(LOCAL_DATABASE_URL) uv run pytest -m integration

test-routing: ## Tests against the local routing engine (run `make routing-up` first)
	cd $(API) && $(ROUTING_ENV) uv run pytest -m routing

check: ## Everything CI runs, except integration tests and the build
	pnpm format:check
	cd $(API) && uv run ruff format --check .
	$(MAKE) lint typecheck test
