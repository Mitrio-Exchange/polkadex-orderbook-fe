import { expect, test } from "@playwright/test";
import { ADD_FUNDS } from "../../src/copy/addFunds";
import { EXIT_RECOVERY } from "../../src/copy/exitRecovery";
import { FUNDS } from "../../src/copy/funds";

for (const theme of ["dark", "light"]) {
  for (const [width, text] of [[320, 200], [1280, 100]]) {
    test(`Funds route colours and keyboard focus in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const open = async (route: string) => {
        await page.goto(`/e2e/layout/index.html?connected&text=${text}&${route}`);
        await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
        await page.evaluate(() => document.fonts.ready);
        await page.keyboard.press("Tab");
      };
      await open("funds");
      const main = page.getByRole("main");
      const ink = await page.evaluate(() => getComputedStyle(document.body).color);
      const check = async (name: string) => {
        const link = main.getByRole("link", { name, exact: true });
        await link.focus();
        await expect(link).toBeFocused();
        const style = await link.evaluate(el => {
          const css = getComputedStyle(el);
          return [css.color, css.textDecorationLine, css.outlineWidth, css.outlineColor];
        });
        expect.soft(style, name).toEqual([ink, "underline", "2px", ink]);
      };
      for (const name of [FUNDS.history, EXIT_RECOVERY.title, "Add UNIT (native)", FUNDS.device]) await check(name);
      await open("addFunds");
      for (const name of [ADD_FUNDS.inWallet, ADD_FUNDS.anotherNetwork]) {
        const title = main.getByText(name, { exact: true });
        expect.soft(await title.evaluate(el => getComputedStyle(el).textDecorationLine)).toBe("underline");
      }
      const copy = main.getByRole("button", { name: ADD_FUNDS.copyAddress });
      await copy.focus();
      await page.keyboard.press("Tab");
      await expect(main.getByRole("link", { name: ADD_FUNDS.toTrading, exact: true })).toBeFocused();
      await check(ADD_FUNDS.toTrading);
      const next = main.getByRole("link", { name: ADD_FUNDS.toTrading, exact: true });
      const box = (await next.boundingBox())!;
      const guidance = (await main.getByText(ADD_FUNDS.afterArrival).boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y - guidance.y - guidance.height).toBeGreaterThanOrEqual(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }
}
