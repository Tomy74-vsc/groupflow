// Start the production build on loopback port 3104 before running this check.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { reviewCapture } from "./review-capture.mjs";

const origin = "http://127.0.0.1:3104";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const action = "Parler de mon événement";
console.log("Chromium", browser.version());
try {
  for (const [width, height] of [[375, 700], [375, 800], [1280, 800]]) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const mobile = width === 375;
      const page = await browser.newPage({
        viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
        deviceScaleFactor: 1, reducedMotion, serviceWorkers: "block",
      });
      const blocked = [];
      await page.route("**/*", route => {
        const request = route.request();
        if (new URL(request.url()).origin === origin && request.method() === "GET") return route.continue();
        blocked.push([request.method(), request.url()]);
        return route.abort();
      });
      const response = await page.goto(origin + "/studio/showcase-01");
      assert.equal(response.status(), 200);
      const title = page.getByRole("heading", { name: "Le soir prend une autre allure." });
      const offer = page.getByText("Sous les voûtes, un lieu à privatiser pour les grandes occasions et les dîners qui se prolongent.", { exact: true });
      const cta = page.locator("main > div").getByRole("link", { name: action, exact: true }).last();
      const art = page.getByRole("img", { name: /sous les voûtes/ });
      const dimensions = await art.evaluate(async image => {
        await image.decode();
        return [new URL(image.currentSrc).pathname, image.naturalWidth, image.naturalHeight];
      });
      assert.deepEqual(dimensions, ["/showcase-01/maison-aurele-hero.webp", 1360, 907]);
      const animation = await art.evaluate(el => getComputedStyle(el).animationName);
      assert.equal(animation === "none", reducedMotion === "reduce");
      await art.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      await page.waitForLoadState("networkidle");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const rect = await cta.boundingBox();
      const heading = await title.boundingBox();
      const description = await offer.boundingBox();
      assert.ok(heading.y >= 0 && heading.y + heading.height <= description.y);
      assert.ok(description.y + description.height <= rect.y);
      assert.ok(rect.y + rect.height <= height && rect.height >= 44);
      if (mobile) {
        assert.ok(heading.y < height / 2);
        assert.ok(rect.y < height * 0.75);
      }
      await page.keyboard.press("Tab");
      assert.equal(await page.locator(":focus").getAttribute("href"), "#demande");
      await page.keyboard.press("Tab");
      async function checkAxe() {
        await page.addScriptTag({ path: axe });
        const issues = await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id));
        assert.deepEqual(issues, []);
      }
      await checkAxe();
      if (mobile) {
        const menu = page.locator("summary");
        assert.ok(await menu.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== "none"));
        await page.keyboard.press("Enter");
        await page.keyboard.press("Tab");
        assert.equal(await page.locator(":focus").getAttribute("href"), "#espaces");
        await checkAxe();
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("details").getAttribute("open"), null);
        assert.ok(await menu.evaluate(el => el === document.activeElement));
      }
      await reviewCapture(page, process.env.CAPTURE_DIR, `showcase-01-${width}x${height}-${reducedMotion}`);
      for (const [label, id] of [["Les espaces", "espaces"], ["Les offres", "offres"], [action, "demande"]]) {
        if (mobile) await page.locator("summary").tap();
        const link = page.getByRole("navigation").getByRole("link", { name: label });
        if (mobile) await link.tap();
        else { await link.focus(); await page.keyboard.press("Enter"); }
        await page.locator("#" + id + ":target").waitFor();
        assert.ok(await page.locator("#" + id).evaluate(el => el === document.activeElement));
        await page.getByRole("link", { name: "Retour à la maison" }).click();
      }
      await cta.click();
      await page.getByText("Vous êtes dans une simulation.", { exact: false }).waitFor();
      await checkAxe();
      assert.deepEqual(blocked, []);
      console.log(width, height, reducedMotion, { titleY: heading.y, offerY: description.y, ctaY: rect.y, ctaBottom: rect.y + rect.height });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
