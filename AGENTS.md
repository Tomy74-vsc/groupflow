# Repository rules

- Use the Node.js and pnpm versions in package.json. Commit the lockfile with dependency changes.
- Keep App Router changes scoped to the issue. Use synthetic fixtures and placeholder environment values. Preserve upstream license notices when copying code.
- For tenant data, verify organization membership on the server and enforce tenant isolation with Supabase row-level security. Test cross-tenant access denial before shipping a tenant-aware route. Keep privileged credentials out of client code.
- Before review, run `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`. Record unavailable checks in the PR.
- Inspect the full diff for credentials, private configuration, and unrelated files before pushing. Link the issue and obtain owner review before merging or deploying.
