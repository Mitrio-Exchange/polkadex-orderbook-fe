import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100]]) {
  test(`startup recovery at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/e2e/layout/index.html?startupFailure&text=${text}`);
    const main = page.getByRole("main");
    const retry = main.getByRole("button", { name: "Check both links again" });
    await expect(retry).toBeVisible();
    const exit = main.getByRole("link", { name: "Take coins out directly" });
    const help = main.getByRole("link", { name: "Get help" });
    for (const control of [retry, exit, help]) {
      await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
      const box = (await control.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
      await expect(control).toBeInViewport();
    }
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(main).toHaveAccessibleName(/could not check/i, { timeout: 500 });
    await expect(retry).toHaveAccessibleDescription(/reloads the page.*History/i);
  });
}
