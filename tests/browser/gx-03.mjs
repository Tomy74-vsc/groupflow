// Prototype local, trois fichiers statiques sur loopback. Mesure du pilote Playwright uniquement.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { z } from "zod";
import { chromium } from "playwright";
import { reviewCapture } from "./review-capture.mjs";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const files = new Map([
  ["/", ["docs/gx-03/prototype.html", "text/html"]],
  ...["tokens", "event-inquiry"].map(name => {
    const path = "components/showcase/" + name + ".module.css";
    return ["/" + path, [path, "text/css"]];
  }),
]);
const server = createServer(async (req, res) => {
  const file = files.get(req.url);
  if (!file || req.method !== "GET") { res.writeHead(404).end(); return; }
  const content = await readFile(new URL("../../" + file[0], import.meta.url));
  res.writeHead(200, { "Content-Type": file[1] + "; charset=utf-8" }).end(content);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const axe = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
console.log("Chromium", browser.version());
try {
  for (const [width, height] of [[375, 600], [1280, 800], [320, 568], [768, 900]]) {
    for (const guided of [false, true]) {
      for (const business of [false, true]) {
        const page = await browser.newPage({ viewport: { width, height }, locale: "fr-FR",
          reducedMotion: width <= 375 ? "reduce" : "no-preference" });
        const network = [];
        await page.route("**/*", route => {
          const target = new URL(route.request().url());
          if (target.origin === origin && files.has(target.pathname) && !target.search && route.request().method() === "GET")
            return route.continue();
          network.push(route.request().method());
          return route.abort();
        });
        await page.goto(origin + "/" + (guided ? "#guide" : "#compact"));
        if (width === 1280) await page.locator("html").evaluate(el => el.dataset.universe = "editorial");
        const start = page.getByRole("button", { name: "Faire une demande" });
        await start.focus();
        const begin = performance.now();
        await page.keyboard.press("Enter");
        if (business) {
          await page.getByLabel("Occasion").selectOption({ label: "Entreprise" });
          await page.getByLabel("Entreprise (facultatif)").fill("Atelier Exemple");
          await page.getByLabel("Date flexible").check();
          await page.locator("summary").click();
          await page.getByLabel("Espace").selectOption({ label: "Salon grenat" });
        } else await page.getByLabel("Date souhaitée").fill("2027-01-15");
        await page.getByLabel("Nombre d’invités").fill(business ? "24" : "8");
        if (guided) await page.getByText("Continuer", { exact: true }).click();
        await page.getByLabel("Adresse e-mail").fill("projet@example.com");
        await page.getByLabel("J’accepte").check();
        await page.getByRole("button", { name: "Relire ma demande" }).click();
        if (business) assert.match(await page.locator("dl").innerText(), /autre configuration/);
        await page.getByText("Simuler la demande").click();
        const receipt = page.getByRole("heading", { name: "Demande reçue" });
        await receipt.waitFor();
        const elapsed = Math.round(performance.now() - begin);
        assert.ok(await receipt.evaluate(el => el === document.activeElement));
        console.log(width, guided ? "guidé" : "compact", business ? "entreprise" : "particulier", elapsed, "ms");

        await page.reload();
        if (width === 1280) await page.locator("html").evaluate(el => el.dataset.universe = "editorial");
        await start.focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Tab");
        assert.equal(await page.locator(":focus").getAttribute("id"), "occasion");
        if (!business) await reviewCapture(page, process.env.CAPTURE_DIR, "gx03-" + width + "-" + (guided ? "guide" : "compact"));
        await page.getByLabel("Date flexible").check();
        await page.getByRole("button", { name: guided ? "Continuer" : "Relire ma demande" }).click();
        assert.equal(await page.locator(":focus").getAttribute("id"), "guests");
        assert.match(await page.getByRole("alert").innerText(), /entier/);
        await page.getByLabel("Nombre d’invités").fill("10");
        await page.locator("summary").click();
        const offer = page.getByLabel("Offre");
        const capacity = page.locator("#capacity");
        await page.getByLabel("Espace").selectOption("Salon grenat");
        assert.match(await capacity.innerText(), /8 assis ou 12 debout/);
        await page.getByLabel("Nombre d’invités").fill("13");
        assert.match(await capacity.innerText(), /dépasse/);
        await page.getByLabel("Nombre d’invités").fill("10");
        await offer.selectOption("Dîner assis");
        assert.match(await capacity.innerText(), /dépasse/);
        await offer.selectOption("Apéritif debout");
        assert.equal(await capacity.innerText(), "");
        await offer.selectOption("À définir");
        assert.match(await capacity.innerText(), /8 assis ou 12 debout/);
        if (guided) await page.getByRole("button", { name: "Continuer" }).click();
        const invalidEmail = "a@b";
        assert.equal(z.email().safeParse(invalidEmail).success, false);
        await page.getByLabel("Adresse e-mail").fill(invalidEmail);
        await page.getByRole("button", { name: "Relire ma demande" }).click();
        assert.equal(await page.locator(":focus").getAttribute("id"), "email");
        await page.getByLabel("Adresse e-mail").fill("valide@example.com");
        await page.getByLabel("J’accepte").check();
        await page.getByRole("button", { name: "Relire ma demande" }).click();
        await page.getByRole("button", { name: "Modifier" }).click();
        assert.equal(await page.getByLabel("Adresse e-mail").inputValue(), "valide@example.com");
        if (guided) await page.getByRole("button", { name: "Modifier" }).click();
        assert.equal(await page.getByLabel("Nombre d’invités").inputValue(), "10");
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.evaluate(axe);
        assert.deepEqual(await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id)), []);
        assert.deepEqual(network, []);
        await page.close();
      }
    }
  }
} finally { await browser.close(); server.close(); }
