import { expect, test } from "@playwright/test";
import { SIMPLE_TRADE as T } from "../../src/copy/simpleTrade";
import { ORDER_READINESS } from "../../src/copy/orderReadiness";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [390, 568, 200], [640, 360, 100]]) {
  for (const side of ["buy", "sell"]) {
    test(`Simple review ${side} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?review=${side}&text=${text}${side === "buy" ? "&funded" : ""}`);
      const dialog = page.getByRole("dialog");
      const confirm = side === "buy" ? T.buyButton("Unit") : T.sellButton("Unit");
      await expect(dialog.getByRole("button", { name: confirm })).toBeFocused();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const label of [T.back, ORDER_READINESS.retry, confirm]) {
        const button = dialog.getByRole("button", { name: label, exact: true });
        await page.keyboard.press("Tab");
        await expect(button).toBeFocused();
        const box = (await button.boundingBox())!;
        expect.soft(box.height, label).toBeGreaterThanOrEqual(44);
        expect.soft(box.width, label).toBeGreaterThanOrEqual(44);
        await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 500 });
      }
      const balance = dialog.getByText(/123456789\.123456 VQ/);
      if (side === "buy") {
        await balance.scrollIntoViewIfNeeded({ timeout: 1500 });
        await expect(balance).toBeInViewport({ ratio: 0.99 });
      } else {
        await expect(balance).toHaveCount(0);
      }
      await expect(dialog.locator("dd")).toHaveCount(3);
      for (const item of await dialog.locator("h2, dt, dd").all()) {
        await item.scrollIntoViewIfNeeded();
        await expect.soft(item).toBeInViewport({ ratio: 0.99, timeout: 500 });
        expect.soft(await item.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      }
      expect(await dialog.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(-1);
    });
  }
}
