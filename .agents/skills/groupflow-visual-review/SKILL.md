---
name: groupflow-visual-review
description: Independently verify GroupFlow design, responsive layout, motion, accessibility and performance on the exact candidate commit using real browser captures.
---

1. Record the exact SHA, browser version, viewport, fixture, and whether data is real local synthetic integration or a presentation mock. Use existing browser scripts in tests/browser and the pinned Playwright and axe-core versions in package.json. Build and run on loopback.
2. For two distinct synthetic themes, capture settled neutral screenshots at 375 and 1280 CSS px. Verify fonts and image decode before capture. Record focus states separately. Review hero, room/gallery, form, validation, receipt and dashboard as applicable. Keep screenshots private; store only reproducible commands and non-sensitive summaries in public PRs.
3. Verify keyboard order and focus visibility, semantic names, readable contrast and errors, no overlap or horizontal overflow, useful controls without touch gestures, and no loss of entered data on failure. Run axe but do not treat it as a visual or accessibility sign-off.
4. Test animation as actually rendered with normal and reduced motion. Prove the static fallback shows the same content and CTA. Check mobile under representative CPU/network constraints with a repeatable comparison against the same candidate's static case; report measurement method, transferred bytes, LCP and CLS, and regressions rather than claiming field performance. Report unavailable WebKit or physical-device checks separately.
5. Judge commercial clarity, typographic rhythm, art direction, venue differentiation, interaction comfort and form friction. Compare against up to three public references without reusing their assets. File each finding as demo blocker, before pilot, or polish. Give a clear independent verdict on this SHA; verify any fixes on the new SHA.

References: [Playwright](https://playwright.dev/docs/intro), [axe-core](https://github.com/dequelabs/axe-core), [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines/tree/434b7f91364665f2f733b310ec54809bf8f37937), [Web Vitals](https://web.dev/articles/vitals).
