import { expect, test } from "@playwright/test";
import { SIMPLE_TRADE as T } from "../../src/copy/simpleTrade";
import { SIMPLE_GUARD_BPS } from "../../src/config/trading";

test.use({ reducedMotion: "reduce" });
for (const hasTouch of [false, true]) test.describe(hasTouch ? "touch" : "mouse", () => {
  test.use({ hasTouch });
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100]]) {
    test(`Simple price guard at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
      await page.goto("/trading/UnitVQ?view=simple");
      await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, text);
      for (const side of [T.buy, T.sell]) {
        const tab = page.getByRole("tab", { name: side, exact: true });
        if (hasTouch) await tab.tap();
        else await tab.click();
        const summary = page.getByText(T.guardLine(String(SIMPLE_GUARD_BPS / 100)), { exact: true });
        await summary.scrollIntoViewIfNeeded();
        const box = (await summary.boundingBox())!;
        expect.soft(box.height).toBeGreaterThanOrEqual(44);
        expect.soft(box.x).toBeGreaterThanOrEqual(0);
        expect.soft(box.x + box.width).toBeLessThanOrEqual(width + 1);
        await summary.press("Enter");
        await expect(page.getByText(T.guardMore)).toBeVisible();
        await expect(summary).toBeFocused();
        if (hasTouch) await summary.tap();
        else await summary.click();
        await expect(page.getByText(T.guardMore)).toBeHidden();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
    });
  }
});

for (const theme of ["dark", "light"]) {
  for (const touch of [true, false]) test.describe(`${theme} ${touch ? "touch" : "keyboard"}`, () => {
    test.use({ hasTouch: touch, reducedMotion: "reduce" });
    for (const side of [T.buy, T.sell]) test(`Simple price recovery preserves the amount and focus on ${side}`, async ({ page }) => {
      const width = touch ? 320 : 1280;
      await page.setViewportSize({ width, height: 720 });
      await page.addInitScript(value => localStorage.setItem("nova-theme", value), theme);
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      let release!: () => void;
      const wait = new Promise<void>(resolve => { release = resolve; });
      let loaded = false;
      await page.route("**/fixture-simple-book", async route => {
        if (!loaded) {
          await wait;
          await route.fulfill({ status: 503 });
        } else {
          await route.fulfill({ json: { asks: [["2", "1000"]], bids: [["1", "1000"]] } });
        }
      });
      await page.goto("/trading/UnitVQ?view=simple&bookFixture=1");
      if (touch) await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      const main = page.getByRole("main");
      const field = main.getByRole("textbox").first();
      const tab = main.getByRole("tab", { name: side, exact: true });
      if (touch) await tab.tap();
      else await tab.press("Enter");
      await field.fill("30");
      const loading = main.getByText(T.gettingPrices, { exact: true });
      await expect(loading).toBeVisible();
      await expect.soft(loading).toHaveAttribute("role", "status", { timeout: 700 });
      await expect.soft(field).toHaveAttribute("aria-invalid", "false", { timeout: 700 });
      await expect(field).toHaveAccessibleDescription(T.gettingPrices);
      release();
      const retry = main.getByRole("button", { name: T.retryPrices });
      await expect(retry).toBeVisible({ timeout: 3000 });
      await expect(field).toBeFocused();
      await expect(field).toHaveAccessibleDescription(T.pricesUnavailable + " " + T.retryPrices);
      await expect(field).toHaveAttribute("aria-invalid", "false");
      await expect(loading).toHaveCount(0);
      await retry.scrollIntoViewIfNeeded();
      const rect = (await retry.boundingBox())!;
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      loaded = true;
      if (touch) await retry.tap();
      else await retry.press("Enter");
      await expect(retry).toHaveCount(0);
      await expect(main.getByText(/^about [\d.]+ (Unit|VQ)$/)).toBeVisible();
      await expect(field).toHaveValue("30");
      await expect(field).toBeFocused();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  });
}
