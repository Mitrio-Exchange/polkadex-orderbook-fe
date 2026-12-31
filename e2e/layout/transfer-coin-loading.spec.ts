import { expect, test } from "@playwright/test";
import { ADD_FUNDS as T } from "../../src/copy/addFunds";
import { MOVE_FUNDS as M } from "../../src/copy/moveFunds";

test.use({ hasTouch: true, reducedMotion: "reduce" });

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 200], [1280, 100]]) {
    test(`Transfer coin list pending in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/e2e/layout/index.html?connected&transferCoin=loading&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      const main = page.getByRole("main");
      const picker = main.getByRole("combobox", { name: M.coin });
      await expect(picker).toHaveValue("");
      await expect(picker.locator("option:checked")).toHaveText(T.loadingCoin);
      await expect(picker.locator("..").getByText(T.loadingCoin, { exact: true }).first()).toBeVisible();
      await expect.soft(main.getByText(M.chooseCoin, { exact: true })).toHaveCount(0, { timeout: 1000 });
      await expect.soft(picker).toBeDisabled({ timeout: 1000 });
      await expect(main.getByRole("button", { name: M.confirm })).toBeDisabled();
      expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.locator("html")).not.toHaveAttribute("data-fixture-sends", /.+/);
    });
  }
}
