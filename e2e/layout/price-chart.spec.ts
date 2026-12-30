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
    if (label === CHART_COPY.stale) {
      expect.soft(await message.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(24);
    }
    await message.scrollIntoViewIfNeeded();
    await expect(message).toBeInViewport({ ratio: 1 });
  }
});

test("a busy feed keeps its delay across keyboard interval changes at double text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.clock.install();
  await page.goto("/e2e/layout/index.html?priceChart&busyChart&connected&text=200");
  const warning = page.getByRole("alert");
  await expect(warning).toContainText(/price.*busy/i);
  await page.getByRole("button", { name: "1D", exact: true }).press("Enter");
  await page.clock.fastForward(60_000);
  await expect(warning).toBeVisible({ timeout: 1000 });
  await page.clock.fastForward(61_000);
  const chart = page.getByRole("img", { name: /PDEX/ });
  await expect(chart).toBeVisible();
  await page.clock.fastForward(61_000);
  await expect(chart).toHaveAccessibleDescription(/paused.*busy/i, { timeout: 1000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    test(`chart references follow text size through pauses and interval changes at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.addInitScript(() => {
        const paint = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (...args) {
          this.canvas.dataset.labelSize = this.font.match(/([\d.]+)px/)?.[1] ?? "";
          if (/^\d\d:\d\d$/.test(args[0])) {
            const half = this.measureText(args[0]).width / 2;
            this.canvas.dataset.timeFits = String(args[1] >= half - 1 && args[1] + half <= this.canvas.clientWidth + 1);
          }
          paint.apply(this, args);
        };
      });
      await page.clock.install();
      await page.goto("/e2e/layout/index.html?priceChart&connected&longChart");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const chart = page.getByRole("img", { name: /PDEX\/USDT.*1h/ });
      await expect(chart).toBeVisible();
      const summary = page.getByText("Candle closes", { exact: true });
      const list = page.getByRole("region", { name: /PDEX\/USDT.*1h/ });
      // Repeat after shrinking the card. A prior font measurement must not
      // push the only remaining time tick over either edge.
      for (const scale of [1, 2, 4, 2, 4]) {
        await page.evaluate(n => document.documentElement.style.fontSize = `${n * 100}%`, scale);
        if (scale === 4) {
          await page.setViewportSize({ width: 768, height: 720 });
          await expect.poll(() => chart.evaluate(el => el.clientWidth)).toBeGreaterThan(600);
          await page.setViewportSize({ width, height: 720 });
        }
        // Both the bottom time scale and right price scale must draw at the new size.
        const minimum = width === 320 && scale === 4 ? 18 : 12 * scale;
        await expect.poll(() => chart.locator("canvas[data-label-size]").evaluateAll(
          (nodes, minimumSize) => nodes.map(n => Number(n.getAttribute("data-label-size")))
            .filter(size => size >= minimumSize).length, minimum
        ), { timeout: 2500 }).toBeGreaterThanOrEqual(2);
        await expect.poll(() => chart.locator("canvas[data-time-fits]").evaluate(el =>
          Number(el.getAttribute("data-label-size")))).toBe(Math.min(12 * scale, Math.floor((await chart.evaluate(el => el.clientWidth)) / 11)));
        await expect.soft(chart.locator("canvas[data-time-fits]")).toHaveAttribute("data-time-fits", "true", { timeout: 1200 });
        // Wait until the library's ResizeObserver has sized the actual plot,
        // including its price axis, to match the new viewport.
        await expect.poll(() => chart.evaluate(el => el.querySelector("table")!.clientWidth - el.clientWidth))
          .toBeLessThanOrEqual(0);
        const card = page.locator("[data-price-chart]");
        expect.soft(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        if (scale === 1) {
          await expect(summary).toBeVisible({ timeout: 1500 });
          await summary.focus();
          await page.keyboard.press("Enter");
        }
        await expect(summary).toBeFocused();
        await expect(list).toBeVisible();
        expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await summary.evaluate(el => getComputedStyle(el).outlineStyle)).toBe("solid");
        const heading = list.getByText("PDEX/USDT 1h");
        expect.soft(await heading.evaluate(el => {
          const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          while (text.nextNode()) {
            const start = text.currentNode.textContent!.indexOf("USDT");
            if (start < 0) continue;
            const range = document.createRange();
            range.setStart(text.currentNode, start);
            range.setEnd(text.currentNode, start + 4);
            return range.getClientRects().length;
          }
          return 0;
        })).toBe(1);
        await expect(list.locator("dd")).toHaveText(["0.0000000125 USDT", "0.000000011 USDT"]);
        await expect(list.locator("time")).toHaveText(["2025-09-21 19:00:00", "2025-09-21 16:00:00"]);
        expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        expect(await list.locator("dd").first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12 * scale);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect((await chart.locator("canvas").first().boundingBox())!.width).toBeGreaterThan(48);
      }
      await page.clock.fastForward(61_000);
      await expect(list).toHaveAccessibleDescription(CHART_COPY.stale);
      expect.soft(await chart.evaluate(el => el.closest("[data-price-chart]")!.scrollWidth <= el.clientWidth)).toBe(true);
      await expect(page.getByText(TRADE_VIEW.gaps)).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(list).toBeFocused();
      await page.clock.fastForward(61_000);
      await expect(list.locator("dd").first()).toHaveText("0.000000013 USDT");
      await expect(list).toBeFocused();
      await expect(list).not.toHaveAttribute("aria-describedby");
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Space");
      await expect(list).toBeHidden();
      const daily = page.getByRole("button", { name: "1D", exact: true });
      await daily.press("Enter");
      await expect(daily).toBeFocused();
      await expect(page.getByRole("img", { name: /PDEX\/USDT.*1D/ })).toBeVisible();
      await expect(page.getByText(TRADE_VIEW.gaps)).toHaveCount(0);
      await summary.click();
      await expect(page.getByRole("region", { name: /PDEX\/USDT.*1D/ }).locator("dd")).toHaveText(["1.23456789 USDT"]);
    });
  }
}
