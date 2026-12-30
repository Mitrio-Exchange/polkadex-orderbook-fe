import { expect, test, type Locator } from "@playwright/test";
import { HISTORY } from "../../src/copy/history";
import { ORDER_OPTIONS as O } from "../../src/copy/orderOptions";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";
import { contrast } from "./contrast";

test.use({ reducedMotion: "reduce" });

async function checkText(label: Locator, text: number, single: boolean) {
  const metrics = await label.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = Array.from(range.getClientRects());
    const box = el.getBoundingClientRect();
    return {
      rows: new Set(lines.map(rect => rect.top)).size,
      fits: lines.every(r => r.left >= box.left - 1 && r.right <= box.right + 1 &&
        r.top >= box.top - 1 && r.bottom <= box.bottom + 1),
      size: parseFloat(getComputedStyle(el).fontSize),
    };
  });
  const name = await label.innerText();
  if (single) expect.soft(metrics.rows, name + " stays together").toBe(1);
  expect.soft(metrics.fits, name + " fits").toBe(true);
  expect.soft(metrics.size, name + " scales").toBeGreaterThanOrEqual(12 * text / 100);
}

async function checkFigure(value: Locator, expected: string) {
  await expect(value).toHaveText(expected);
  expect.soft(await value.ariaSnapshot()).toContain(expected);
  const { selected, split } = await value.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const selected = selection.toString();
    selection.removeAllRanges();

    // Measure what actually landed on each line, independent of markup.
    const rows: number[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.textContent!.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        rows.push(range.getBoundingClientRect().top);
      }
    }
    const split: string[] = [];
    for (const match of el.textContent!.matchAll(/\d{1,3}[,.]?|[a-z]+/gi)) {
      const group = rows.slice(match.index, match.index + match[0].length);
      if (new Set(group).size !== 1) split.push(match[0]);
    }
    return { selected, split };
  });
  expect.soft(selected).toBe(expected);
  expect.soft(split, expected + " keeps digit groups and units together").toEqual([]);
}

async function tabTo(control: Locator, reverse = false) {
  await control.page().keyboard.press(reverse ? "Shift+Tab" : "Tab");
  await expect(control).toBeFocused({ timeout: 1000 });
  const ring = await control.evaluate(el => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      width: parseFloat(style.outlineWidth), style: style.outlineStyle,
      glow: style.boxShadow.includes("rgba(230, 0, 122, 0.2) 0px 0px 0px 4px"),
      colour: style.outlineColor, text: getComputedStyle(document.body).color,
      hit: [box.top + 1, box.bottom - 1].every(y => document.elementFromPoint(box.x + box.width / 2, y) === el),
    };
  });
  expect.soft(ring.hit, "control clear of sticky navigation").toBe(true);
  expect.soft(ring.style).toBe("solid");
  expect.soft(ring.width).toBeGreaterThanOrEqual(2);
  expect.soft(ring.colour).toBe(ring.text);
  expect.soft(ring.glow, "shared keyboard focus treatment").toBe(true);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100], [1280, 200], [1280, 250]]) {
    for (const balance of ["unknown", "zero", "long"]) {
      test(`Advanced sizing shows ${balance} in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(`/e2e/layout/index.html?connected&sizingBalance=${balance}&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        const enabled = balance === "long";
        for (const buy of [true, false]) {
          if (!buy && width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
          const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
          const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
          await form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") }).fill("2");
          await amount.fill("3.1");
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const available = form.getByText(O.available, { exact: true });
          const value = available.locator("..").locator("span").last();
          const expected = balance === "unknown" ? O.unknown :
            (enabled ? "9,007,199,254,740,993.000000000000000001" : "0") + (buy ? " VQ" : " Unit");
          await expect(value).toHaveText(expected, { timeout: 1000 });
          await checkText(available, text, false);
          await checkText(value, text, !enabled);
          const total = form.getByText(O.limitValue, { exact: true }).locator("..").locator("span").last();
          await expect(total).toHaveText("6.2 VQ");
          await checkText(total, text, true);
          const labelBox = (await available.boundingBox())!;
          const valueBox = (await value.boundingBox())!;
          expect.soft(valueBox.x >= labelBox.x + labelBox.width || valueBox.y >= labelBox.y + labelBox.height).toBe(true);
          const group = form.getByRole("group", { name: O.share });
          const slider = form.getByRole("slider", { name: O.share });
          await expect(slider).toBeEnabled({ enabled });
          expect.soft((await slider.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          await expect(amount).toBeFocused();
          if (enabled && width === 320) {
            // This fixture has the real header but no AppShell. Reserve the maximum height
            // of its sticky phone navigation and start at the last visible input.
            await amount.evaluate(el => {
              const main = el.closest("main")!;
              if (!main.nextElementSibling) {
                const bar = document.createElement("nav");
                bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
                main.after(bar);
              }
              window.scrollBy(0, el.getBoundingClientRect().bottom + 5 - main.nextElementSibling!.getBoundingClientRect().top);
            });
          }
          // Read every row in one frame. Tabbing to the next control can scroll the page.
          const rows = await group.getByRole("button").evaluateAll(buttons => {
            const counts = new Map<number, number>();
            for (const button of buttons) {
              const y = button.getBoundingClientRect().top;
              counts.set(y, (counts.get(y) ?? 0) + 1);
            }
            return Array.from(counts.values());
          });
          for (const name of ["25%", "50%", "75%", "100%"]) {
            const choice = group.getByRole("button", { name, exact: true });
            await expect(choice).toBeEnabled({ enabled });
            const box = (await choice.boundingBox())!;
            expect.soft(Math.min(box.height, box.width), name).toBeGreaterThanOrEqual(44);
            await checkText(choice, text, true);
            if (enabled) {
              await tabTo(choice);
              const colours = await choice.evaluate(el => {
                let card = el.parentElement!;
                while (getComputedStyle(card).backgroundColor === "rgba(0, 0, 0, 0)") card = card.parentElement!;
                return [getComputedStyle(el).borderColor, getComputedStyle(card).backgroundColor];
              });
              expect.soft(contrast(colours[0], colours[1]), name + " boundary").toBeGreaterThanOrEqual(3);
            }
          }
          expect.soft(rows, "even rows of presets").toEqual(text === 250 ? [1, 1, 1, 1] : text === 200 ? [2, 2] : [4]);
          await expect(amount).toHaveValue("3.1");
          if (enabled) {
            await page.keyboard.press("Enter");
            await expect(amount).toHaveValue(buy ? "4503599627370496.5" : "9007199254740993.000000000000000001");
            await tabTo(slider);
            await expect(slider).toHaveAttribute("aria-valuetext", "100%");
            if (width === 1280) {
              // Start reverse navigation just below the sticky header.
              await slider.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top -
                document.querySelector("header")!.getBoundingClientRect().bottom - 5));
            }
            for (const name of ["100%", "75%", "50%", "25%"]) {
              await tabTo(group.getByRole("button", { name, exact: true }), true);
            }
          }
          await checkFigure(value, expected);
          await checkFigure(total, !enabled ? "6.2 VQ" : buy ?
            "9,007,199,254,740,993 VQ" : "18,014,398,509,481,986.000000000000000002 VQ");
          await checkText(total, text, !enabled);
          await expect(page.getByRole("dialog")).toHaveCount(0);
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      });
    }
  }
}
