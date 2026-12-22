import { expect, test } from "@playwright/test";
import { SIMPLE_TRADE as T } from "../../src/copy/simpleTrade";
import { SIMPLE_GUARD_BPS } from "../../src/config/trading";

test.use({ reducedMotion: "reduce" });
for (const hasTouch of [false, true]) test.describe(hasTouch ? "touch" : "mouse", () => {
  test.use({ hasTouch });
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100]]) {
    test(`Simple price guard at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
      await page.goto("/trading/UnitVQ?view=simple");
      await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, text);
      for (const side of [T.buy, T.sell]) {
        const tab = page.getByRole("tab", { name: side, exact: true });
        if (hasTouch) await tab.tap();
        else await tab.click();
        const summary = page.getByText(T.guardLine(String(SIMPLE_GUARD_BPS / 100)), { exact: true });
        await summary.scrollIntoViewIfNeeded();
        const box = (await summary.boundingBox())!;
        expect.soft(box.height).toBeGreaterThanOrEqual(44);
        expect.soft(box.x).toBeGreaterThanOrEqual(0);
        expect.soft(box.x + box.width).toBeLessThanOrEqual(width + 1);
        await summary.press("Enter");
        await expect(page.getByText(T.guardMore)).toBeVisible();
        await expect(summary).toBeFocused();
        if (hasTouch) await summary.tap();
        else await summary.click();
        await expect(page.getByText(T.guardMore)).toBeHidden();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
    });
  }
});
