// Isolated visual fixture: only the view response is simulated. Real Auth runs in local-auth.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { reviewCapture } from "./review-capture.mjs";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:3108";
const require = createRequire(import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const slug of ["cedar-room", "blue-kettle"]) {
    const {id,name,profile} = JSON.parse(await readFile("fixtures/onboarding/" + slug + ".json","utf8"));
    for (const width of [375,1280]) {
      const page = await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"});
      const path = "/onboarding/" + id;
      let published = false;
      const href = "https://fixture.invalid/r/" + slug;
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || route.request().method() !== "GET") return route.abort();
        if (url.pathname === path + "/view") return route.fulfill({json:{
          installation: published ? {href, html:'<a href="' + href + '">Réserver pour un groupe</a>'} : null,
          name, initials:profile.monogram, description:profile.description, palette:profile.palette,
          sans:profile.typography === "sans", tableImage:profile.image === "table", groups:profile.groupSettings,
        }});
        return route.continue();
      });
      await page.goto(origin + path);
      await page.getByRole("heading",{name,exact:true}).waitFor();
      assert.equal(await page.locator("form").count(),0);
      await reviewCapture(page, process.env.GF08_SCREENSHOTS, slug + "-" + width + "-arrival");
      await page.keyboard.press("Tab");
      assert.equal(await page.locator(":focus").innerText(),"Skip to group details");
      await page.keyboard.press("Enter");
      assert.equal(await page.locator(":focus").getAttribute("id"),"group-details");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run()).violations.map(v=>v.id)),[]);
      await page.locator("img").evaluate(image => image.decode());
      await reviewCapture(page, process.env.GF08_SCREENSHOTS, slug + "-" + width + "-details");
      console.log("PASS",slug,width,"keyboard, axe and layout");
      assert.equal(await page.getByRole("button", {name:"Copier le lien"}).count(), 0);
      published = true;
      await page.reload();
      const copy = page.getByRole("button", {name:"Copier le lien"});
      await copy.waitFor();
      await page.getByLabel("Lien public").focus();
      await page.keyboard.press("Tab");
      assert.ok(await copy.evaluate(el => el === document.activeElement));
      await reviewCapture(page, process.env.GF08_SCREENSHOTS, slug + "-" + width + "-integration");
      await page.keyboard.press("Enter");
      await page.getByText("Lien copié.", {exact:true}).waitFor();
      await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run()).violations.map(v=>v.id)),[]);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.close();
    }
  }
} finally { await browser.close(); }
