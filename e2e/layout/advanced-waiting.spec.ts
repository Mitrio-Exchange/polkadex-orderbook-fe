import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [1280, 720, 100]]) {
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
      expect.soft((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect.soft(await button.evaluate(el => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
    }
    const cancel = main.getByRole("button", { name: TERMINAL.cancel, exact: true });
    await cancel.focus();
    await expect(cancel).toBeInViewport({ ratio: 0.99 });
    const row = cancel.locator("xpath=ancestor::div[contains(@class, 'grid')][1]");
    await expect(row).toContainText("9,007,199,254,740,993.000001");
    await expect(row).toContainText("0.000000000001");
    expect.soft(await row.evaluate(el => Array.from(el.children).every(cell =>
      cell.scrollWidth <= cell.clientWidth && cell.getBoundingClientRect().right <= innerWidth))).toBe(true);
  });
}
