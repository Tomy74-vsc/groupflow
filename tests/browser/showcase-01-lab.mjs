// Start the production build on 127.0.0.1:3104. Each sample opens a cold context.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:3104";
const routePath = process.env.SHOWCASE_PATH ?? "/studio/showcase-01";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
console.log("Chromium", browser.version());
try {
  const results = [];
  for (let round = 1; round <= 3; round++) {
    const order = round % 2 ? ["no-preference", "reduce"] : ["reduce", "no-preference"];
    for (const reducedMotion of order) {
      const page = await browser.newPage({
        viewport: { width: 375, height: 800 }, deviceScaleFactor: 1, reducedMotion,
        isMobile: true, hasTouch: true, serviceWorkers: "block", locale: "fr-FR",
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await page.route("**/*", route => route.request().method() === "GET" &&
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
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
      assert.equal((await page.goto(origin + routePath, { waitUntil: "networkidle" })).status(), 200);
      await page.waitForFunction(() => window.sample.lcp > 0);
      await page.waitForTimeout(1500); // Same observation window after network idle for all cases.
      const sample = await page.evaluate(() => {
        const photoPath = new URL(document.querySelector("#maison img").currentSrc).pathname;
        const resources = performance.getEntriesByType("resource");
        const media = resources.filter(e => new URL(e.name).pathname === photoPath);
        return { ...window.sample, mediaBody: media.reduce((n,e) => n + e.encodedBodySize, 0),
          mediaTransfer: media.reduce((n,e) => n + e.transferSize, 0),
          bytes: [...performance.getEntriesByType("navigation"), ...resources].reduce((n,e) => n + e.transferSize, 0) };
      });
      assert.ok(sample.mediaBody > 0);
      results.push({ round, reducedMotion, ...sample });
      await page.close();
    }
  }
  console.table(results);
  for (const motion of ["no-preference", "reduce"]) {
    const rows = results.filter(row => row.reducedMotion === motion);
    const median = key => rows.map(row => row[key]).sort((a, b) => a - b)[1];
    console.log(motion, "median", Object.fromEntries(["lcp", "cls", "mediaBody", "mediaTransfer", "bytes"].map(key => [key, median(key)])));
  }
} finally {
  await browser.close();
}
