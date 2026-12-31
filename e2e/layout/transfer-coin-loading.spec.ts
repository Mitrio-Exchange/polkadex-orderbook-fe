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

for (const [mode, failure] of [["available", "empty"], ["unconfirmed", "failed"]]) {
  for (const [width, text, theme] of [[320, 200, "dark"], [320, 400, "light"], [375, 100, "light"], [1280, 200, "light"], [1280, 100, "dark"]] as const) {
    test(`Transfer coin list recovery for ${mode} at ${width}px with ${text}% text in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/e2e/layout/index.html?connected&transferCoin=${mode}&coinList=${failure}&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      const main = page.getByRole("main");
      const picker = main.getByRole("combobox", { name: M.coin });
      const input = main.getByRole("textbox", { name: M.amount });
      const confirm = main.getByRole("button", { name: M.confirm });
      const retry = main.getByRole("button", { name: "Read coins again" });
      const notice = failure === "empty" ? "No coins are listed." : "Could not read the coin list.";
      await expect(picker.locator("option:checked")).toHaveText(notice);
      await expect(picker).toBeDisabled();
      // A linked coin is locked until resolved. An unlinked draft can
      // still be edited offline, with confirmation blocked.
      if (mode === "available") await expect(input).toBeDisabled();
      else {
        await expect(input).toBeEnabled();
        await input.fill("0");
        await expect(input).toHaveAccessibleDescription(/greater than zero/i);
        await input.clear();
      }
      await expect(confirm).toBeDisabled();
      await expect(main.getByText(M.chooseCoin)).toHaveCount(0);
      await expect(main.getByText(T.chooseCoin)).toHaveCount(0);
      await expect(retry).toBeVisible();
      expect(await retry.evaluate(button => {
        const text = button.firstChild!;
        const range = document.createRange();
        return Array.from(text.textContent!.matchAll(/\S+/g), match => {
          range.setStart(text, match.index!);
          range.setEnd(text, match.index! + match[0].length);
          return range.getClientRects().length;
        });
      })).toEqual([1, 1, 1]);
      expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (width === 320 || text === 100) await retry.tap();
      else {
        await retry.focus();
        await page.keyboard.press("Enter");
      }
      await expect(picker.locator("option:checked")).toHaveText(T.loadingCoin);
      await expect(picker).toBeDisabled();
      await expect(confirm).toBeDisabled();
      await expect(retry).toHaveCount(0);
      await page.evaluate(() => window.dispatchEvent(new Event("fixture-coins-ready")));
      await expect(picker).toBeEnabled();
      await expect(picker).toHaveValue("native");
      await expect(input).toHaveValue("");
      await expect(confirm).toBeDisabled();
      if (width === 1280 && text === 200) {
        await page.keyboard.press("Tab");
        await expect(picker).toBeFocused();
      }
      await input.tap();
      await input.fill("0.12");
      await expect(input).toHaveValue("0.12");
      await expect(page.locator("html")).not.toHaveAttribute("data-fixture-sends", /.+/);
    });
  }
}
