import { expect, test } from "@playwright/test";
import { MOVE_FUNDS } from "../../src/copy/moveFunds";
import { ADD_FUNDS } from "../../src/copy/addFunds";

const longId = "local:340282366920938463463374607431768211455";
test.use({ hasTouch: true, reducedMotion: "reduce" });

for (const theme of ["dark", "light"]) {
  for (const [width, text] of [[320, 100], [320, 200], [375, 200], [768, 100], [1280, 100]]) {
    test(`Transfer coin identity in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const open = async (mode: string) => {
        await page.goto(`/e2e/layout/index.html?connected&transferCoin=${mode}&text=${text}`);
        await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
        await page.evaluate(() => document.fonts.ready);
      };
      const coin = page.getByRole("main").getByRole("combobox", { name: MOVE_FUNDS.coin });
      const check = async (label: string) => {
        await expect(coin).toHaveValue(label);
        const name = `UNIT (${label})`;
        await expect(coin.locator("option:checked")).toHaveText(name);
        const visible = coin.locator("..").locator("span").filter({ hasText: name });
        await expect(visible).toBeVisible({ timeout: 1500 });
        const lines = await visible.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Array.from(range.getClientRects(), rect => ({
            left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
          }));
        });
        expect(lines.length).toBeGreaterThan(0);
        if (label === "native") expect.soft(lines.length, "keep the short ID together").toBeLessThanOrEqual(2);
        const box = (await coin.boundingBox())!;
        for (const line of lines) {
          expect(line.left).toBeGreaterThanOrEqual(box.x - 1);
          expect(line.right).toBeLessThanOrEqual(box.x + box.width + 1);
          expect(line.top).toBeGreaterThanOrEqual(box.y - 1);
          expect(line.bottom).toBeLessThanOrEqual(box.y + box.height + 1);
        }
        const value = (await visible.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(value.x).toBeGreaterThanOrEqual(box.x);
        expect(value.y).toBeGreaterThanOrEqual(box.y);
        expect(value.y + value.height).toBeLessThanOrEqual(box.y + box.height + 1);
        expect(value.x + value.width).toBeLessThanOrEqual(box.x + box.width + 1);
        expect(await visible.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
          el.scrollHeight <= el.clientHeight + 1 && parseFloat(getComputedStyle(el).fontSize) >=
          parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.875)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      };
      await open("send");
      await check("native");
      await coin.tap();
      await page.keyboard.press("Escape");
      await expect(coin).toBeFocused();
      // Native select Home and End differ by platform. Type the shared initial to cycle matches.
      await coin.press("u");
      await expect(coin).toBeFocused();
      await check(longId);
      const frame = coin.locator("..");
      await expect(frame).toHaveCSS("outline-width", "2px");
      await expect(frame).toHaveCSS("outline-color", await page.evaluate(() => getComputedStyle(document.body).color));
      await coin.press("u");
      await check("native");
      await open("fixed");
      await expect(coin).toBeDisabled();
      await check(longId);
      await open("loading");
      await expect(coin).toHaveValue("");
      await expect(coin.locator("..")).toContainText(ADD_FUNDS.loadingCoin);
      const loading = coin.locator("..").locator("span").filter({ hasText: ADD_FUNDS.loadingCoin });
      await expect(loading).toBeVisible();
      expect.soft(await loading.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length;
      }), "keep the loading words intact").toBeLessThanOrEqual(2);
    });
  }
}
