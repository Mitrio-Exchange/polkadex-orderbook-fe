import { expect, test, type Locator } from "@playwright/test";
import { DEVICE_SETUP as T } from "../../src/copy/deviceSetup";
import { SETUP_REVIEW as S } from "../../src/copy/setupReview";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [640, 100]]) {
  test(`device setup controls at ${width}px with ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 568 });
    await page.goto(`/e2e/layout/index.html?setup&text=${text}`);
    const dialog = page.getByRole("dialog");
    const action = (name: string) => dialog.getByRole("button", { name, exact: true });
    await expect(action(S.confirm)).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    async function measure(control: Locator) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      const label = await control.evaluate(el => el.textContent || el.tagName);
      expect.soft(box.width, label).toBeGreaterThanOrEqual(44);
      expect.soft(box.height, label).toBeGreaterThanOrEqual(44);
      expect.soft(box.x, label).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width, label).toBeLessThanOrEqual(width);
    }
    for (const control of [dialog.locator("summary"), action(S.confirm), action(S.changeLimits)]) await measure(control);
    await action(S.changeLimits).tap();
    const coin = dialog.getByRole("combobox");
    await expect.soft(coin).toBeFocused({ timeout: 500 });
    await measure(coin);
    const fields = dialog.getByRole("textbox");
    await expect(fields).toHaveCount(2);
    for (const field of await fields.all()) await measure(field);
    for (const name of [T.sponsored, T.direct]) {
      const label = dialog.getByRole("radio", { name }).locator("..");
      await measure(label);
      await label.tap();
      await expect(dialog.getByRole("radio", { name })).toBeChecked();
    }
    await measure(action(T.back));
    await measure(action(T.review));
    await action(T.review).tap();
    const heading = dialog.getByRole("region", { name: S.title }).getByRole("heading", { name: S.title });
    await expect(heading).toBeVisible();
    await expect.soft(heading).toBeFocused({ timeout: 500 });
    await expect.soft(heading).toBeInViewport({ timeout: 500 });
    await page.keyboard.press("Tab");
    await expect.soft(dialog.locator("summary")).toBeFocused({ timeout: 500 });
  });
}
