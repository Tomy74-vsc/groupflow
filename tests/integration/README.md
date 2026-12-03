## Local invitation and recovery check

Use a disposable checkout with Docker, Node 24, pnpm 11.25.0, Google Chrome and the Supabase CLI 3.5.0 on PATH. Start with an unused local GroupFlow database and ports 3000, 54321–54324 available. From the repository root run:

```sh
pnpm install --frozen-lockfile
supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >/dev/null 2>&1
node tests/integration/local-auth.mjs
```

The check starts Next on loopback, creates synthetic accounts, reads only local Mailpit messages and prints stage results. For manual use, set these placeholders in the local ignored `.env.local` with the corresponding keys from the disposable local stack:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<local-publishable-key>
SUPABASE_SECRET_KEY=<local-server-only-secret-key>
```

Keep the secret key in the server environment. Open the app at `http://localhost:3000` to match `auth.site_url` in `supabase/config.toml` and the links delivered to Mailpit. The automated check obtains the local keys in memory.

### GF-05 local inquiry fixture

Use a disposable local database with the migrations applied. The private intake schema stays outside the Data API. For this test create a local login with membership only in the `groupflow_intake` role and an active synthetic tenant with slug `moss-and-millet`. Use its loopback connection string for `INQUIRY_DATABASE_URL`. Run the existing SQL suite with `supabase test db`. The intake SQL test rolls back its fixtures.

After `pnpm build`, launch a server from the repository root with the test login URL already exported:

```sh
INQUIRY_SLUG=moss-and-millet INQUIRY_HOSTNAME=fixture.invalid \
INQUIRY_SITE_KEY=fixture INQUIRY_SECRET=fixture \
NODE_OPTIONS="--require=./tests/integration/inquiry-verifier.cjs" \
pnpm start --hostname 127.0.0.1 --port 3105
CHROMIUM_PATH=/usr/bin/chromium node tests/browser/inquiry.mjs
```

The browser replaces the widget script and the server preload answers verification locally. Both are test fixtures. The configured page accepts one receipt outbox intent per inquiry. No sender runs. Dates use UTC calendar days. The page's server-owned group settings determine qualification. All five configuration values are required to expose the form on the selected active presentation route. The URL must belong to the dedicated intake login. The database checks active state again when it writes.

Bodies are limited to 8 KiB. Siteverify accepts tokens up to 2048 characters and has a four-second request timeout. Each server process starts at most 120 checks per minute with eight in flight. Saturation can temporarily delay legitimate verification on that process. Restarts reset these local limits and multiple instances have independent limits. Only a verified new inquiry consumes one of the 20 shared database admissions per tenant per minute. Retries and rolled-back writes preserve capacity. The database stores one counter per tenant and binds token digests for six minutes. A request key is unique per tenant. A repeat with matching details returns success without adding another inquiry or receipt.

### GF-08 establishment provisioning and preview

With the disposable local Supabase stack running on port 54322, supply its owner password
in GF_LOCAL_DB_PASSWORD and run the following from the repository root.

```sh
node scripts/provision-establishment.mjs fixtures/onboarding/cedar-room.json
node scripts/provision-establishment.mjs fixtures/onboarding/blue-kettle.json
```

Reapply the same UUID to edit the establishment or set active to false or true.
Bootstrap synthetic operator memberships using the existing local GF-03 authority.
The GF-03 invitation at /auth enrolls members. Only an active tenant operator
can load /onboarding/<tenant-uuid>/view from the preview. It returns the displayed
fields. The owner config and notification address stay outside that response.
The public /r/<slug> catalog remains embedded. Its four names are reserved by
the CLI. Provisioning never publishes a new public intake or changes qualification.
The existing local-auth integration now exercises both supplied configurations
in a freshly initialized local stack, including Mailpit and real session renewal.

For repeatable visual checks run `pnpm build`, then `pnpm start --hostname 127.0.0.1 --port 3108`.
In another terminal run `CHROMIUM_PATH=/usr/bin/chromium node tests/browser/onboarding.mjs`.
Set GF08_SCREENSHOTS to a private directory outside the checkout to retain captures.
