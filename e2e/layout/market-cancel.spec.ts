import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TRADE_VIEW } from "../../src/copy/tradeView";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [1280, 720, 100]]) {
  test(`market cancellation at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?marketCancel&connected&text=${text}`);
    const action = { name: TERMINAL.marketCancel("Unit/VQ"), exact: true };
    const trigger = page.getByRole("button", action);
    await expect(trigger).toBeEnabled();
    expect.soft((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
    await expect(dialog).toBeFocused();
    const keep = dialog.getByRole("button", { name: TERMINAL.keep });
    for (const button of [dialog.getByRole("button", { name: "Close" }), keep, dialog.getByRole("button", action)]) {
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      const box = (await button.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 700 });
    }
    expect.soft(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Shift+Tab");
    await expect(keep).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}
