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

for (const [change, target] of [
  ["receipt", "Close saved result"], ["replacement", "Check this trade"],
  ["unreadable", "Read saved requests again"], ["removed", "Show waiting trades"],
]) {
  test(`a saved stop ${change} during unlock releases the prompt and moves focus`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/e2e/layout/index.html?follow&savedStop&lockedCancel&text=200");
    await page.getByRole("button", { name: "Check this trade" }).press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.evaluate(detail => {
      window.addEventListener("dismiss-layout-unlock", () => document.body.dataset.dismissed = "yes", { once: true });
      window.dispatchEvent(new CustomEvent("change-saved-stop", { detail }));
    }, change);
    await expect(page.locator("body")).toHaveAttribute("data-dismissed", "yes", { timeout: 1500 });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const action = page.getByRole("button", { name: target });
    await expect(action).toBeFocused();
    if (change === "replacement") {
      await expect(action).toHaveAccessibleDescription(/Trade 24/);
      await action.press("Enter");
      await expect(page.getByRole("dialog")).toBeVisible();
    }
  });
}

for (const outcome of ["success", "failure"]) {
  test(`a saved stop read keeps focus and runs once through ${outcome}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/e2e/layout/index.html?follow&savedStop&checkRead&text=200");
    const check = page.getByRole("button", { name: "Check this trade" });
    await check.press("Enter");
    const busy = page.getByRole("button", { name: "Checking this trade..." });
    await expect(busy).toBeFocused({ timeout: 1200 });
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await expect(page.locator("body")).toHaveAttribute("data-checks", "1");
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent("change-saved-stop", { detail })), outcome);
    await expect(check).toBeFocused();
    await expect(check).toHaveAccessibleDescription(outcome === "success" ? /still lists the trade as waiting/i : /could not check/i);
    await expect(check).toBeInViewport({ timeout: 1200 });
    await page.keyboard.press("Enter");
    await expect(page.locator("body")).toHaveAttribute("data-checks", "2");
  });
}

for (const blur of [false, true]) {
  test(`a busy saved stop disappears with focus ${blur ? "released" : "retained"}`, async ({ page }) => {
    await page.goto("/e2e/layout/index.html?follow&savedStop&checkRead");
    await page.getByRole("button", { name: "Check this trade" }).press("Enter");
    const busy = page.getByRole("button", { name: "Checking this trade..." });
    await expect(busy).toBeFocused();
    if (blur) await busy.blur();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("change-saved-stop", { detail: "removed" })));
    await expect(busy).toHaveCount(0);
    const next = page.getByRole("button", { name: "Show waiting trades" });
    if (blur) await expect(next).not.toBeFocused();
    else await expect(next).toBeFocused({ timeout: 1200 });
  });
}
