import { expect, test } from "@playwright/test";

test("book prices keep touch and keyboard access with long values at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/e2e/layout/index.html?bookRows");
  const bestAsk = page.getByRole("button", { name: "Use ask price 1 VQ", exact: true });
  const bestBid = page.getByRole("button", { name: "Use bid price 9007199254740993.02 VQ" });
  await expect(bestAsk).toBeVisible();
  await expect(bestBid).toBeVisible();
  await expect.soft(bestAsk).toBeInViewport({ timeout: 600 });
  await expect.soft(bestBid).toBeInViewport({ timeout: 600 });
  const farAsk = page.getByRole("button", { name: "Use ask price 9007199254740993.02 VQ" });
  await expect.soft(farAsk).not.toBeInViewport({ timeout: 600 });
  await farAsk.focus();
  await expect(farAsk).toBeInViewport();
  await bestAsk.focus();
  await expect(bestAsk).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(bestBid).toBeFocused();
  await expect.soft(bestBid).not.toHaveCSS("box-shadow", "none", { timeout: 600 });
  for (const size of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, size);
    for (const row of [bestAsk, bestBid]) {
      const box = (await row.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
      expect.soft(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    const cells = bestBid.locator("span");
    const left = (await cells.first().boundingBox())!;
    const right = (await cells.last().boundingBox())!;
    expect.soft(right.x - left.x - left.width).toBeGreaterThanOrEqual(4);
    await expect(cells.first()).toHaveText("9,007,199,254,740,993.02");
    await expect(cells.last()).toHaveText("12,345,678,901,234,567,890.1234");
    expect.soft(await cells.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth))).toBe(true);
  }
});
