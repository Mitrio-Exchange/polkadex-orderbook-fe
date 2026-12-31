import { expect, test } from "@playwright/test";
import { AMOUNT_INPUT } from "../../src/copy/amountInput";
import { HISTORY } from "../../src/copy/history";
import { ORDER_OPTIONS as O } from "../../src/copy/orderOptions";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    for (const text of [100, 200]) {
      test(`Advanced full price after moving to Amount at ${width}px in ${theme} at ${text}%`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(`/e2e/layout/index.html?connected&sizingBalance=long&longBook&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        await page.evaluate(() => document.fonts.ready);
        for (const buy of [true, false]) {
          if (!buy && width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
          const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
          await form.getByRole("button", { name: O.limit, exact: true }).click();
          const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), exact: true });
          const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit"), exact: true });
          const raw = text === 200 ? "1234567890123456.12" : "0001234567890123456.123456789012345600";
          const full = price.locator("..").getByText(raw + " VQ", { exact: true });
          await price.fill(raw);
          await price.press("Tab");
          await amount.fill("3.1");
          await expect(amount).toBeFocused();
          await expect(price).toHaveValue(raw);
          const box = await price.evaluate(el => ({
            field: el.clientWidth, content: el.scrollWidth, overflow: getComputedStyle(el).textOverflow,
          }));
          expect(box.content).toBeGreaterThan(box.field);
          expect.soft(box.overflow, `${box.content}px in ${box.field}px`).toBe("ellipsis");
          await expect.soft(full).toBeVisible({ timeout: 500 });
          await expect.soft(price).toHaveAccessibleDescription(new RegExp(raw.replace(".", "\\.") + " VQ$"), { timeout: 500 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await expect(page.getByRole("dialog")).toHaveCount(0);

          await price.fill(raw + "x");
          await expect(price).toHaveAccessibleDescription(AMOUNT_INPUT.price.format);
          await expect(full).toHaveCount(0);
          for (const value of ["2.10", ""]) {
            await price.fill(value);
            await expect(price).toHaveValue(value);
            await expect(price).not.toHaveAttribute("aria-describedby", /.+/);
            await expect(full).toHaveCount(0);
          }
          await price.fill(raw);
          await form.getByRole("button", { name: O.market, exact: true }).click();
          await expect(price).toHaveCount(0);
          await expect(form.getByText(raw + " VQ", { exact: true })).toHaveCount(0);
          await expect(amount).toHaveValue("3.1");
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }
      });
    }
  }
}
