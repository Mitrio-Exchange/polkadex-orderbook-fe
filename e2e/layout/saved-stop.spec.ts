import { expect, test } from "@playwright/test";

for (const [width, text] of [[320, 100], [320, 200], [1280, 100]]) {
  test(`saved stop retry and final close at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/e2e/layout/index.html?follow&savedStop&stopReadError&text=${text}`);
    const retry = page.getByRole("button", { name: "Read saved requests again" });
    await expect(retry).toBeVisible();
    expect.soft(await retry.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await retry.press("Enter");
    const close = page.getByRole("button", { name: "Close saved result" });
    await expect(close).toBeVisible();
    expect.soft(await close.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await expect.soft(close).toBeFocused({ timeout: 1200 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await close.press("Enter");
    await expect(page.getByRole("button", { name: "Show waiting trades" })).toBeFocused({ timeout: 1200 });
  });
}

test("dismissing unlock returns to the saved stop check", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?follow&savedStop&lockedCancel");
  const check = page.getByRole("button", { name: "Check this trade" });
  await check.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(check).toBeFocused({ timeout: 1200 });
});
