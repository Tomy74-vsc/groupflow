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
