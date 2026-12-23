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

test("a matching history update retires a pending unlock and returns focus to Done", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?recoverOrder&lockedCancel");
  await page.getByRole("button", { name: "Check trade status" }).press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("match-saved-order")));
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 1500 });
  const done = page.getByRole("button", { name: "Done" });
  await expect(done).toBeFocused();
  await expect(done).toHaveAccessibleDescription(/we found.*trading service.*request ended.*not proof from the network/i);
});

test("a replacement request discards the earlier unlock and can open its own", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?recoverOrder&lockedCancel");
  const check = page.getByRole("button", { name: "Check trade status" });
  await check.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate(() => {
    window.addEventListener("dismiss-layout-unlock", () => document.body.dataset.dismissed = "yes", { once: true });
    window.dispatchEvent(new Event("replace-saved-order"));
  });
  await expect(page.locator("body")).toHaveAttribute("data-dismissed", "yes", { timeout: 1500 });
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 1500 });
  await expect(check).toBeFocused();
  await check.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a failed read during unlock returns focus to retry and then the saved trade", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/e2e/layout/index.html?recoverOrder&lockedCancel&text=200");
  const check = page.getByRole("button", { name: "Check trade status" });
  await check.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("fail-saved-order")));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const retry = page.getByRole("button", { name: "Read saved trade again" });
  await expect.soft(retry).toBeFocused({ timeout: 1500 });
  await expect.soft(retry).toBeInViewport({ timeout: 1000 });
  await retry.press("Enter");
  await expect(check).toBeFocused({ timeout: 1500 });
  await expect(check).toBeInViewport({ timeout: 1000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
});

for (const control of ["summary", "a"]) {
  test(`a read failure removes the focused ${control} and leads to retry`, async ({ page }) => {
    await page.goto("/e2e/layout/index.html?recoverOrder");
    const target = page.locator("section").locator(control);
    await target.focus();
    await expect(target).toBeFocused();
    await page.evaluate(() => window.dispatchEvent(new Event("fail-saved-order")));
    await expect(page.getByRole("button", { name: "Read saved trade again" })).toBeFocused({ timeout: 1500 });
  });
}

for (const action of ["done", "unlock"]) {
  test(`returns focus to the market after the last trade disappears during ${action}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/e2e/layout/index.html?recoverOrder&lockedCancel&text=200");
    if (action === "done") {
      await page.evaluate(() => window.dispatchEvent(new Event("match-saved-order")));
      await page.getByRole("button", { name: "Done" }).press("Enter");
    } else {
      await page.getByRole("button", { name: "Check trade status" }).press("Enter");
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.evaluate(() => window.dispatchEvent(new Event("clear-saved-order")));
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Check your last trade" })).toHaveCount(0);
    const resume = page.getByRole("button", { name: "Resume market" });
    await expect(resume).toBeFocused({ timeout: 1500 });
    await expect(resume).toBeInViewport();
  });
}
