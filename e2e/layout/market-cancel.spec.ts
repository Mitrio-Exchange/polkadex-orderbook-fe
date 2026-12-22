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
    await expect(dialog.getByRole("button", action)).toHaveAccessibleDescription(
      [TERMINAL.marketCount(1, "Unit/VQ"), TERMINAL.marketScope, TRADE_VIEW.losePlace].join(" "), { timeout: 1200 },
    );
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

test("long market cancellation labels scale and wrap inside a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?marketCancel&connected&longMarket");
  const action = { name: TERMINAL.marketCancel("LONGASSETNAME/LONGQUOTENAME"), exact: true };
  const trigger = page.getByRole("button", action);
  const initial = await trigger.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const fits = (el: Element) => el.getBoundingClientRect().right <= 320 && el.scrollWidth <= el.clientWidth;
  expect.soft(await trigger.evaluate(fits)).toBe(true);
  expect.soft(await trigger.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(initial * 2);
  await trigger.click();
  const dialog = page.getByRole("dialog");
  for (const button of [dialog.getByRole("button", action), dialog.getByRole("button", { name: TERMINAL.keep })]) {
    expect.soft(await button.evaluate(fits)).toBe(true);
    expect.soft(await button.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(initial * 2);
  }
  const keep = (await dialog.getByRole("button", { name: TERMINAL.keep }).boundingBox())!;
  const confirm = (await dialog.getByRole("button", action).boundingBox())!;
  expect.soft(confirm.y).toBeGreaterThanOrEqual(keep.y + keep.height);
  expect.soft(await dialog.evaluate(fits)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
