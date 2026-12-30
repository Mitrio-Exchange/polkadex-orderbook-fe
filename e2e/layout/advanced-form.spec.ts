import { expect, test, type Locator } from "@playwright/test";
import { AMOUNT_INPUT } from "../../src/copy/amountInput";
import { HISTORY } from "../../src/copy/history";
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

async function expectSideInView(form: Locator) {
  const side = form.locator("h2, .advanced-side button[aria-pressed=true]");
  expect.soft(await side.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const word = range.getClientRects()[0];
    if (el.tagName === "BUTTON" && range.getClientRects().length !== 1) return false;
    return [word.top + 2, word.bottom - 2].every(y =>
      el.contains(document.elementFromPoint(word.left + word.width / 2, y)));
  }), await side.innerText()).toBe(true);
}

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
        await expectSideInView(form);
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

test.describe("Advanced order types with touch", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    test(`keep the selection distinct from keyboard focus during reflow in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto("/e2e/layout/index.html?advancedWaiting&connected");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
      await page.evaluate(() => document.fonts.ready);
      const buy = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
      const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      const price = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
      const amount = TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit");
      await sell.getByRole("textbox", { name: price }).fill("3.00");
      await sell.getByRole("textbox", { name: amount }).fill("4.5");
      await sell.getByRole("button", { name: ORDER_OPTIONS.market, exact: true }).tap();
      await buy.getByRole("textbox", { name: price }).fill("2.00");
      const quantity = buy.getByRole("textbox", { name: amount });
      await quantity.fill("0");
      const limit = buy.getByRole("button", { name: ORDER_OPTIONS.limit, exact: true });
      const market = buy.getByRole("button", { name: ORDER_OPTIONS.market, exact: true });

      for (const width of [320, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 720 });
        for (const size of [100, 200, 400]) {
          await page.evaluate(value => document.documentElement.style.fontSize = value + "%", size);
          await limit.focus();
          for (const choice of [market, limit]) {
            await page.keyboard.press(choice === market ? "Tab" : "Shift+Tab");
            await expect(choice).toBeFocused();
            const state = await choice.evaluate(async el => {
              await new Promise(requestAnimationFrame);
              const range = document.createRange();
              range.selectNodeContents(el);
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              const lines = Array.from(range.getClientRects()).filter(line => line.width);
              return {
                whole: lines.length === 1 && lines[0].left >= r.left && lines[0].right <= r.right,
                target: r.width >= 44 && r.height >= 44,
                visible: [r.top + 2, r.bottom - 2].every(y =>
                  el.contains(document.elementFromPoint(r.left + r.width / 2, y))),
                fits: r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth,
                focus: style.outlineStyle === "solid" && parseFloat(style.outlineWidth) >= 2 &&
                  style.outlineColor !== "rgba(0, 0, 0, 0)" && style.outlineColor !== style.backgroundColor,
                selected: (style.borderTopColor === style.color) === (el.getAttribute("aria-pressed") === "true"),
                underline: (style.textDecorationLine === "underline") === (el.getAttribute("aria-pressed") === "true"),
              };
            });
            await expectSideInView(buy);
            expect.soft(state, `${width}px ${size}% ${await choice.innerText()}`).toEqual({
              whole: true, target: true, visible: true, fits: true, focus: true, selected: true, underline: true,
            });
          }
          await expect(limit).toHaveAttribute("aria-pressed", "true");
          await expect(market).toHaveAttribute("aria-pressed", "false");
          await expect(quantity).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
          await market.tap();
          await expect(market).toHaveAttribute("aria-pressed", "true");
          await expect(buy.getByRole("textbox", { name: price })).toHaveCount(0);
          await expect(quantity).toHaveValue("0");
          await limit.tap();
          await expect(buy.getByRole("textbox", { name: price })).toHaveValue("2.00");
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }
      }
      await quantity.fill("1");
      await expect(quantity).not.toHaveAttribute("aria-invalid", "true");
      await expect(sell.getByRole("button", { name: ORDER_OPTIONS.market, exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(sell.getByRole("textbox", { name: amount })).toHaveValue("4.5");
      await sell.getByRole("button", { name: ORDER_OPTIONS.limit, exact: true }).tap();
      await expect(sell.getByRole("textbox", { name: price })).toHaveValue("3.00");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
});

test("Advanced order types preserve single-column sizing on return from quadruple text", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/e2e/layout/index.html?connected&sizingBalance=long&text=400");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
  const buy = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
  const price = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
  await price.fill("2.00");
  await page.evaluate(() => document.documentElement.style.fontSize = "250%");
  for (const name of [TERMINAL.buyForm, TERMINAL.sellForm]) {
    const form = main.getByRole("group", { name, exact: true });
    const presets = form.getByRole("group", { name: ORDER_OPTIONS.share }).getByRole("button");
    const rows = await presets.evaluateAll(buttons => new Set(buttons.map(el => el.getBoundingClientRect().top)).size);
    expect.soft(rows, name).toBe(4);
  }
  await expect(price).toHaveValue("2.00");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
