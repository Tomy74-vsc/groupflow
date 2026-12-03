#!/usr/bin/env bash
# Run only on the fresh, disposable GroupFlow CI database (after migrations).
set -euo pipefail
database=supabase_db_groupflow-gf02
fixture_password=$(node -p "require('node:crypto').randomUUID()")
fixture_id=$(node -p "require('node:crypto').randomUUID()")
query() {
  docker exec -i -u postgres "$database" psql -X -q -v ON_ERROR_STOP=1 postgres
}
# One transaction. A collision aborts before the cleanup handler is installed.
query <<SQL
BEGIN;
CREATE ROLE gf11_fixture LOGIN IN ROLE groupflow_intake PASSWORD '${fixture_password}';
INSERT INTO public.tenants(id, slug, name) VALUES ('${fixture_id}', 'moss-and-millet', 'Fixture dining room');
COMMIT;
SQL
pid=
cleanup() {
  if [[ -n "$pid" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  query <<SQL
DELETE FROM public.tenants WHERE id = '${fixture_id}';
DROP ROLE gf11_fixture;
SQL
}
trap cleanup EXIT
INQUIRY_DATABASE_URL="postgres://gf11_fixture:${fixture_password}@127.0.0.1:54322/postgres" \
INQUIRY_SLUG=moss-and-millet INQUIRY_HOSTNAME=fixture.invalid \
INQUIRY_SITE_KEY=fixture INQUIRY_SECRET=fixture NEXT_TELEMETRY_DISABLED=1 \
NODE_OPTIONS=--require=./tests/integration/inquiry-verifier.cjs \
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3105 >/dev/null 2>&1 &
pid=$!
curl --fail --silent --show-error --retry-connrefused --retry 6 --retry-max-time 30 \
  --output /dev/null http://127.0.0.1:3105/r/moss-and-millet
kill -0 "$pid"
node tests/browser/inquiry.mjs
