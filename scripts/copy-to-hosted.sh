#!/usr/bin/env bash
# Copies the local data into an empty hosted database, once.
# Reads the address from HOSTED_DATABASE_URL, so it doesn't end up in a file or a command.
set -euo pipefail

cd "$(dirname "$0")/.."
: "${HOSTED_DATABASE_URL:?Set HOSTED_DATABASE_URL to the hosted database address first}"
export HOSTED_DATABASE_URL

hosted() { docker compose exec -T -e HOSTED_DATABASE_URL db sh -c 'psql "$HOSTED_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"' sh "$@"; }
local_db() { docker compose exec -T db sh -c '"$0" -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' "$@"; }

echo "setting up the tables"
(cd apps/api && SAFARNAMA_DATABASE_URL="$HOSTED_DATABASE_URL" uv run alembic upgrade head)

used=$(hosted -At -c "SELECT (SELECT count(*) FROM places) + (SELECT count(*) FROM reviewers) + (SELECT count(*) FROM reviews)")
if [[ $used != 0 ]]; then
  echo "nothing copied: the hosted database already has data" >&2
  exit 1
fi

# Sign-in sessions are left out, so everyone signs in again.
tables=(import_batches data_sources regions tags places place_tags seasonal_windows route_stops drives reviewers reviews data_changes place_pictures trips)
echo "copying ${#tables[@]} tables"
local_db pg_dump --data-only --no-owner --no-privileges "${tables[@]/#/--table=public.}" |
  hosted --single-transaction -o /dev/null

for table in "${tables[@]}"; do
  here=$(local_db psql -At -c "SELECT count(*) FROM $table")
  there=$(hosted -At -c "SELECT count(*) FROM $table")
  echo "  $table: $there"
  [[ $here == "$there" ]] || { echo "count differs for $table: $here here" >&2; exit 1; }
done
echo "done"
