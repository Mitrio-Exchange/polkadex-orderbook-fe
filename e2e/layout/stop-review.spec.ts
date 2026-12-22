import { expect, test, type Locator } from "@playwright/test";

test.use({ hasTouch: true });

async function target(button: Locator) {
  const rect = await button.boundingBox();
  expect.soft(rect?.height).toBeGreaterThanOrEqual(44);
  expect.soft(rect?.width).toBeGreaterThanOrEqual(44);
}

for (const [width, height, text] of [[320, 480, 200], [1280, 720, 100]]) {
  test(`reviews and leaves a stop by keyboard at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?follow&stopReview&text=${text}`);
    await page.getByRole("button", { name: "Show waiting trades" }).click();
    const stop = page.getByRole("button", { name: "Stop trade" });
    await target(stop);
    await stop.press("Enter");
    const panel = page.getByRole("dialog", { name: "Stop the rest of this trade?" });
    await expect(panel).toBeFocused();
    await expect(panel).toHaveCSS("transform", "none");
    await expect.soft.poll(() => panel.evaluate(el => el.getBoundingClientRect().top >= 0 &&
      el.getBoundingClientRect().bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1), { timeout: 1500 }).toBe(true);
    const confirm = panel.getByRole("button", { name: "Stop the rest" });
    const back = panel.getByRole("button", { name: "Keep waiting" });
    await target(confirm); await target(back);
    await page.keyboard.press("Shift+Tab");
    await expect(back).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(stop).toBeFocused();
    await stop.press("Enter");
    await expect(panel).toBeFocused();
    await expect(panel).toHaveCSS("transform", "none");
    await page.keyboard.press("Tab");
    await expect(confirm).toBeFocused();
    await expect.soft(confirm).toHaveAccessibleDescription(/Sell.*Trade 23.*2.123456789123456789.*Some may trade/i, { timeout: 500 });
    await page.keyboard.press("Enter");
    const done = panel.getByRole("button", { name: "Back to waiting trades" });
    await target(done);
    await expect.soft(done).toHaveAccessibleDescription(/Trade 23.*could not tell/i, { timeout: 500 });
    await page.keyboard.press("Tab");
    await expect(done).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(stop).toBeFocused();
  });
}
