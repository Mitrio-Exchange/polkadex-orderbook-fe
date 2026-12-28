import { expect, test } from "@playwright/test";
import { DEVICE_ACCESS as T } from "../../src/copy/deviceAccess";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const text of [100, 200]) {
  test(`linked limits fit at 320px and ${text}% text and open by touch and keyboard`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/e2e/layout/index.html?permissions&text=${text}`);
    const summary = page.locator("main summary");
    await expect.soft(summary).toHaveAccessibleName(T.details + " Device 2", { timeout: 1500 });
    await page.evaluate(() => document.fonts.ready);
    await summary.scrollIntoViewIfNeeded();
    const box = (await summary.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    const raw = page.getByText(T.rawPerOrder);
    await summary.tap();
    await expect(raw).toBeVisible();
    expect(await page.locator("main").evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    await summary.focus();
    await page.keyboard.press("Space");
    await expect(raw).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(raw).toBeVisible();
    await expect(summary).toBeFocused();
  });
}
