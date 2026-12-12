import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [900, 720, 100], [1024, 720, 100], [1280, 720, 100]]) {
  test(`Advanced waiting rows at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?advancedWaiting&connected&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const waiting = main.getByRole("button", { name: TERMINAL.waitingTrades, exact: true });
    await expect(waiting).toBeVisible({ timeout: 2500 });
    await waiting.focus();
    for (const name of [TERMINAL.waitingTrades, TERMINAL.orderHistory, TERMINAL.tradeHistory, TERMS.funds]) {
      if (name !== TERMINAL.waitingTrades) await page.keyboard.press("Tab");
      const button = main.getByRole("button", { name, exact: true });
      await expect(button).toBeFocused();
      await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 500 });
      if (text === 200) expect.soft(await button.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(26);
      expect.soft((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect.soft(await button.evaluate(el => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
    }
    const cancel = main.getByRole("button", { name: TERMINAL.cancel, exact: true });
    await cancel.focus();
    await expect(cancel).toBeInViewport({ ratio: 0.99 });
    const row = cancel.locator("xpath=ancestor::div[contains(@class, 'grid')][1]");
    await expect(row).toContainText("9,007,199,254,740,993.000001");
    await expect(row).toContainText("0.000000000001");
    const geometry = await row.evaluate(el => {
      const cells = Array.from(el.children);
      const boxes = cells.map(cell => cell.getBoundingClientRect());
      return {
        stacked: boxes.every((box, i) => !i || box.top >= boxes[i - 1].bottom),
        across: boxes.every((box, i) => !i || box.left >= boxes[i - 1].right),
        fits: el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().left >= 0,
      };
    });
    if (width === 320 || width === 1024) {
      expect.soft(geometry.stacked).toBe(true);
      const headings = await main.getByRole("columnheader").allTextContents();
      expect(headings).toHaveLength(6);
      const labels = await row.getByRole("cell").evaluateAll(cells =>
        cells.map(cell => getComputedStyle(cell, "::before").content));
      expect(labels).toEqual(headings.map(label => JSON.stringify(label)));
    }
    if (width === 900) expect.soft(geometry.across).toBe(true);
    expect.soft(geometry.fits).toBe(true);
    expect.soft(await row.evaluate(el => Array.from(el.children).every(cell =>
      cell.scrollWidth <= cell.clientWidth && cell.getBoundingClientRect().right <= innerWidth))).toBe(true);
  });
}

test("the single cancellation warning uses the full width beneath the action", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?advancedWaiting&connected&blockedCancel&text=200");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const alert = main.getByRole("table", { name: TERMINAL.waitingTrades }).getByRole("alert");
  await expect(alert).toBeVisible();
  expect(await alert.evaluate(el => el.clientWidth >= el.parentElement!.clientWidth - 1)).toBe(true);
});
