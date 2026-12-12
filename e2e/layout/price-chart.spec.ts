import { TRADE_VIEW } from "../../src/copy/tradeView";
import { expect, test } from "@playwright/test";
import { CHART_COPY } from "../../src/copy/chart";

test.use({ reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [1280, 100]]) {
  test(`chart controls at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/e2e/layout/index.html?priceChart&connected&text=${text}`);
    const group = page.getByRole("group", { name: CHART_COPY.interval });
    const intervals = group.getByRole("button");
    await expect(intervals).toHaveCount(4);
    const retry = page.getByRole("button", { name: CHART_COPY.retry });
    await retry.scrollIntoViewIfNeeded();
    await expect(retry).toBeInViewport({ ratio: 1 });
    await page.getByRole("alert").scrollIntoViewIfNeeded();
    await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
    await intervals.first().focus();
    for (const action of [...await intervals.all(), retry]) {
      await expect(action).toBeFocused();
      const box = (await action.boundingBox())!;
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
      await action.click({ trial: true, timeout: 2000 });
      if (action !== retry) await page.keyboard.press("Tab");
    }
    await page.keyboard.press("Enter");
    await expect(group.getByRole("button", { pressed: true })).toBeFocused({ timeout: 1500 });
  });
}

test("automatic recovery preserves focus and leaves room for price gaps at double text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.clock.install();
  await page.goto("/e2e/layout/index.html?priceChart&recoverChart&connected&text=200");
  await page.getByRole("button", { name: CHART_COPY.retry }).focus();
  await page.clock.fastForward(61_000);
  const group = page.getByRole("group", { name: CHART_COPY.interval });
  await expect(group.getByRole("button", { pressed: true })).toBeFocused({ timeout: 2000 });
  await page.clock.fastForward(61_000);
  const chart = page.getByRole("img", { name: /PDEX/ });
  await expect(chart).toBeVisible();
  expect((await chart.boundingBox())!.height).toBeGreaterThanOrEqual(180);
  for (const label of [CHART_COPY.stale, TRADE_VIEW.firstPrice, TRADE_VIEW.gaps]) {
    const message = page.getByText(label, { exact: true });
    await message.scrollIntoViewIfNeeded();
    await expect(message).toBeInViewport({ ratio: 1 });
  }
});
