# GroupFlow

Group booking and inquiry management SaaS by FlowStudio.

## Local development

Use Node.js 24 and pnpm 11.25.0. From the repository root, run:

```sh
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:3000. The landing page and production build work without an environment file.

## Supabase

For local integration work, copy `.env.example` to `.env.local` and set the URL and publishable key from your local Supabase instance. Both values are public client configuration. Keep privileged keys out of the application.

The factories in `lib/supabase` create a browser client or a request-scoped SSR client for route handlers and server actions. Session refresh for authenticated pages belongs with the first authenticated route. The landing page makes no database calls.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm start
```

The smoke test renders the landing page. After building, open http://localhost:3000 to check the production server. Tailwind styles live in `app/globals.css`, and `components.json` configures shadcn/ui for the App Router.
