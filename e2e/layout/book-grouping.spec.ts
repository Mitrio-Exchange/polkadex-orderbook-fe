import { expect, test } from "@playwright/test";
import { HISTORY } from "../../src/copy/history";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";
import { contrast } from "./contrast";

for (const theme of ["dark", "light"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100], [1280, 200], [1280, 400]]) {
    test(`Advanced grouping stays readable in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(`/e2e/layout/index.html?connected&text=${text}`);
      await page.evaluate(theme => document.documentElement.setAttribute("data-theme", theme), theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
      const pair = main.getByRole("combobox", { name: MARKET_SWITCH.label });
      const sell = main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true });
      if (width === 320) await sell.click();
      const amount = (name: string) => main.getByRole("group", { name, exact: true })
        .getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      if (width === 1280) await amount(TERMINAL.buyForm).fill("1");
      await amount(TERMINAL.sellForm).fill("2");
      await expect(grouping).toHaveValue("1");
      await expect(grouping.getByRole("option")).toHaveText(["1x", "10x", "100x"]);
      await grouping.click();
      await page.keyboard.press("Escape");
      await grouping.selectOption({ label: "100x" });
      await expect(grouping).toHaveValue("100");
      await page.evaluate(() => document.fonts.ready);
      // A closed native select hides clipped characters even when scrollWidth fits.
      const room = await grouping.evaluate((el: HTMLSelectElement) => {
        const natural = el.cloneNode(true) as HTMLSelectElement;
        natural.value = el.value;
        natural.style.cssText = "position:absolute;visibility:hidden;max-width:none;width:max-content";
        el.after(natural);
        const needed = natural.getBoundingClientRect().width;
        natural.remove();
        return el.getBoundingClientRect().width - needed;
      });
      expect.soft(room, "show all of 100x beside the native arrow").toBeGreaterThanOrEqual(-1);
      // The layout market has no deep-book terms. Its failure must not lock
      // the selector or discard the price stream when returning to 1x.
      await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
      // Native arrow-key menus differ by platform. Use type-ahead and
      // confirm the selected option before returning to the raw book.
      await grouping.focus();
      await page.keyboard.type("10x");
      await expect(grouping).toHaveValue("10", { timeout: 1000 });
      await grouping.selectOption({ label: "1x" });
      await expect(grouping).toHaveValue("1");
      await expect(main.getByText(TERMINAL.deepError)).toHaveCount(0);
      if (width === 1280) {
        await expect(main.getByRole("group", { name: TERMINAL.sellForm, exact: true }).getByText(TERMINAL.active)).toBeVisible();
      }
      await grouping.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(grouping).toBeFocused();
      await expect(pair).toHaveValue("native-local:7");
      await expect(amount(TERMINAL.sellForm)).toHaveValue("2");
      if (width === 1280) await expect(amount(TERMINAL.buyForm)).toHaveValue("1");
      else await expect(sell).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const info = await grouping.evaluate((select: HTMLSelectElement) => {
        const style = getComputedStyle(select);
        const box = select.getBoundingClientRect();
        return {
          text: style.color, fill: style.backgroundColor, scheme: style.colorScheme,
          border: style.borderTopColor, outline: style.outlineColor,
          outlineStyle: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth),
          borderWidth: parseFloat(style.borderTopWidth), width: box.width, height: box.height,
          outlineFits: box.top >= 4 && box.bottom <= innerHeight - 4,
          fits: box.left >= 0 && box.right <= innerWidth && select.scrollWidth <= select.clientWidth + 1,
          options: Array.from(select.options, option => {
            const css = getComputedStyle(option);
            return [css.color, css.backgroundColor];
          }),
        };
      });
      expect(info.fits).toBe(true);
      expect.soft(info.outlineFits, "leave the full keyboard outline in view").toBe(true);
      expect(Math.min(info.width, info.height)).toBeGreaterThanOrEqual(44);
      expect.soft(contrast(info.text, info.fill)).toBeGreaterThanOrEqual(4.5);
      expect.soft(info.scheme).toBe(theme);
      expect.soft(info.outlineStyle).toBe("solid");
      expect.soft(info.outlineWidth).toBeGreaterThanOrEqual(2);
      expect.soft(info.borderWidth).toBeGreaterThanOrEqual(1);
      const card = theme === "dark" ? "rgb(19, 20, 25)" : "rgb(255, 255, 255)";
      expect.soft(contrast(info.outline, card)).toBeGreaterThanOrEqual(3);
      expect.soft(contrast(info.border, card)).toBeGreaterThanOrEqual(3);
      for (const [label, fill] of info.options) {
        expect.soft(contrast(label, fill === "rgba(0, 0, 0, 0)" ? info.fill : fill)).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100], [1280, 200], [1280, 400]]) {
    test(`Advanced book labels and device warnings scale in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(`/e2e/layout/index.html?connected&longBook&blockedCancel&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const heading = main.locator("[data-book-heading] + div");
      const price = heading.getByText(HISTORY.tradePrice, { exact: true });
      const size = heading.getByText(TERMINAL.size, { exact: true });
      const warnings = main.getByRole("group", { name: TERMINAL.buyForm, exact: true })
        .or(main.getByRole("group", { name: TERMINAL.sellForm, exact: true }))
        .getByRole("alert").filter({ hasText: "Check this device" });
      await expect(warnings).toHaveCount(width === 1280 ? 2 : 1);
      await expect(warnings.first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const label of [price, size, ...await warnings.all()]) {
        const metrics = await label.evaluate(el => {
          const box = el.getBoundingClientRect();
          return {
            font: parseFloat(getComputedStyle(el).fontSize),
            fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1,
          };
        });
        expect.soft(metrics.font).toBeGreaterThanOrEqual(12 * text / 100);
        expect.soft(metrics.fits).toBe(true);
      }
      for (const caption of [price, size]) {
        const lines = await caption.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        });
        expect.soft(lines).toBe(1);
      }
      const left = (await price.boundingBox())!;
      const right = (await size.boundingBox())!;
      expect.soft(left.x + left.width).toBeLessThanOrEqual(right.x + 1);
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
}
