import { expect, test } from "@playwright/test";
import { ORDER_OPTIONS } from "../../src/copy/orderOptions";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [1024, 100], [1279, 100], [1280, 100], [1280, 200]]) {
  test(`Advanced order choices at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
    await page.goto(`/e2e/layout/index.html?advancedWaiting&connected&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const dual = width >= 1280;
    for (const name of dual ? [TERMINAL.buyForm, TERMINAL.sellForm] : [TERMINAL.buyForm]) {
      const form = main.getByRole("group", { name, exact: true });
      const button = (label: string) => form.getByRole("button", { name: label, exact: true });
      const choices = dual ? ["Limit", "Market"] : ["Buy", "Sell", "Limit", "Market"];
      await button(choices[0]).focus();
      for (const label of choices) {
        if (label !== choices[0]) await page.keyboard.press("Tab");
        const control = button(label);
        await expect(control).toBeFocused();
        await expect.soft(control).toBeInViewport({ ratio: 0.99, timeout: 500 });
        const size = await control.evaluate(el => ({
          height: el.getBoundingClientRect().height,
          width: el.getBoundingClientRect().width,
          font: parseFloat(getComputedStyle(el).fontSize),
          fits: el.scrollWidth <= el.clientWidth && el.parentElement!.scrollWidth <= el.parentElement!.clientWidth,
        }));
        expect.soft(size.height).toBeGreaterThanOrEqual(44);
        expect.soft(size.width).toBeGreaterThanOrEqual(44);
        expect.soft(size.font).toBeGreaterThanOrEqual(13 * text / 100);
        expect.soft(size.fits).toBe(true);
      }
      await page.keyboard.press("Enter");
      await expect(button("Market")).toHaveAttribute("aria-pressed", "true");
      await expect(button("Market")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Space");
      await expect(button("Limit")).toHaveAttribute("aria-pressed", "true");
    }
    if (!dual) {
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Enter");
      const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      await expect(sell.getByRole("button", { name: "Sell", exact: true })).toBeFocused({ timeout: 600 });
    }
  });
}

test("a pending Advanced order keeps its full name inside the phone at large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?advancedWaiting&connected&text=200&longTradeUnits&orderPending");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const action = main.getByRole("button", { name: "Buy WWWWWWWWWWWW", exact: true });
  await expect(action).toHaveAttribute("aria-busy", "true");
  await expect(action).toBeDisabled();
  await action.scrollIntoViewIfNeeded();
  await expect.soft(action).toBeInViewport({ ratio: 0.99, timeout: 600 });
  expect(await action.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

for (const theme of ["light", "dark"]) {
  test(`Advanced order types keep whole words on both sides at 1280px and 400% in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/e2e/layout/index.html?advancedWaiting&connected&text=400");
    await page.evaluate(value => document.documentElement.setAttribute("data-theme", value), theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    for (const name of [TERMINAL.buyForm, TERMINAL.sellForm]) {
      const form = main.getByRole("group", { name, exact: true });
      const limit = form.getByRole("button", { name: ORDER_OPTIONS.limit, exact: true });
      const market = form.getByRole("button", { name: ORDER_OPTIONS.market, exact: true });
      await expect(limit).toHaveAttribute("aria-pressed", "true");
      await limit.focus();
      for (const choice of [limit, market]) {
        if (choice === market) await page.keyboard.press("Tab");
        await expect(choice).toBeFocused();
        const view = await choice.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const lines = Array.from(range.getClientRects()).filter(r => r.width);
          const r = el.getBoundingClientRect();
          return {
            rows: new Set(lines.map(line => Math.round(line.top))).size,
            font: parseFloat(getComputedStyle(el).fontSize),
            target: Math.min(r.width, r.height),
            fits: r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
              lines.every(line => line.left >= r.left - 1 && line.right <= r.right + 1),
          };
        });
        expect.soft(view.rows, `${name} ${await choice.innerText()} stays together`).toBe(1);
        expect.soft(view.font).toBeGreaterThanOrEqual(52);
        expect.soft(view.target).toBeGreaterThanOrEqual(44);
        expect.soft(view.fits).toBe(true);
      }
      await expect(limit).toHaveAttribute("aria-pressed", "true");
      await expect(market).toHaveAttribute("aria-pressed", "false");
      await page.keyboard.press("Enter");
      await expect(market).toHaveAttribute("aria-pressed", "true");
      await expect(limit).toHaveAttribute("aria-pressed", "false");
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Space");
      await expect(limit).toHaveAttribute("aria-pressed", "true");
      await expect(market).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });
}
