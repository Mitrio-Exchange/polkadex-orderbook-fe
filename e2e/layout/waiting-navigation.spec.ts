import { expect, test } from "@playwright/test";
import { WAITING_TRADES as T } from "../../src/copy/waitingTrades";

test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

for (const text of [100, 200, 400]) {
  test(`navigates waiting trades on a touch phone at ${text}% text`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`/e2e/layout/index.html?follow&manyTrades&text=${text}`);
    await page.getByRole("button", { name: T.show }).tap();
    const list = page.getByRole("group", { name: T.title, exact: true });
    const more = list.getByRole("button", { name: T.more });
    const refresh = list.getByRole("button", { name: T.refresh });
    const manage = list.getByRole("link", { name: T.manage });
    const history = list.getByRole("link", { name: T.history });
    for (const control of [more, refresh, manage, history]) {
      await expect(control).toBeVisible();
      const rect = (await control.boundingBox())!;
      expect.soft(rect.height).toBeGreaterThanOrEqual(44);
      expect.soft(rect.width).toBeGreaterThanOrEqual(44);
      expect.soft(rect.x + rect.width).toBeLessThanOrEqual(320);
    }
    for (const id of ["12", "2"]) {
      await more.press("Enter");
      const first = list.getByRole("group", { name: T.trade(id), exact: true });
      await expect(first).toBeFocused({ timeout: 1500 });
      await expect(first).toBeInViewport();
      await page.keyboard.press("Tab");
      await expect(first.getByRole("button", { name: T.follow })).toBeFocused();
    }
    await expect(more).toHaveCount(0);
    await refresh.press("Enter");
    const checking = list.getByRole("button", { name: T.checking });
    await expect(checking).toBeVisible();
    await expect.soft(checking).toBeFocused({ timeout: 1000 });
    await expect(checking).toBeDisabled();
    await page.keyboard.press("Enter");
    await page.evaluate(() => window.dispatchEvent(new Event("finish-waiting-read")));
    await expect(refresh).toBeFocused({ timeout: 1500 });
    await page.keyboard.press("Tab");
    await expect(manage).toBeFocused();
    await expect(manage).toHaveAccessibleDescription(T.draft);
    await page.keyboard.press("Tab");
    await expect(history).toBeFocused();
    await expect(history).toHaveAccessibleDescription(T.draft);
    expect(errors).toEqual([]);
  });
}
