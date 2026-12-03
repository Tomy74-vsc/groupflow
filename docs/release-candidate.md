# GF-11 release candidate

Use a disposable checkout of the candidate and synthetic fixtures. The public demo and build need no environment file. The release decision belongs to the maintainer after independent code and render review. [GF-11](https://github.com/Tomy74-vsc/groupflow/issues/13) · [visual audit](https://github.com/Tomy74-vsc/groupflow/issues/25)

## Checklist

- [ ] Record the PR head, protected main SHA and CI results. Confirm the merge-test tree matches the candidate tree when using pull_request checks.
- [ ] Install with the lockfile on Node 24 and pnpm 11.25.0. Run lint, typecheck, unit tests and the production build.
- [ ] On disposable PostgreSQL, verify all six migrations, pgTAP isolation, generated types, delivery suspension and restoration. Verify invitation, recovery, private preview, dashboard and inquiry receipt with synthetic data.
- [ ] Smoke-test the public pages, both demo venues, validation, receipt, dashboard and private preview. Inspect the private neutral and keyboard captures at both widths. Record blocked checks individually.
- [ ] Have an independent reviewer assess the exact head and the private renders. Resolve any demo blocker. Recheck after a head change.
- [ ] Before any future merge, verify protections and separately establish whether merging could trigger production. The GitHub workflows here test PRs. The hosting project's production-branch and promotion settings require separate verification. [Vercel environments](https://vercel.com/docs/deployments/environments)

## Local preview and smoke tests

From the repository root, with ports 3104, 3107 and 3108 available:

```sh
git rev-parse HEAD
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm start --hostname 127.0.0.1 --port 3104
```

Open `http://127.0.0.1:3104/demo` on that machine. Start additional instances on 3107 (dashboard fixture) and 3108 (operator preview fixture) using the same start command. In another terminal:

```sh
umask 077
captures=$(mktemp -d)
# Use the installed Chromium location, or the matching Playwright Chromium executable.
export CHROMIUM_PATH=/usr/bin/chromium
node tests/browser/group-page.mjs
DEMO_SCREENSHOTS="$captures/demo" node tests/browser/demo.mjs
GF08_SCREENSHOTS="$captures/operator" node tests/browser/onboarding.mjs
node tests/browser/dashboard.mjs
DEMO_SCREENSHOTS="$captures/hero" node tests/browser/demo-hero.mjs
```

The real SSR/hydrated `/demo` uses local synthetic state. Change Venue, follow the CTA by keyboard, pick an occasion and guest count, submit, open the inbox, then reset. The valid guest options are 8–24 and 6–16 respectively. The error path for free-text inputs belongs to the configured public inquiry. The operator and dashboard visual fixtures intercept their data responses. Their real authorization checks run in the database job. Keep PNGs outside the repository and public CI artifacts.

## Migrations, settings and integration

On a **fresh, disposable local stack only**, use Docker and the checksum-verified Supabase CLI 3.5.0 in the existing database workflow. Run `supabase db start`, `supabase db reset`, `supabase test db`, then `supabase gen types typescript --schema public` and compare with `lib/supabase/database.types.ts`. Reset applies migrations in timestamp order (tenant schema, invitation auth, inquiry intake, notification delivery, establishment profile, delivery lifecycle), then synthetic seed data. Stop delivery workers before the lifecycle migration. The workflow also exercises a restore with workers stopped, then recreates its disposable local stack for Auth. [Database workflow](../.github/workflows/gf02-database.yml) · [restore drill](data-lifecycle.md)

| Use | Variables |
| --- | --- |
| Browser and request-scoped Auth | NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY |
| Server invitation authority | SUPABASE_SECRET_KEY |
| Public inquiry on the selected slug | INQUIRY_SLUG, INQUIRY_HOSTNAME, INQUIRY_SITE_KEY, INQUIRY_SECRET, INQUIRY_DATABASE_URL (restricted intake login) |
| Server delivery worker | DELIVERY_DATABASE_URL, NOTIFICATION_FROM, NOTIFICATION_RETRY_SECRET, RESEND_API_KEY |
| Local provisioning CLI | GF_LOCAL_DB_PASSWORD |

Use local fixture values only. Keep server values out of browser configuration and logs. The release job uses a random ephemeral intake login and a loopback verifier. Mail stays in local Mailpit or the synthetic transport. On the fresh CI-equivalent stack after building, run `CHROMIUM_PATH=/usr/bin/google-chrome bash tests/integration/release-inquiry.sh` for validation, retained values after a simulated 503, retry and receipt. The two-layout browser test checks the four linked errors, keyboard focus and axe. Capture locally by setting INQUIRY_CAPTURE_DIR to a private directory. [Integration details](../tests/integration/README.md) · [delivery configuration](notifications.md)

## Visual audit on the approved base

Base and application tree tested from `ebac0a43b90b9c7d88afac7d1c0741bfbe928bc2`. The release changes are test code, CI and this checklist. The PR records the candidate head and its checks. Node 24.22.3, pnpm 11.25.0, system Chromium 156.0.8078.79 on Linux. Fonts were ready and all DOM images decoded before captures. The photographic experiment also decoded its CSS background explicitly. Neutral screenshots clear focus for the capture and restore it afterwards. Visible keyboard focus has separate PNGs.

| Surface | Observed at 375 × 800 and 1280 × 800 CSS px |
| --- | --- |
| Demo arrival | Moss & Millet uses upright serif, green linen and a seasonal supper. Plum Parlour uses italic serif, mulberry checks and afternoon tea. Both CTAs fit in the first mobile screen. Each illustration keeps the venue's palette. |
| Guest to host | Keyboard submission carries “Book circle dinner” and the selected 9 or 7 guests through receipt and inbox. Focus moves to the stage heading. Reset clears the sample. Browser scans found no axe violations or horizontal overflow in the checked states. |
| Private preview | Cedar Room and Blue Kettle use CR/BK monograms, serif/sans headings, distinct palettes and group settings. Skip link and group details focus passed. Both show the same synthetic still life. |
| Dashboard layout fixture | List, detail, conflict, error and recovery passed keyboard, axe and viewport checks at both widths. An unsent note survived the simulated failure. |

**Disposition.** Retain the existing static illustration. The photo crops fit at both widths and the CTA stays fixed, but the shared still life removes a venue-specific cue. The zoom reveals no additional room or booking detail. Before a pilot, review the guest demo's absent monograms and whether both private previews should use the same image. Polish candidate: shorten the distance to the form on mobile while preserving the visible jump link. No critical defect was observed in these browser scenarios. WebKit, physical devices, assistive-technology user testing and independent visual approval remain unverified.

### Mobile lab comparison

One built `/demo`, initial Moss & Millet, three cold browser contexts per variant in rotating order. Empty storage, cache disabled, DPR 1, touch/mobile, 375 × 800, CPU 4× slower, 100 ms latency, 1.6 Mbit/s down, 0.75 Mbit/s up. A loopback proxy served identical uncompressed app resources and appended test-only CSS before paint. PerformanceObserver recorded LCP and the largest CLS session window through 1.5 s after network idle. Bytes are same-origin Resource Timing values including navigation. These are lab measurements.

| Hero | LCP runs in ms | Median LCP | Median CLS | Median media body / transfer | Median total transfer |
| --- | --- | ---: | ---: | ---: | ---: |
| Current static illustration | 1144, 936, 984 | 984 ms | 0 | 0 / 0 B | 500008 B |
| Static still life | 1652, 2248, 1792 | 1792 ms | 0 | 41447 / 41747 B | 542065 B |
| Same still life, 1.2 s CSS zoom | 1668, 1652, 1740 | 1668 ms | 0 | 41447 / 41747 B | 542529 B |

All nine CLS samples were zero. The photo variants overlap in LCP across runs. Reduced motion showed the same static photo and CTA. Both venues and widths were checked for actual transform progression, unchanged title/CTA geometry and keyboard access. The prototype is confined to the browser harness. Its only media is the checked-in synthetic still life from GF-08, with no video or external fetch required. [Asset provenance](https://github.com/Tomy74-vsc/groupflow/pull/23)

### Sources actually used

- Playwright 1.65.2 (Apache-2.0), already pinned. Browser contexts, screenshots, emulation and CDP instrumentation. [Emulation](https://playwright.dev/docs/emulation) · [upstream](https://github.com/microsoft/playwright)
- axe-core 4.14.1 (MPL-2.0), already pinned. Inject the local bundle and inspect violations at each stage. [Upstream](https://github.com/dequelabs/axe-core)
- Vercel Web Interface Guidelines at `434b7f91364665f2f733b310ec54809bf8f37937` (MIT). Used keyboard focus, error placement, semantics and reduced-motion criteria. [Guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/command.md) · [license](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/LICENSE)
- Vercel's deployment environments documentation was consulted for the future promotion check. No CLI or hosting account was used. [Official documentation](https://vercel.com/docs/deployments/environments)
