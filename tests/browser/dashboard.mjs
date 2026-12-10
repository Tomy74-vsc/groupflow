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
    const visibleRow = width === 375 ? { ...row, requested_date: null } : row;
    const dateLabel = visibleRow.requested_date ?? "Flexible date";
    let failNote = true;
    let status = "new";
    const notes = [];
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname !== "/dashboard/data") return route.continue();
      if (route.request().method() === "POST") {
        const input = route.request().postDataJSON();
        if (input.kind === "status" && input.previous !== status) return route.fulfill({status:409,json:null});
        if (input.kind === "note" && failNote) {
          failNote = false;
          return route.fulfill({status:503,json:null});
        }
        if (input.kind === "note") notes.push({id:"1",body:input.value});
        else status = input.value;
        return route.fulfill({json:null});
      }
      const json = url.searchParams.has("inquiry") ? {name,detail:{...visibleRow,status,contact_email:"guest@example.invalid"}, notes} :
        url.searchParams.has("tenant") ? {name,rows:[visibleRow],more:false} : {tenants:[{id:tenant,name}]};
      await route.fulfill({json});
    });
    await page.goto(origin + "/dashboard");
    await page.getByRole("link",{name}).focus();
    await page.keyboard.press("Enter");
    for (const view of ["list","detail","conflict","error","recovered"]) {
      if (view === "detail") {
        await page.getByRole("link",{name:dateLabel}).focus();
        await page.keyboard.press("Enter");
        await page.getByRole("button",{name:"Add note"}).waitFor();
        await page.getByRole("heading",{name:"Inquiry for " + dateLabel}).waitFor();
      } else if (view === "list") await page.getByRole("table").waitFor();
      else if (view === "conflict") {
        await page.getByLabel(/New note/).fill("Please confirm the seating plan.");
        status = "in_progress";
        await page.getByLabel("Inquiry status").selectOption("closed");
        await page.getByRole("button",{name:"Save status"}).click();
        await page.locator("form").getByRole("alert").waitFor();
        assert.ok(await page.locator("form").getByRole("alert").evaluate(el=>el===document.activeElement));
      } else if (view === "error") {
        await page.getByRole("button",{name:"Refresh status"}).click();
        await page.getByText("Current status loaded.").waitFor();
        assert.equal(await page.getByLabel("Inquiry status").inputValue(),"in_progress");
        await page.getByRole("button",{name:"Add note"}).click();
        await page.locator("form").getByRole("alert").waitFor();
        assert.ok(await page.locator("form").getByRole("alert").evaluate(el=>el===document.activeElement));
        assert.equal(await page.getByLabel(/New note/).inputValue(),"Please confirm the seating plan.");
      } else {
        await page.getByRole("button",{name:"Add note"}).click();
        await page.getByRole("listitem").filter({hasText:"Please confirm the seating plan."}).waitFor();
        assert.equal(await page.getByLabel(/New note/).inputValue(),"");
      }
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
