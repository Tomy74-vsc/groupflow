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
      const mediaTransfers = [];
      page.on("response", result => {
        if (result.url().endsWith(".webp")) mediaTransfers.push(result.url());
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
      await page.getByText("Rien n’est envoyé et aucune réservation n’est effectuée.", { exact: false }).waitFor();
      await checkAxe();
      const recap = page.getByRole("status");
      assert.equal(await recap.getByText("À définir").count(), 2);
      assert.equal(await page.locator("#demande").evaluate(el => el === document.activeElement), true);
      const capture = name => reviewCapture(page, process.env.CAPTURE_DIR, `showcase-01-${width}x${height}-${reducedMotion}-${name}`);
      const choose = async name => {
        const control = page.getByRole("button", { name: "Choisir · " + name, exact: true });
        if (mobile) await control.tap();
        else {
          await control.focus();
          await page.keyboard.press("Space");
        }
        const selected = control;
        assert.equal(await selected.getAttribute("aria-pressed"), "true");
        if (!mobile) assert.ok(await selected.evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"));
      };
      await page.getByRole("link", { name: "Choisir un espace" }).click();
      await capture("espaces");
      assert.deepEqual(await page.locator("#espaces img").evaluateAll(images => images.map(img => img.loading)), ["lazy", "lazy"]);
      await choose("Salle des voûtes");
      await page.getByRole("link", { name: "Découvrir les offres" }).click();
      await capture("offres");
      await choose("Dîner sous les voûtes");
      await page.getByRole("link", { name: "Rejoindre la demande simulée" }).click();
      assert.match(await recap.innerText(), /Salle des voûtes/);
      assert.match(await recap.innerText(), /Dîner sous les voûtes/);
      await page.getByRole("link", { name: "Choisir un espace" }).click();
      const salon = page.locator("#espaces article").last();
      await salon.scrollIntoViewIfNeeded();
      await capture("salon");
      await choose("Salon grenat");
      assert.equal(await page.getByRole("button", { name: /Salle des voûtes/ }).getAttribute("aria-pressed"), "false");
      assert.match(await recap.innerText(), /Dîner sous les voûtes/);
      await choose("Apéritif de maison");
      assert.equal(await page.getByRole("button", { name: /Dîner sous les voûtes/ }).getAttribute("aria-pressed"), "false");
      await page.getByRole("link", { name: "Rejoindre la demande simulée" }).click();
      assert.match(await recap.innerText(), /Salon grenat/);
      assert.match(await recap.innerText(), /Apéritif de maison/);
      await capture("demande");
      const clear = page.getByRole("button", { name: "Effacer les préférences" });
      await clear.focus();
      await page.keyboard.press("Enter");
      const preferences = page.getByRole("heading", { name: "Vos préférences" });
      assert.ok(await preferences.evaluate(el => el === document.activeElement && el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"));
      assert.equal(await recap.getByText("À définir").count(), 2);
      await capture("preferences-effacees");
      await checkAxe();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(mediaTransfers.filter(url => url.endsWith("maison-aurele-hero.webp")).length, 1);
      assert.deepEqual(blocked, []);
      console.log(width, height, reducedMotion, { titleY: heading.y, offerY: description.y, ctaY: rect.y, ctaBottom: rect.y + rect.height });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
