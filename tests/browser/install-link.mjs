import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { reviewCapture } from "./review-capture.mjs";

const require = createRequire(import.meta.url);
export const canonical = "https://fixture.invalid";
const classic = '<a href="/booking">Réserver une table</a>';
const hostHtml = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Site fictif</title>
<main><h1>Réservations</h1>${classic}
<label>Lien <input id="link"></label><label>HTML <textarea id="html"></textarea></label>
<button id="apply">Appliquer</button><div id="installed"></div></main>
<script>document.querySelector("#apply").onclick = () => {
  const template = document.createElement("template");
  template.innerHTML = document.querySelector("#html").value;
  document.querySelector("#installed").replaceChildren(template.content.cloneNode(true));
}</script></html>`;

export async function isolatedSites(context, origin, slug) {
  const host = "https://" + slug + ".invalid";
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.origin === host && url.pathname === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: hostHtml });
    if (url.origin === host && url.pathname === "/booking")
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<html lang="fr"><title>Réservation</title><main><h1>Réservation classique</h1></main></html>' });
    if (url.href === "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit")
      return route.fulfill({ contentType: "application/javascript", body:
        'window.turnstile={render(el,opts){opts.callback("synthetic-local-"+crypto.randomUUID());return "fixture"},remove(){}}' });
    if (url.origin === canonical && (url.pathname.startsWith("/r/") || url.pathname.startsWith("/_next/"))) {
      const response = await route.fetch({ url: origin + url.pathname + url.search, maxRedirects: 0 });
      return route.fulfill({ response });
    }
    return route.abort();
  });
  return host;
}

export async function audit(page, name) {
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  assert.deepEqual(await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id)), [], name);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
  await reviewCapture(page, process.env.GF12_CAPTURES, name);
}

export async function installOnHost(operator, visitor, origin, venue, width, host) {
  const prefix = venue.slug + "-" + width;
  await operator.setViewportSize({ width, height: 900 });
  await visitor.setViewportSize({ width, height: 900 });
  await operator.goto(origin + "/onboarding/" + venue.id);
  const copy = operator.getByRole("button", { name: "Copier le lien" });
  await copy.waitFor();
  await operator.getByLabel("Lien public").focus();
  await operator.keyboard.press("Tab");
  assert.ok(await copy.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== "none"));
  await audit(operator, prefix + "-operator");
  await visitor.goto(host);
  await visitor.getByRole("link", { name: "Réserver une table" }).click();
  await visitor.getByRole("heading", { name: "Réservation classique" }).waitFor();
  await visitor.goBack();
  const href = canonical + "/r/" + venue.slug;
  for (const [button, field, status] of [["Copier le lien", "#link", "Lien copié."], ["Copier le HTML", "#html", "HTML copié."]]) {
    await operator.bringToFront();
    await operator.getByRole("button", { name: button }).focus();
    await operator.keyboard.press("Enter");
    await operator.getByText(status, { exact: true }).waitFor();
    await visitor.bringToFront();
    await visitor.locator(field).focus();
    await visitor.keyboard.press("Control+v");
    assert.ok(await visitor.locator(field).inputValue());
  }
  assert.equal(await visitor.locator("#link").inputValue(), href);
  await visitor.getByRole("button", { name: "Appliquer" }).click();
  assert.equal(await visitor.getByRole("link", { name: "Réserver une table" }).getAttribute("href"), "/booking");
  const group = visitor.getByRole("link", { name: "Réserver pour un groupe" });
  assert.equal(await group.getAttribute("href"), href);
  await group.focus();
  await visitor.keyboard.press("Enter");
  await visitor.waitForURL(href);
  await visitor.getByRole("heading", { name: venue.name, exact: true }).waitFor();
  await visitor.locator("form button:enabled").waitFor();
  await audit(visitor, prefix + "-public");
}
