import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [1280, 720, 100]]) {
  test(`Advanced recent trades at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?advancedRecent&connected&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const panel = main.getByRole("region", { name: TERMINAL.recentTrades });
    await expect(panel.getByText("123,456,789.25", { exact: true })).toBeVisible();
    const table = panel.getByRole("table", { name: TERMINAL.recentTrades });
    await expect(table).toBeVisible({ timeout: 1000 });
    await table.scrollIntoViewIfNeeded();
    await table.focus();
    await expect(table).toBeFocused();
    await expect(table.getByRole("columnheader")).toHaveCount(2);
    const cells = table.getByRole("cell");
    await expect(cells).toHaveCount(40);
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await cells.evaluateAll(items => items.every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
    const scrolled = table.evaluate(el => new Promise(done => el.addEventListener("scrollend", () => done(true), { once: true })));
    await page.keyboard.press("End");
    await expect(cells.last()).toBeInViewport({ ratio: 0.99 });
    await expect(table.getByRole("columnheader").first()).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => table.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    // Home is lost when it is pressed before the browser has finished the scroll to the end.
    await scrolled;
    await page.keyboard.press("Home");
    await expect(cells.first()).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => table.evaluate(el => el.scrollTop)).toBe(0);
    await page.keyboard.press("ArrowDown");
    await expect(table).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(table).not.toBeFocused();
  });
}

test("long units do not cover the last trade when text doubles on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?advancedRecent&connected&text=200&longTradeUnits");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const table = main.getByRole("table", { name: TERMINAL.recentTrades });
  await table.scrollIntoViewIfNeeded();
  await table.focus();
  await page.keyboard.press("End");
  const last = table.getByRole("cell").last();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  const heading = table.getByRole("columnheader").last();
  await expect(heading).toContainText("WWWWWWWWWWWW");
  const box = (await heading.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await last.boundingBox())!.y);
});
