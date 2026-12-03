// Run only against the configured loopback fixture described in tests/integration/README.md.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { reviewCapture } from "./review-capture.mjs";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
async function exercise(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const capture = async state => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id)), []);
    await reviewCapture(page, process.env.INQUIRY_CAPTURE_DIR, width + "-" + state);
  };
  const external = [];
  let simulateFailure = true;
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.href === "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit")
      return route.fulfill({ contentType: "application/javascript", body:
        'window.turnstile={render(el,opts){opts.callback("synthetic-local-"+crypto.randomUUID());this.complete=opts.callback;return "fixture"},remove(){},reset(){this.complete("synthetic-local-"+crypto.randomUUID())}}' });
    if (url.origin === "http://127.0.0.1:3105") {
      if (simulateFailure && route.request().method() === "POST" && url.pathname.endsWith("/inquiry")) {
        simulateFailure = false;
        return route.fulfill({ status: 503, body: "" });
      }
      return route.continue();
    }
    external.push(url.origin);
    return route.abort();
  });
  await page.goto("http://127.0.0.1:3105/r/moss-and-millet");
  const email = page.getByLabel("Email", { exact: true });
  const button = page.getByRole("button", { name: "Send inquiry" });
  await page.locator("form button:enabled").waitFor();
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  await capture("initial");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.equal(await email.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== "none"), true);
  for (const id of ["inquiry-email","inquiry-guests","inquiry-date"]) {
    assert.ok(await page.locator("#" + id).evaluate(el => {
      const style = getComputedStyle(el);
      const fieldWidth = el.getBoundingClientRect().width;
      const parentWidth = el.parentElement.getBoundingClientRect().width;
      return style.borderTopStyle === "solid" && parseFloat(style.borderTopWidth) >= 1
        && Math.abs(fieldWidth - parentWidth) <= 1;
    }), id + " should have a solid border and fill its parent within 1 px");
  }
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").getAttribute("id"), "inquiry-guests");
  await button.focus();
  await page.keyboard.press("Enter");
  await page.getByText("Enter a valid email address.").waitFor();
  assert.equal(await page.locator(":focus").getAttribute("id"), "inquiry-email");
  assert.equal(await page.locator('[aria-invalid="true"][aria-describedby]').count(), 4);
  await capture("error");
  await page.getByLabel("Email", { exact: true }).fill("browser@example.invalid");
  await page.getByLabel("Guests", { exact: true }).fill("12");
  await page.getByLabel("Requested date").fill("2099-06-01");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await page.getByText("We could not accept your inquiry.", { exact: false }).waitFor();
  assert.equal(await email.inputValue(), "browser@example.invalid");
  assert.equal(await page.getByLabel("Guests", { exact: true }).inputValue(), "12");
  assert.equal(await page.getByLabel("Requested date").inputValue(), "2099-06-01");
  assert.ok(await page.getByRole("checkbox").isChecked());
  await capture("retry");
  // More failed proofs than the admission ceiling must leave room for a verified inquiry.
  for (let i = 0; i < 21; i++) {
    const denied = await page.request.post("http://127.0.0.1:3105/r/moss-and-millet/inquiry", {
      data: { email: "fixture@example.invalid", guests: 12, date: "2099-06-01", consent: true,
        website: "", key: crypto.randomUUID(), token: "invalid" },
    });
    assert.equal(denied.status(), 422);
  }
  const response = page.waitForResponse(r => r.request().method() === "POST" && r.url().endsWith("/inquiry"));
  await page.getByRole("button", { name: "Send inquiry" }).click();
  const accepted = await response;
  assert.equal(accepted.status(), 200);
  const fields = accepted.request().postDataJSON();
  const endpoint = accepted.url();
  for (const [change, expected] of [
    [{ token: "synthetic-local-" + crypto.randomUUID() }, 200], [{ token: "invalid" }, 422], [{ tenant_id: "fixture-other" }, 422],
    [{ website: "filled" }, 422], [{ key: crypto.randomUUID() }, 409],
  ]) {
    const retry = await page.request.post(endpoint, { data: { ...fields, ...change } });
    assert.equal(retry.status(), expected);
  }
  await page.getByText("Your inquiry was received.").waitFor();
  assert.equal(await page.locator(":focus").innerText(), "Your inquiry was received.");
  await capture("receipt");
  assert.deepEqual(external, []);
  await page.close();
  console.log("PASS configured form through local API");
}
try { for (const width of [375, 1280]) await exercise(width); } finally { await browser.close(); }
