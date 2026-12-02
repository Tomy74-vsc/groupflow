// Against the local production build: pnpm start --hostname 127.0.0.1 --port 3104
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const cases = [
  ["moss-and-millet", "Moss & Millet", "8–24 guests"],
  ["plum-parlour", "Plum Parlour", "6–16 guests"],
  ["tidal-lantern", "Tidal Lantern", "10–40 guests"],
  ["sleeping-orchard", "Group dining is paused"],
  ["unknown-group", "Group dining page not found"],
];
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    for (const [slug, heading, guests] of cases) {
      const response = await page.goto(`http://127.0.0.1:3104/r/${slug}`);
      assert.equal(response.status(), slug === "unknown-group" ? 404 : 200);
      await page.getByRole("heading", { name: heading, exact: true, level: 1 }).waitFor();
      assert.equal(await page.locator("form,input,textarea").count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (guests) {
        await page.getByText(guests, { exact: true }).waitFor();
        const details = page.getByRole("region", { name: "Plan your gathering" });
        const header = await page.locator("header").boundingBox();
        const card = await details.boundingBox();
        assert.ok(width < 768 ? card.y >= header.y + header.height : card.x >= header.x + header.width);
        await page.keyboard.press("Tab");
        assert.equal(await page.locator(":focus").innerText(), "Skip to group details");
        assert.ok(await page.locator(":focus").evaluate(el => getComputedStyle(el).outlineStyle !== "none"));
        await page.keyboard.press("Enter");
        assert.equal(await page.locator(":focus").getAttribute("id"), "group-details");
      }
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      const violations = await page.evaluate(async () => (await window.axe.run()).violations);
      assert.deepEqual(violations.map(v => [v.id, v.nodes.map(n => n.target)]), []);
      console.log(`PASS ${width}px /r/${slug}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
