---
name: groupflow-defensive-review
description: Review GroupFlow's access boundaries, tenant isolation, privacy, dependency and data lifecycle changes using source and authorized synthetic local tests only.
---

1. Read AGENTS.md, the approved issue and the exact diff. Map each affected role and data boundary, including browser, authenticated server, RLS policy, worker and owner-only operations. Look for excess privileges, unscoped reads/writes, unsafe logs and retention. Keep review evidence on the exact SHA.
2. Use existing local fixtures and CI with least privilege. Verify legitimate operations for the right tenant and normal expected denials for other roles or tenants. Use only disposable local services, fake providers, synthetic fixtures and existing applicable tests. Do not generate or run exploits, access production, send real messages, or upload data-bearing artifacts.
3. Inspect any new dependency or script before execution: owner, exact pinned version or commit, verified origin, license, recent maintenance, permissions, lockfile changes and security findings. Reuse existing checks; do not enable paid, broader or duplicative integrations.
4. For lifecycle changes, check bounded retries and idempotence, redaction, safe export/delete and retention paths, least privilege and a local restore rehearsal where relevant. Report risks, test limits, and any production policy decisions separately; do not imply a release or legal approval.
5. Record exact commands and success, failure, blocked or not applicable. A green check does not replace independent review. Preserve protected main, no automatic production deploy, no sensitive permissions expansion, and never publish sensitive findings or secrets.

References: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [GitHub dependency review](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependency-review), [PostgreSQL pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html).
