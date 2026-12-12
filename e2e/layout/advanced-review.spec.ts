import { expect, test } from "@playwright/test";
import { ORDER_OPTIONS as O, SIMPLE_TRADE as S } from "../lib/words";
import { ORDER_READINESS } from "../../src/copy/orderReadiness";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [1280, 720, 100]]) {
  for (const stale of [false, true]) {
    test(`Advanced review ${stale ? "refresh" : "place"} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?advancedReview&text=${text}${stale ? "&stale&sell" : ""}`);
      const dialog = page.getByRole("dialog", { name: O.reviewTitle });
      await expect(dialog).toBeFocused();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const total = dialog.getByText("18014398509481986.5 VQ", { exact: true });
      await total.scrollIntoViewIfNeeded();
      await expect.soft(total).toBeInViewport({ ratio: 0.99, timeout: 600 });
      const label = dialog.getByText(O.limitValue, { exact: true });
      const caption = (await label.boundingBox())!;
      const value = (await total.boundingBox())!;
      if (width === 320) expect.soft(value.y).toBeGreaterThanOrEqual(caption.y + caption.height);
      else expect.soft(value.y).toBeCloseTo(caption.y, 0);
      // A short word such as "Value" should fit on one line.
      expect.soft(await label.evaluate(el => {
        const word = document.createRange();
        word.setStart(el.firstChild!, 0);
        word.setEnd(el.firstChild!, el.textContent!.indexOf(" "));
        return word.getClientRects().length;
      })).toBe(1);
      expect.soft(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const name of [ORDER_READINESS.retry, stale ? O.refreshReview : O.place, S.back]) {
        const button = dialog.getByRole("button", { name, exact: true });
        await page.keyboard.press("Tab");
        await expect(button).toBeFocused({ timeout: 1200 });
        const box = (await button.boundingBox())!;
        expect.soft(box.height, name).toBeGreaterThanOrEqual(44);
        expect.soft(box.width, name).toBeGreaterThanOrEqual(44);
        await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 600 });
      }
      await page.keyboard.press("Tab");
      await expect(dialog.getByRole("button", { name: ORDER_READINESS.retry })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(dialog.getByRole("button", { name: S.back, exact: true })).toBeFocused();
    });
  }
}
