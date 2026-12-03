// Run only against the configured loopback fixture described in tests/integration/README.md.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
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
  await page.getByLabel("Email", { exact: true }).fill("browser@example.invalid");
  await page.getByLabel("Guests", { exact: true }).fill("12");
  await page.getByLabel("Requested date").fill("2099-06-01");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await page.getByText("We could not accept your inquiry.", { exact: false }).waitFor();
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
  assert.deepEqual(external, []);
  console.log("PASS configured form through local API");
} finally { await browser.close(); }
