// Browser-only layout fixtures. This check does not exercise database authorization.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const origin = "http://127.0.0.1:3107";
const tenant = "00000000-0000-4000-8000-000000000001";
const row = { id:"00000000-0000-4000-8000-000000000011", party_size:18, requested_date:"2027-01-15", status:"new" };
const name = "Juniper Hall";
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium"});
try {
  for (const width of [375,1280]) {
    const page = await browser.newPage({viewport:{width,height:850}});
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname !== "/dashboard/data") return route.continue();
      const json = url.searchParams.has("inquiry") ? {name,detail:{...row,contact_email:"guest@example.invalid"}, notes:[]} :
        url.searchParams.has("tenant") ? {name,rows:[row],more:false} : {tenants:[{id:tenant,name}]};
      await route.fulfill({json});
    });
    await page.goto(origin + "/dashboard");
    await page.getByRole("link",{name}).focus();
    await page.keyboard.press("Enter");
    for (const view of ["list","detail"]) {
      if (view === "detail") {
        await page.getByRole("link",{name:row.requested_date}).focus();
        await page.keyboard.press("Enter");
        await page.getByRole("button",{name:"Add note"}).waitFor();
      } else await page.getByRole("table").waitFor();
      await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
      const problems = await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id));
      assert.deepEqual(problems,[]);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.DASHBOARD_CAPTURES) {
        await mkdir(process.env.DASHBOARD_CAPTURES,{recursive:true});
        await page.screenshot({path:`${process.env.DASHBOARD_CAPTURES}/${view}-${width}.png`,fullPage:true});
      }
      console.log("PASS",view,width,"keyboard navigation, axe, viewport fit");
    }
    await page.close();
  }
} finally { await browser.close(); }
