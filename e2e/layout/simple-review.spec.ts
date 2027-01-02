import { expect, test } from "@playwright/test";
import { SIMPLE_TRADE as T } from "../../src/copy/simpleTrade";
import { ORDER_READINESS } from "../../src/copy/orderReadiness";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [390, 568, 200], [640, 360, 100]]) {
  for (const side of ["buy", "sell"]) {
    test(`Simple review ${side} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?review=${side}&text=${text}${side === "buy" ? "&funded" : ""}`);
      const dialog = page.getByRole("dialog");
      const confirm = side === "buy" ? T.buyButton("Unit") : T.sellButton("Unit");
      await expect(dialog.getByRole("button", { name: confirm })).toBeFocused();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const label of [T.back, ORDER_READINESS.retry, confirm]) {
        const button = dialog.getByRole("button", { name: label, exact: true });
        await page.keyboard.press("Tab");
        await expect(button).toBeFocused();
        const box = (await button.boundingBox())!;
        expect.soft(box.height, label).toBeGreaterThanOrEqual(44);
        expect.soft(box.width, label).toBeGreaterThanOrEqual(44);
        await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 500 });
      }
      const balance = dialog.getByText(/123456789\.123456 VQ/);
      if (side === "buy") {
        await balance.scrollIntoViewIfNeeded({ timeout: 1500 });
        await expect(balance).toBeInViewport({ ratio: 0.99 });
      } else {
        await expect(balance).toHaveCount(0);
      }
      await expect(dialog.locator("dd")).toHaveCount(3);
      for (const item of await dialog.locator("h2, dt, dd").all()) {
        await item.scrollIntoViewIfNeeded();
        await expect.soft(item).toBeInViewport({ ratio: 0.99, timeout: 500 });
        expect.soft(await item.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      }
      expect(await dialog.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(-1);
    });
  }
}

for (const side of ["buy", "sell"]) {
  for (const key of ["Enter", "Space"]) {
    test(`Simple review activation requires a fresh ${key} for ${side}`, async ({ page }) => {
      await page.goto(`/e2e/layout/index.html?review=${side}&activate`);
      const opener = page.getByRole("button", { name: side === "buy" ? "Buy" : "Sell", exact: true });
      await opener.focus();
      await page.keyboard.down(key);
      // A native button opens on Space release, unlike Enter.
      if (key === "Space") await page.keyboard.up(key);
      const dialog = page.getByRole("dialog", { name: "Review trade" });
      const confirm = dialog.getByRole("button", { name: side === "buy" ? T.buyButton("Unit") : T.sellButton("Unit") });
      await expect(confirm).toBeFocused();
      if (key === "Space") {
        // Hold Space on the opener while a pointer opens the sheet.
        await page.keyboard.press("Escape");
        await expect(opener).toBeFocused();
        await page.keyboard.down(key);
        await opener.click();
        await expect(confirm).toBeFocused();
      }
      await page.keyboard.down(key);
      await page.keyboard.down(key);
      await page.keyboard.up(key);
      const count = page.locator("[data-confirmations]");
      await expect(count).toHaveText("0", { timeout: 600 });
      await expect(confirm).toBeFocused();
      await page.keyboard.press(key);
      await expect(count).toHaveText("1");
    });
  }
}

test("Simple review activation stays open after a double click on Buy", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/e2e/layout/index.html?review=buy&activate");
  const opener = page.getByRole("button", { name: "Buy", exact: true });
  await opener.dblclick();
  const review = page.getByRole("dialog", { name: "Review trade" });
  await expect(review).toBeVisible({ timeout: 800 });
  await expect(page.locator("[data-confirmations]")).toHaveText("0");
  await expect(review.getByRole("button", { name: T.buyButton("Unit") })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await opener.click();
  await review.getByRole("button", { name: T.back }).click();
  await expect(opener).toBeFocused();
});

test("Simple review activation ignores a second click landing directly on Confirm", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/e2e/layout/index.html?review=sell&activate");
  const opener = page.getByRole("button", { name: "Sell", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Review trade" });
  const confirm = dialog.getByRole("button", { name: T.sellButton("Unit") });
  await expect(confirm).toBeFocused();
  await page.evaluate(() => document.fonts.ready);
  const box = (await confirm.boundingBox())!;
  await dialog.getByRole("button", { name: T.back }).click();
  await opener.evaluate((el, r) => {
    Object.assign(el.style, { position: "fixed", left: r.x + "px", top: r.y + "px",
      width: r.width + "px", height: r.height + "px" });
  }, box);
  await opener.dblclick();
  await expect(confirm).toBeFocused();
  const count = page.locator("[data-confirmations]");
  await expect(count).toHaveText("0", { timeout: 600 });
  await confirm.click();
  await expect(count).toHaveText("1");
});
