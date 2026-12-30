import { expect, test, type Locator } from "@playwright/test";
import { AMOUNT_INPUT } from "../../src/copy/amountInput";
import { HISTORY } from "../../src/copy/history";
import { ORDER_OPTIONS as O } from "../../src/copy/orderOptions";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });

async function checkAmount(field: Locator, raw: string, clipped: boolean) {
  await expect(field).toHaveValue(raw);
  const area = field.locator("..");
  const label = area.getByText("Full amount", { exact: true });
  await expect.poll(() => field.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(clipped);
  if (clipped) {
    await expect(label).toBeVisible({ timeout: 1500 });
    const full = area.getByText(raw + " Unit", { exact: true });
    await expect(full).toBeVisible();
    await expect(field).toHaveAccessibleDescription("Full amount " + raw + " Unit");
    const fits = await full.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const box = el.getBoundingClientRect();
      return Array.from(range.getClientRects()).every(r =>
        r.left >= 0 && r.right <= innerWidth && r.left >= box.left - 1 && r.right <= box.right + 1 &&
        r.top >= box.top - 1 && r.bottom <= box.bottom + 1);
    });
    expect(fits).toBe(true);
  } else {
    await expect(label).toHaveCount(0);
    await expect(field).not.toHaveAttribute("aria-describedby", /.+/);
  }
  expect(await field.page().evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(field.page().getByRole("dialog")).toHaveCount(0);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
    test(`Advanced full amount on both sides in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(`/e2e/layout/index.html?connected&sizingBalance=long&longBook&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      const typed = "0001234567890123456.123456789012345600";
      for (const buy of [true, false]) {
        if (!buy && width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
        const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
        const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        if (!buy && width === 320) {
          // First switch carries the current market draft. Inspect it before starting a fresh limit order.
          await checkAmount(amount, typed, true);
          await amount.fill("");
          await form.getByRole("button", { name: O.limit, exact: true }).click();
        }
        await form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") }).fill("2");
        await checkAmount(amount, "", false);
        const all = form.getByRole("button", { name: "100%", exact: true });
        await all.focus();
        await all.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 8));
        await all.press("Enter");
        await expect(all).toBeFocused();
        const max = buy ? "4503599627370496.5" : "9007199254740993.000000000000000001";
        await checkAmount(amount, max, !buy || text === 200);
        if (!buy || text === 200) await expect(amount).toHaveCSS("text-overflow", "ellipsis");
        await expect(all).toBeInViewport({ ratio: 1, timeout: 1000 });
        await page.keyboard.press("Tab");
        const slider = form.getByRole("slider", { name: O.share });
        await expect(slider).toBeFocused();
        await slider.press("ArrowLeft");
        await expect(slider).toHaveAttribute("aria-valuetext", "99%");
        const adjusted = buy ? "4458563631096791.535" : "8917127262193583.07";
        await checkAmount(amount, adjusted, await amount.evaluate(el => el.scrollWidth > el.clientWidth));
        await expect(slider).toBeFocused();

        await form.getByRole("button", { name: O.market, exact: true }).click();
        const manual = buy ? typed : typed + "0";
        await amount.fill(manual);
        await checkAmount(amount, manual, true);
        await expect(amount).toBeFocused();
        await amount.fill(typed + "x");
        await expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.format);
        await expect(form.getByText("Full amount", { exact: true })).toHaveCount(0);
        await amount.fill("3.10");
        await checkAmount(amount, "3.10", false);
        await amount.fill("");
        await checkAmount(amount, "", false);
        await amount.fill(manual);
        if (width === 320 && !buy) {
          await main.getByRole("button", { name: SIMPLE_TRADE.buy, exact: true }).click();
          const restored = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
          await checkAmount(restored.getByRole("textbox", { name: /Amount/ }), typed, true);
        }
      }
    });
  }
}

test("Advanced full amount follows field width without editing the draft", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/e2e/layout/index.html?connected&sizingBalance=long&text=200");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const amount = page.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
  const typed = ".123456789012345600";
  await amount.fill(typed);
  // Let the amount and its monospaced readout finish loading fonts before
  // changing the available space. A font event must not stand in for a resize.
  await checkAmount(amount, typed, true);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [600, 320, 768, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await checkAmount(amount, typed, width === 320);
    await expect(amount).toBeFocused();
  }
});
