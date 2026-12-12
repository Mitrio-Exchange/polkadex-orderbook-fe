import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { UNLOCK } from "../../src/copy/unlock";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [1280, 720, 100]]) {
  test(`cancel unlock at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?singleCancel&lockedCancel&connected&text=${text}`);
    const trigger = page.getByRole("main").getByRole("button", { name: TERMINAL.cancel, exact: true }).nth(1);
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: UNLOCK.title });
    const field = dialog.getByLabel(UNLOCK.password, { exact: true });
    await expect(field).toBeFocused();
    await field.fill("wrong");
    const dismiss = dialog.getByRole("button", { name: UNLOCK.notNow });
    const submit = dialog.getByRole("button", { name: UNLOCK.unlock, exact: true });
    for (const control of [field, dismiss, submit]) {
      if (control !== field) await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
      await control.scrollIntoViewIfNeeded();
      await expect.soft(control).toBeInViewport({ ratio: 0.99, timeout: 600 });
      const box = (await control.boundingBox())!;
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
    }
    expect.soft(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("alert")).toHaveText(UNLOCK.wrongPassword);
    await expect.soft(field).toBeFocused({ timeout: 600 });
    await expect.soft(field).toHaveAccessibleDescription(/cancel this order/i, { timeout: 600 });
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await dismiss.click();
    await expect(trigger).toBeFocused();
  });
}

test("password correction stays visible after the viewport shrinks and Tab stays inside", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?singleCancel&lockedCancel&connected&text=200");
  const trigger = page.getByRole("main").getByRole("button", { name: TERMINAL.cancel, exact: true }).first();
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: UNLOCK.title });
  const field = dialog.getByLabel(UNLOCK.password, { exact: true });
  await field.fill("wrong");
  await page.setViewportSize({ width: 320, height: 280 });
  await page.keyboard.press("Enter");
  const error = dialog.getByRole("alert");
  await expect(error).toHaveText(UNLOCK.wrongPassword);
  await expect.soft(field).toBeInViewport({ ratio: 0.99, timeout: 800 });
  await expect.soft(error).toBeInViewport({ ratio: 0.99, timeout: 800 });
  await page.keyboard.press("Shift+Tab");
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: UNLOCK.unlock, exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
