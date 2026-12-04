// Use the production build on loopback, as in showcase-01.mjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { reviewCapture } from "./review-capture.mjs";

const url = "http://127.0.0.1:3104/studio/showcase-01";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
console.log("Chromium", browser.version());

async function open(options) {
  const context = await browser.newContext({ ...options, serviceWorkers: "block" });
  const unexpected = [];
  await context.route("**/*", route => {
    const req = route.request();
    const target = new URL(req.url());
    if (req.method() === "GET" && target.origin === new URL(url).origin && !target.search &&
        (target.href === url || target.pathname.startsWith("/_next/static/") || target.pathname.startsWith("/showcase-01/")))
      return route.continue();
    unexpected.push([req.method(), target.href]);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("websocket", ws => unexpected.push(["WebSocket", ws.url()]));
  page.on("pageerror", error => unexpected.push(["Page error", error.message]));
  await page.goto(url);
  return { context, page, unexpected };
}

try {
  for (const { width, height, reducedMotion } of [[375, 700], [375, 800], [1280, 800]].flatMap(
    ([width, height]) => ["no-preference", "reduce"].map(reducedMotion => ({ width, height, reducedMotion }))
  )) {
    const pro = width === 1280;
    const { page, context, unexpected } = await open({ viewport: { width, height }, reducedMotion, locale: "fr-FR", isMobile: !pro, hasTouch: !pro });
    const button = name => page.getByRole("button", { name, exact: true });
    const capture = async (name, locator) => {
      await locator.evaluate(el => el.scrollIntoView({ block: "start" }));
      await reviewCapture(page, process.env.CAPTURE_DIR, `inquiry-${width}x${height}-${reducedMotion}-${name}`);
    };
    async function accessible() {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.addScriptTag({ path: axe });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run("#demande")).violations.map(v => v.id)), []);
    }
    let expectedSchedule = "Date flexible";
    if (pro) {
      await button("Choisir · Salon grenat").click();
      await page.getByLabel("Invités").fill("10");
      const configuration = page.getByText("Configuration à confirmer : 8 assis ou 12 debout.");
      await configuration.waitFor();
      await page.getByLabel("Invités").fill("13");
      await page.getByText(/Ce groupe dépasse les deux configurations/).waitFor();
      await page.getByLabel("Invités").fill("10");
      await button("Choisir · Apéritif de maison").click();
      assert.equal(await configuration.count(), 0);
      assert.equal(await page.getByText(/Ce groupe dépasse/).count(), 0);
      await button("Choisir · Dîner sous les voûtes").click();
    }
    await page.locator("main > div a[href='#demande']").last().click();
    if (pro) await page.getByLabel("Professionnel").check();
    await capture("form", page.locator("form"));
    await button("Relire ma demande").focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator(":focus").getAttribute("id"), "event-date");
    assert.ok(await page.locator(":focus").evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"));
    await capture("errors", page.locator("#event-date"));
    await accessible();
    await button("Remplir avec un exemple fictif").click();
    if (pro) {
      await page.getByLabel("Date flexible").uncheck();
      await page.getByLabel("Date", { exact: true }).fill("2000-01-01");
      await page.getByLabel("Heure").fill("19:30");
      await button("Relire ma demande").click();
      assert.match(await page.locator("#event-date-error").innerText(), /à venir/);
      const date = new Date();
      date.setFullYear(date.getFullYear() + 1);
      const iso = date.toISOString().slice(0, 10);
      await page.getByLabel("Date", { exact: true }).fill(iso);
      expectedSchedule = iso.split("-").reverse().join("/") + " à 19:30";
    }
    const guests = page.getByLabel("Invités");
    for (const invalid of ["0", "501", "1.5"]) {
      await guests.fill(invalid);
      await button("Relire ma demande").click();
      assert.equal(await page.locator(":focus").getAttribute("id"), "event-guests");
    }
    await guests.fill("18");
    await page.getByLabel("Nom fictif").fill("A");
    await page.getByLabel("E-mail fictif").fill("invalide");
    await button("Relire ma demande").click();
    assert.equal(await page.locator(":focus").getAttribute("id"), "event-contact");
    assert.equal(await page.locator("#event-email").getAttribute("aria-describedby"), "event-email-error");
    await page.getByLabel("Nom fictif").fill("Camille Exemple");
    await page.getByLabel("E-mail fictif").fill("camille@example.com");
    if (pro) {
      await page.getByLabel("Budget").fill("-3");
      await button("Relire ma demande").click();
      assert.equal(await page.locator(":focus").getAttribute("id"), "event-budget");
      await page.getByLabel("Budget").fill("500");
      await page.getByLabel("Besoins").fill("Table en retrait.");
      assert.equal(await page.getByLabel("Besoins").getAttribute("maxlength"), "500");
    }
    await button("Relire ma demande").click();
    const recap = page.getByRole("heading", { name: "Récapitulatif" });
    await recap.waitFor();
    assert.equal(await recap.evaluate(el => document.activeElement === el), true);
    await capture("review", recap);
    if (pro) {
      assert.match(await page.locator("#demande").innerText(), /aurait à confirmer/);
      assert.match(await page.locator("#demande").innerText(), /Atelier Exemple/);
    }
    await button("Retour au brouillon").click();
    assert.equal(await guests.inputValue(), "18");
    assert.equal(await page.getByLabel("E-mail fictif").inputValue(), "camille@example.com");
    if (pro) assert.match(await page.getByRole("status").innerText(), /Salon grenat/);
    await button("Relire ma demande").click();
    const simulate = button("Simuler la demande");
    await simulate.focus();
    if (pro) {
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
    } else {
      await simulate.evaluate(el => { el.click(); el.click(); });
    }
    await page.getByRole("heading", { name: "Simulation en cours…" }).waitFor();
    await page.keyboard.press("Enter");
    const receipt = page.getByRole("heading", { name: "Votre reçu fictif" });
    await receipt.waitFor();
    assert.equal(await receipt.count(), 1);
    assert.equal(await receipt.evaluate(el => el === document.activeElement), true);
    assert.equal(await page.locator("#demande").getByText(expectedSchedule, { exact: true }).count(), 1);
    assert.ok((await page.locator("#demande article").last().innerText()).includes(expectedSchedule));
    await capture("receipt", receipt);
    await capture("previews", page.getByRole("heading", { name: "Accusé organisateur" }));
    await accessible();
    const previews = page.locator("#demande article");
    assert.equal(await previews.count(), 2);
    assert.match(await previews.first().innerText(), /ne vaut pas réservation/);
    assert.doesNotMatch(await previews.last().innerText(), /Camille|example.com|Atelier Exemple|Table en retrait/);
    assert.equal(await page.locator("iframe").count(), 0);
    assert.deepEqual(await context.storageState({ indexedDB: true }), { cookies: [], origins: [] });
    assert.deepEqual(await page.evaluate(async () => [sessionStorage.length, await caches.keys()]), [0, []]);
    await page.reload();
    assert.equal(await guests.inputValue(), "");
    assert.equal(await page.getByLabel("E-mail fictif").inputValue(), "");
    assert.equal(await receipt.count(), 0);
    assert.equal(await page.getByRole("status").getByText("À définir").count(), 2);
    assert.deepEqual(unexpected, []);
    await context.close();
    console.log(width, height, reducedMotion, pro ? "professionnel" : "privé", "OK");
  }
  const { page, context, unexpected } = await open({ javaScriptEnabled: false });
  await page.getByLabel("Nom fictif").fill("Exemple");
  await page.getByLabel("E-mail fictif").fill("contact@example.com");
  let requests = 0;
  page.on("request", () => requests++);
  await page.getByRole("button", { name: "Relire ma demande" }).click();
  await page.waitForLoadState("networkidle");
  assert.equal(requests, 0);
  assert.equal(page.url(), url);
  assert.deepEqual(unexpected, []);
  await context.close();
  console.log("Sans JavaScript OK");
} finally {
  await browser.close();
}
