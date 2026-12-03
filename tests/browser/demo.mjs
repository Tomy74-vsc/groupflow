import assert from "node:assert/strict";
import { reviewCapture } from "./review-capture.mjs";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:3104";
const require = createRequire(import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const width of [375, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: "block" });
    const unexpected = [];
    let interacting = false;
    await context.route("**/*", async route => {
      const request = route.request();
      if (interacting || new URL(request.url()).origin !== origin || request.method() !== "GET") {
        unexpected.push([request.method(), request.url()]);
        return route.abort();
      }
      return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
      unexpected.push(["WebSocket", socket.url()]);
      socket.close();
    });
    const page = await context.newPage();
    let venueSlug;
    async function inspect(stage) {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const issues = await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id));
      assert.deepEqual(issues, []);
      await reviewCapture(page, process.env.DEMO_SCREENSHOTS, width + "-" + venueSlug + "-" + stage);
    }
    assert.equal((await page.goto(origin + "/demo", { waitUntil: "networkidle" })).status(), 200);
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    interacting = true;
    for (const [index, slug, guests] of [[0, "moss-and-millet", 9], [1, "plum-parlour", 7]]) {
      venueSlug = slug;
      await page.getByLabel("Venue").selectOption(String(index));
      await page.evaluate(() => scrollTo(0, 0));
      await inspect("arrival");
      const options = await page.getByLabel("Guests").locator("option").allTextContents();
      const max = index === 0 ? 24 : 16;
      assert.deepEqual(options, Array.from({ length: max - guests + 2 }, (_, i) => String(guests - 1 + i)));
      await page.getByRole("link", { name: "Try a group inquiry" }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      assert.ok(await page.getByLabel("Occasion").evaluate(el => el === document.activeElement));
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Tab");
      await page.keyboard.press("ArrowDown");
      await inspect("form");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: "Simulated receipt" }).waitFor();
      assert.match(await page.locator(":focus").innerText(), /Simulated receipt/);
      assert.match(await page.locator("#flow-title + div").innerText(), new RegExp("Book circle dinner.*" + guests + " guests"));
      await inspect("receipt");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: "Restaurant inbox preview" }).waitFor();
      const entry = page.getByRole("article");
      assert.match(await entry.innerText(), /Book circle dinner/);
      assert.match(await entry.innerText(), new RegExp(guests + " guests"));
      await inspect("dashboard");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: "Sample inquiry" }).waitFor();
      assert.equal(await page.getByLabel("Occasion").inputValue(), "Garden club supper");
      assert.equal(await page.getByLabel("Guests").inputValue(), String(guests - 1));
      assert.deepEqual(unexpected, []);
    }
    await context.close();
    console.log("PASS demo at " + width + "px");
  }
} finally {
  await browser.close();
}
