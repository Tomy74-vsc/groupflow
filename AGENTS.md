# Repository rules

## Implementation

- Work on the approved issue in a focused branch and link it from the pull request. Use the versions of Node.js and pnpm declared in `package.json`; commit the lockfile with dependency changes.
- Use only synthetic fixtures and placeholder configuration in this public repository. Inspect the full diff, including configuration and fixtures, for credentials, personal data, private documents and unrelated changes before pushing. Check security, maintenance, commercial license and compatibility before adopting dependencies or copying code. Preserve required license notices and document what was actually reused.
- Authenticate and authorize tenant access on the server. Enforce tenant isolation with Supabase row-level security and least-privilege access. Add defensive denial and no-write tests for other tenants. Keep privileged credentials out of client code.
- For UI changes, reuse shared components and tokens. Use only owned, licensed or synthetic assets. Review actual mobile and desktop captures independently; check hierarchy, legibility, keyboard focus, errors and accessibility. Passing functional tests alone is not visual approval.

Project references: [venue frontend](.agents/skills/groupflow-premium-frontend/SKILL.md), [visual review](.agents/skills/groupflow-visual-review/SKILL.md), [defensive review](.agents/skills/groupflow-defensive-review/SKILL.md).

## Verification and merge

- Run `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`. Run applicable SQL, browser and accessibility checks with local fixtures or standard CI. Record the exact tested commit, commands, results and unavailable checks in the PR. Unavailable applicable checks are not a pass.
- A maintainer's explicit standing authorization may cover a technical merge within the approved roadmap scope; otherwise obtain maintainer approval. This file does not grant authorization or modify the ruleset. Never push directly to `main`, force-push, or bypass protections.
- Before a merge, confirm that the protected `main` ruleset is active and unchanged, the PR is up to date and mergeable, dependencies are integrated, and required CI and applicable tests passed on the exact current head. Require an independent review documented against that head; recheck after any head change. Resolve blocking defects, open security risks and applicable review discussions. Confirm that acceptance criteria are met and that permissions and approved scope have not expanded.
- Keep merge and production deployment separate. Do not merge if it would automatically deploy to production or that cannot be ruled out. Deployments, changes to sensitive permissions and new spending require separate explicit approval.
