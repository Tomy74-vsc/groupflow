// Loopback-only comparison: the production build and its real /demo entry point stay intact.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { chromium } from "playwright";
import { reviewCapture } from "./review-capture.mjs";

const upstream = "http://127.0.0.1:3104";
const photo = "/onboarding/table.jpg";
const hero = "#group-details > div:first-child";
const still = `${hero}::after { content: ""; position: absolute; inset: 0;
  background: center / cover no-repeat url("${photo}"); }`;
const movement = `@media (prefers-reduced-motion: no-preference) {
  ${hero}::after { animation: gf11-settle 1200ms ease-out both; }
  @keyframes gf11-settle { from { transform: scale(1.035); } to { transform: scale(1); } }
}`;

// Serve each variant before first paint; all three pass through the same proxy without caching.
let variant = "current";
const proxy = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, upstream);
    if (req.method !== "GET" || url.origin !== upstream) return res.writeHead(403).end();
    const response = await fetch(url, { redirect: "error", headers: { "accept-encoding": "identity" } });
    const type = response.headers.get("content-type") || "application/octet-stream";
    let body = Buffer.from(await response.arrayBuffer());
    if (type.startsWith("text/css") && variant !== "current") {
      body = Buffer.concat([body, Buffer.from(variant === "static" ? still : still + movement)]);
    }
    res.writeHead(response.status, { "Content-Type": type, "Content-Length": body.length, "Cache-Control": "no-store" }).end(body);
  } catch { res.writeHead(502).end(); }
});
proxy.listen(0, "127.0.0.1");
await once(proxy, "listening");
const origin = "http://127.0.0.1:" + proxy.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const results = [];
async function openPage(width, motion, throttled = false) {
  const page = await browser.newPage({
    viewport: { width, height: 800 }, isMobile: width === 375, hasTouch: width === 375,
    deviceScaleFactor: 1, reducedMotion: motion, serviceWorkers: "block",
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  if (throttled) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: 100, downloadThroughput: 200000, uploadThroughput: 93750,
    });
    await page.addInitScript(() => {
      window.sample = { lcp: 0, cls: 0 };
      let windowStart = 0, last = 0, sum = 0;
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) window.sample.lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          if (e.hadRecentInput) continue;
          if (e.startTime - last >= 1000 || e.startTime - windowStart >= 5000) {
            windowStart = e.startTime; sum = 0;
          }
          sum += e.value; last = e.startTime;
          window.sample.cls = Math.max(window.sample.cls, sum);
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
  }
  assert.equal((await page.goto(origin + "/demo", { waitUntil: "networkidle" })).status(), 200);
  return page;
}
try {
  // Rotate order; every navigation has a fresh context, empty storage and disabled cache.
  const variants = ["current", "static", "motion"];
  const rounds = process.argv.includes("--captures-only") ? 0 : 3;
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < variants.length; i++) {
      variant = variants[(round + i) % variants.length];
      const page = await openPage(375, "no-preference", true);
      await page.waitForFunction(() => window.sample.lcp > 0);
      await page.waitForTimeout(1500); // Same observation window after network idle for all cases.
      const sample = await page.evaluate(photoPath => {
        const resources = performance.getEntriesByType("resource");
        const media = resources.filter(e => new URL(e.name).pathname === photoPath);
        return { ...window.sample, mediaBody: media.reduce((n,e) => n + e.encodedBodySize, 0),
          mediaTransfer: media.reduce((n,e) => n + e.transferSize, 0),
          bytes: [...performance.getEntriesByType("navigation"), ...resources].reduce((n,e) => n + e.transferSize, 0) };
      }, photo);
      assert.equal(sample.mediaBody > 0, variant !== "current");
      results.push({ round: round + 1, variant, ...sample });
      await page.close();
    }
  }
  if (results.length) console.table(results);
  for (const name of new Set(results.map(row => row.variant))) {
    const rows = results.filter(row => row.variant === name);
    const median = key => rows.map(row => row[key]).sort((a,b) => a-b)[1];
    console.log(name, "median", Object.fromEntries(["lcp","cls","mediaBody","mediaTransfer","bytes"].map(k => [k,median(k)])));
  }
  for (const width of [375, 1280]) {
    const geometry = new Map();
    for (const [mode, preference] of [["static","no-preference"],["motion","no-preference"],["motion","reduce"]]) {
      variant = mode;
      const page = await openPage(width, preference);
      for (const [index,slug] of ["moss-and-millet","plum-parlour"].entries()) {
        await page.getByLabel("Venue").selectOption(String(index));
        const cta = page.getByRole("link", { name: "Try a group inquiry" });
        const title = page.getByRole("heading", { level: 1 });
        await title.filter({hasText:index ? "Plum Parlour" : "Moss & Millet"}).waitFor();
        const state = await page.locator(hero).evaluate(async el => {
          const pseudo = () => getComputedStyle(el, "::after");
          const image = new Image();
          image.src = new URL("/onboarding/table.jpg", location.origin).href;
          await image.decode();
          const animation = el.getAnimations({subtree:true}).find(a => a.animationName === "gf11-settle");
          let from, mid;
          if (animation) {
            animation.pause(); animation.currentTime = 0; from = pseudo().transform;
            animation.currentTime = 600; mid = pseudo().transform;
          }
          return { photo: pseudo().backgroundImage, moving: Boolean(animation), from, mid };
        });
        assert.ok(state.photo.includes(photo));
        assert.equal(state.moving, mode === "motion" && preference !== "reduce");
        if (state.moving) assert.notEqual(state.from, state.mid);
        const boxes = [await title.boundingBox(), await cta.boundingBox()];
        if (mode === "static") geometry.set(slug, boxes);
        else assert.deepEqual(boxes, geometry.get(slug));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && !document.querySelector("video,iframe")));
        await reviewCapture(page, process.env.DEMO_SCREENSHOTS, [width, slug, mode, preference].join("-"), "allow");
        await cta.focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Tab");
        assert.equal(await page.getByLabel("Occasion").evaluate(el => el === document.activeElement), true);
        await page.evaluate(() => scrollTo(0,0));
      }
      await page.close();
    }
  }
  console.log("PASS static image, motion, reduced motion, stable title/CTA and keyboard at both widths", browser.version());
} finally {
  await browser.close();
  proxy.closeAllConnections();
  proxy.close();
}
