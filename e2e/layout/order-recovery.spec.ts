import { expect, test } from "@playwright/test";

for (const [width, text] of [[320, 100], [320, 200], [1280, 100]]) {
  test(`trade recovery controls at ${width}px with ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const url = `/e2e/layout/index.html?recoverOrder&lockedCancel&text=${text}`;
    await page.goto(url);
    const details = page.locator("summary");
    const check = page.getByRole("button", { name: "Check trade status" });
    await details.press("Enter");
    await expect(page.getByText("native_local:4294967295")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(check).toBeFocused();
    await check.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(check).toBeFocused();
    for (const control of [details, check, page.getByRole("link", { name: "View History" })]) {
      await expect(control).toBeVisible();
      expect.soft(await control.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    }
    expect.soft(await page.locator("section").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.goto(url + "&readError");
    const refresh = page.getByRole("button", { name: "Read saved trade again" });
    await expect(refresh).toBeVisible();
    expect(await refresh.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  });
}
