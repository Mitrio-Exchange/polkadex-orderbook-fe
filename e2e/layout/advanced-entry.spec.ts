import { expect, test, type Locator } from "@playwright/test";
import { AMOUNT_INPUT } from "../../src/copy/amountInput";
import { HISTORY } from "../../src/copy/history";
import { ORDER_OPTIONS as O } from "../../src/copy/orderOptions";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";
import { contrast } from "./contrast";

async function checkField(field: Locator, name: string) {
  await field.evaluate(el => el.scrollIntoView({ block: "center" }));
  await field.blur();
  const info = await field.evaluate((el: HTMLInputElement | HTMLSelectElement) => {
    // Find the painted card even when a transparent label or fieldset wraps the input.
    let parent = el.parentElement!;
    while (getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") parent = parent.parentElement!;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const label = el.labels![0];
    const hint = getComputedStyle(el, "::placeholder");
    return {
      card: getComputedStyle(parent).backgroundColor, fill: style.backgroundColor,
      border: style.borderLeftColor, width: parseFloat(style.borderLeftWidth),
      ink: style.color, label: getComputedStyle(label.firstElementChild ?? label).color,
      hint: el instanceof HTMLInputElement && el.placeholder ? [hint.color, hint.opacity] : null,
      size: Math.min(box.width, box.height),
      fits: box.left >= 0 && box.right <= innerWidth,
      hit: document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === el,
    };
  });
  expect.soft(contrast(info.border, info.card), name + " boundary").toBeGreaterThanOrEqual(3);
  expect.soft(info.width).toBeGreaterThanOrEqual(1);
  expect.soft(contrast(info.ink, info.fill), name + " text").toBeGreaterThanOrEqual(4.5);
  expect.soft(contrast(info.label, info.card), name + " label").toBeGreaterThanOrEqual(4.5);
  if (info.hint) {
    expect.soft(info.hint[1]).toBe("1");
    expect.soft(contrast(info.hint[0], info.fill), name + " hint").toBeGreaterThanOrEqual(4.5);
  }
  expect(info.size).toBeGreaterThanOrEqual(44);
  expect(info.fits && info.hit).toBe(true);
  await field.focus();
  await field.press("Shift+Tab");
  await field.page().keyboard.press("Tab");
  await expect(field).toBeFocused();
  const focus = await field.evaluate(el => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      colour: style.outlineColor, style: style.outlineStyle, width: parseFloat(style.outlineWidth),
      fits: box.left >= 4 && box.right <= innerWidth - 4 && box.top >= 4 && box.bottom <= innerHeight - 4,
    };
  });
  expect.soft(focus.fits, name + " ring in view").toBe(true);
  expect.soft(focus.style, name + " focus").toBe("solid");
  expect.soft(focus.width, name + " focus width").toBeGreaterThanOrEqual(2);
  // A transparent ring paints just the card. Report the failed ratio and continue checking the other fields.
  const ring = focus.colour === "rgba(0, 0, 0, 0)" ? info.card : focus.colour;
  expect.soft(contrast(ring, info.card), name + " focus contrast").toBeGreaterThanOrEqual(3);
}

for (const theme of ["dark", "light"]) {
  for (const width of [320, 1280]) {
    for (const text of [100, 200]) {
      test(`Advanced entry fields stay distinct in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(`/e2e/layout/index.html?connected&text=${text}`);
        await page.evaluate(selected => document.documentElement.setAttribute("data-theme", selected), theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        const choose = (side: string) => main.getByRole("button", { name: side, exact: true }).click();
        if (width === 320) {
          // The first switch to a new side carries the draft. Give both sides an empty draft before editing.
          await choose(SIMPLE_TRADE.sell);
          await choose(SIMPLE_TRADE.buy);
        }
        for (const side of [TERMINAL.buyForm, TERMINAL.sellForm]) {
          if (width === 320 && side === TERMINAL.sellForm) {
            await choose(SIMPLE_TRADE.sell);
          }
          const form = main.getByRole("group", { name: side, exact: true });
          const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
          const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
          const expires = form.getByRole("combobox", { name: O.expires });
          const duration = form.getByRole("combobox", { name: O.tif });
          const quantity = side === TERMINAL.buyForm ? "1.20" : "2.30";
          for (const [field, name, error, corrected] of [
            [price, HISTORY.tradePrice, AMOUNT_INPUT.price.format, "0.800"],
            [amount, HISTORY.orderAmount, AMOUNT_INPUT.amount.format, quantity],
          ] as const) {
            await expect(field).toHaveValue("");
            await expect(field).toHaveAttribute("placeholder", "0.00");
            await checkField(field, name);
            await field.click();
            await field.fill("1..2");
            await expect(field).toHaveAccessibleDescription(error);
            await field.fill(corrected);
            await expect(field).toHaveValue(corrected);
            await expect(field).not.toHaveAttribute("aria-invalid", "true");
          }
          await checkField(expires, O.expires);
          const menu = await expires.evaluate((el: HTMLSelectElement) => ({
            scheme: getComputedStyle(el).colorScheme,
            choices: Array.from(el.options, option => {
              const style = getComputedStyle(option);
              const fill = style.backgroundColor === "rgba(0, 0, 0, 0)" ? getComputedStyle(el).backgroundColor : style.backgroundColor;
              return [style.color, fill];
            }),
          }));
          expect.soft(menu.scheme).toBe(theme);
          for (const [ink, fill] of menu.choices) {
            expect.soft(contrast(ink, fill), "expiry choice").toBeGreaterThanOrEqual(4.5);
          }
          await expires.click();
          await page.keyboard.press("Escape");
          await expires.selectOption("10m");
          await expect(expires).toHaveAccessibleDescription(O.expiresHelp);
          await duration.selectOption("ioc");
          await expect(expires).toBeDisabled();
          await expect(expires).toHaveValue("never");
          await expect(price).toHaveValue("0.800");
          await expect(amount).toHaveValue(quantity);
          await form.getByRole("button", { name: O.market, exact: true }).click();
          await expect(expires).toHaveCount(0);
          await expect(amount).toHaveValue(quantity);
          await checkField(amount, O.market);
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }
        if (width === 320) await choose(SIMPLE_TRADE.buy);
        const buy = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
        await expect(buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") })).toHaveValue("1.20");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
    }
  }
}
