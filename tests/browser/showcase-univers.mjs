// Run against the local production build. See docs/catalogue-showcase.md.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { reviewCapture } from "./review-capture.mjs";

const origin = "http://127.0.0.1:3104";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const themes = [
  ["organic-editorial", "Maison Sève", "La tablée de l’olivier", "Le déjeuner du jardin"],
  ["cinematic-night", "Maison Aurèle", "Salle des voûtes", "Dîner sous les voûtes"],
  ["contemporary-social", "Halle Cadence", "La grande nef", "Service à table"],
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
console.log("Chromium", browser.version());
try {
  for (const [slug, brand, room, offer] of themes) {
    for (const width of [375, 1280]) for (const reducedMotion of ["reduce", "no-preference"]) {
      const page = await browser.newPage({
        viewport: { width, height: 800 }, reducedMotion, serviceWorkers: "block", locale: "fr-FR",
      });
      const path = "/studio/univers/" + slug;
      const unexpected = [];
      await page.route("**/*", route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() === "GET" && url.origin === origin && !url.search &&
            (url.pathname === path || /^\/(?:_next\/static|showcase-01|showcase-univers)\//.test(url.pathname)))
          return route.continue();
        unexpected.push(request.url());
        return route.abort();
      });
      page.on("websocket", ws => unexpected.push(ws.url()));
      page.on("pageerror", error => unexpected.push(error.message));
      assert.equal((await page.goto(origin + path)).status(), 200);
      assert.ok((await page.title()).includes(brand));
      const art = page.locator("#maison img");
      const moves = await art.evaluate(async img => {
        await img.decode();
        await Promise.all(img.getAnimations().map(animation => animation.finished));
        return getComputedStyle(img).animationName !== "none";
      });
      assert.equal(moves, reducedMotion !== "reduce" && slug !== "contemporary-social");
      const capture = name => reviewCapture(page, process.env.CAPTURE_DIR, [slug, width, reducedMotion, name].join("-"));
      const accessible = async () => {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.deepEqual(await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id)), []);
      };
      await page.addScriptTag({ path: axe });
      await accessible();
      const cta = page.locator("#maison a[href='#demande']").last();
      const box = await cta.boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= 800 && box.height >= 44);
      await page.keyboard.press("Tab");
      assert.equal(await page.locator(":focus").getAttribute("href"), "#demande");
      await capture("hero");
      await cta.click();
      await page.locator("#demande:target").waitFor();
      for (const name of [room, offer]) {
        await page.getByRole("button", { name: "Choisir · " + name, exact: true }).click();
        assert.ok((await page.getByRole("status").innerText()).includes(name));
      }
      const button = name => page.getByRole("button", { name, exact: true });
      await button("Relire ma demande").focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.locator(":focus").getAttribute("id"), "event-date");
      await accessible();
      await capture("erreur");
      await button("Remplir avec un exemple fictif").click();
      await button("Relire ma demande").click();
      await page.getByRole("heading", { name: "Récapitulatif" }).waitFor();
      await capture("recapitulatif");
      await button("Simuler la demande").click();
      const receipt = page.getByRole("heading", { name: "Votre reçu fictif" });
      await receipt.waitFor();
      assert.ok(await receipt.evaluate(el => el === document.activeElement));
      await accessible();
      await capture("recu");
      assert.deepEqual(await page.context().storageState({ indexedDB: true }), { cookies: [], origins: [] });
      assert.deepEqual(await page.evaluate(async () => [sessionStorage.length, await caches.keys()]), [0, []]);
      // Stress the layout with synthetic copy after exercising the unmodified fixture.
      if (width === 375 && reducedMotion === "reduce") {
        await page.locator("#maison h1").evaluate(el => {
          el.prepend("Autour de la grande table des correspondances imaginaires, ");
        });
        for (const extraWidth of [320, 720, 768, 1024, 1536]) {
          await page.setViewportSize({ width: extraWidth, height: 800 });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await cta.scrollIntoViewIfNeeded();
          await cta.click({ trial: true });
        }
      }
      assert.deepEqual(unexpected, []);
      await page.context().close();
      console.log(slug, width, reducedMotion, "OK");
    }
  }
} finally {
  await browser.close();
}
