import { expect, test } from "@playwright/test";
import { DEMO } from "../../src/copy/demo";
import { EXIT_RECOVERY } from "../../src/copy/exitRecovery";
import { HISTORY } from "../../src/copy/history";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { ORDER_OPTIONS } from "../../src/copy/orderOptions";
import { ORDER_READINESS } from "../../src/copy/orderReadiness";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce", hasTouch: true });

for (const theme of ["dark", "light"]) {
  for (const [width, text] of [[320, 200], [1280, 100]]) {
    test(`Trading brand and focus in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const open = async (params: string) => {
        await page.goto(`/e2e/layout/index.html?connected&text=${text}&${params}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        await page.evaluate(() => document.fonts.ready);
      };
      await open("marketsList&preciseLast");
      const main = page.getByRole("main");
      const ink = await page.evaluate(() => getComputedStyle(document.body).color);
      const glow = "rgba(230, 0, 122, 0.2)";
      const pair = main.getByRole("button", { name: "LONGASSETNAME/LONGQUOTENAME", exact: true });
      for (const link of [main.getByRole("link", { name: DEMO.enter }), pair]) {
        await expect.soft(link).toHaveCSS("color", ink, { timeout: 500 });
        await expect.soft(link).toHaveCSS("text-decoration-line", "underline", { timeout: 500 });
      }
      await pair.tap({ trial: true });
      await open("advancedRecent&longBook&sizingBalance=long&tradeHalted");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
      await page.keyboard.press("Tab");
      for (const control of [
        main.getByRole("combobox", { name: MARKET_SWITCH.label }),
        main.locator("[data-book-price=up]").first(),
        main.getByRole("table", { name: TERMINAL.recentTrades }),
      ]) {
        await control.focus();
        await expect(control).toBeFocused();
        const style = await control.evaluate(el => {
          const s = getComputedStyle(el);
          return [s.outlineWidth, s.outlineStyle, s.outlineColor, s.boxShadow];
        });
        expect.soft(style.slice(0, 3)).toEqual(["2px", "solid", ink]);
        expect.soft(style[3]).toContain(glow);
        if (await control.getAttribute("role") === "table") {
          // The sticky header can paint over an otherwise correct inset outline.
          await control.evaluate(el => el.scrollIntoView({ block: "center" }));
          for (const position of [0, 100]) {
            const exposed = await control.evaluate((el, top) => {
              el.scrollTop = top;
              const rect = el.getBoundingClientRect();
              return [rect.top + 1, rect.bottom - 1].map(y =>
                document.elementFromPoint(rect.x + rect.width / 2, y) === el);
            }, position);
            expect.soft(exposed, "both edges clear of header and rows").toEqual([true, true]);
          }
        }
      }
      const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      await form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") }).fill("2");
      if (width === 1280) {
        await expect(form.getByText(TERMINAL.active)).toBeVisible();
        expect.soft(await form.evaluate(el => getComputedStyle(el).boxShadow)).toContain(glow);
      }
      const slider = form.getByRole("slider", { name: ORDER_OPTIONS.share });
      await expect(slider).toBeEnabled();
      await slider.press("Home");
      await slider.press("ArrowRight");
      await expect(slider).toHaveAttribute("aria-valuetext", "1%");
      await expect.soft(slider).toHaveCSS("accent-color", "rgb(103, 69, 210)", { timeout: 500 });
      expect.soft(await slider.evaluate(el => getComputedStyle(el).appearance)).toBe("none");
      await slider.tap();
      await expect(slider).toHaveAttribute("aria-valuetext", /^(49|50|51)%$/);
      const notice = form.getByText(ORDER_READINESS.halted);
      await expect(notice).toBeVisible({ timeout: 1000 });
      await expect.soft(notice).toHaveCSS("color", ink);
      await expect.soft(notice).toHaveCSS("border-left-width", "2px");
      for (const action of [form.getByRole("button", { name: ORDER_READINESS.retry }),
        form.getByRole("link", { name: EXIT_RECOVERY.title })]) {
        await expect.soft(action).toHaveCSS("color", ink);
        await expect.soft(action).toHaveCSS("text-decoration-line", "underline");
        await action.tap({ trial: true });
      }
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    });
  }
}
