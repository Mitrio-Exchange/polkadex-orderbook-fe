import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [1280, 720, 100]]) {
  test(`single cancellation at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?singleCancel&connected&text=${text}`);
    const controls = page.getByRole("main").getByRole("button", { name: TERMINAL.cancel, exact: true });
    await expect(controls).toHaveCount(2);
    await controls.first().focus();
    for (const index of [0, 1]) {
      const button = controls.nth(index);
      if (index) await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      await expect.soft(button).toHaveAccessibleDescription(new RegExp("order " + (61 + index), "i"), { timeout: 500 });
      await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 700 });
      const box = (await button.boundingBox())!;
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(await button.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await page.keyboard.press("Shift+Tab");
    await expect(controls.first()).toBeFocused();
  });
}

test("pending cancellation wraps inside a narrow cell", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?singleCancel&connected&singlePending&text=200");
  const button = page.getByRole("button", { name: TERMINAL.cancellingOne }).first();
  await expect(button).toBeDisabled();
  expect.soft(await button.evaluate(el => el.scrollWidth <= el.clientWidth &&
    el.parentElement!.clientWidth === 64 && el.getBoundingClientRect().width <= 64)).toBe(true);
  await expect.soft(button).toHaveAccessibleDescription(/order 61/i, { timeout: 500 });
  await expect(button).toHaveAttribute("aria-busy", "true", { timeout: 500 });
});
