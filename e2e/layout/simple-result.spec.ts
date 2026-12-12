import { expect, test } from "@playwright/test";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMS } from "../../src/copy/terms";
import { DEVICE_TRADE } from "../../src/copy/deviceTrade";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [390, 200]]) {
  for (const [reason, labels] of [
    ["InsufficientFunds", [TERMS.funds, SIMPLE_TRADE.tryAgain]],
    ["MarketDisabled", [TERMS.markets]],
    ["lost", [SIMPLE_TRADE.viewHistory]],
    ["OutOfScopeMarket", [DEVICE_TRADE.manage, DEVICE_TRADE.markets]],
  ] as const) {
    test(`Simple result ${reason} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 568 });
      await page.goto(`/e2e/layout/index.html?result=${reason}&text=${text}`);
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: SIMPLE_TRADE.done })).toBeFocused();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const label of [SIMPLE_TRADE.done, ...labels]) {
        const control = dialog.getByRole(label === SIMPLE_TRADE.done || label === SIMPLE_TRADE.tryAgain ? "button" : "link",
          { name: label, exact: true });
        await control.scrollIntoViewIfNeeded();
        const box = (await control.boundingBox())!;
        expect.soft(box.height, label).toBeGreaterThanOrEqual(44);
        expect.soft(box.width, label).toBeGreaterThanOrEqual(44);
        expect.soft(box.x, label).toBeGreaterThanOrEqual(0);
        expect.soft(box.x + box.width, label).toBeLessThanOrEqual(width);
        await expect.soft(control).toBeInViewport({ ratio: 0.99, timeout: 500 });
      }
      const headline = dialog.getByText(reason === "lost" ? SIMPLE_TRADE.unknownResult : SIMPLE_TRADE.failedBuy, { exact: true });
      await headline.scrollIntoViewIfNeeded();
      await expect.soft(headline).toBeInViewport({ ratio: 0.99, timeout: 500 });
      expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await dialog.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(-1);
    });
  }
}
