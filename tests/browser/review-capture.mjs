import { mkdir } from "node:fs/promises";
import { join } from "node:path";

// Use a private directory outside the checkout. Preserve keyboard position for the next assertion.
export async function reviewCapture(page, directory, name, animations = "disabled") {
  if (!directory) return;
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, image => image.decode()));
  });
  const focus = await page.evaluateHandle(() => document.activeElement);
  const position = await page.evaluate(() => [scrollX, scrollY]);
  const capture = async suffix => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: join(directory, name + suffix + ".png"), animations });
  };
  try {
    if (await focus.evaluate(el => el !== document.body && el.matches(":focus-visible"))) {
      await capture("-focus");
    }
    await focus.evaluate(el => el.blur());
    await capture("-neutral");
  } finally {
    await focus.evaluate(el => el.focus({ preventScroll: true }));
    await page.evaluate(([x, y]) => scrollTo(x, y), position);
    await focus.dispose();
  }
}
