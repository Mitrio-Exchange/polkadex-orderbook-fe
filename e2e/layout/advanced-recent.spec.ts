import { expect, test, type Locator } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { HISTORY } from "../../src/copy/history";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });

function columnLayout(column: Locator) {
  return column.evaluate(el => {
    const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const lines = new Map<number, string>();
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      for (let j = 0; j < node.textContent!.length; j++) {
        range.setStart(node, j);
        range.setEnd(node, j + 1);
        const y = range.getBoundingClientRect().top;
        lines.set(y, (lines.get(y) || "") + node.textContent![j]);
      }
    }
    return {
      lines: [...lines.values()].map(line => line.trim()),
      font: parseFloat(getComputedStyle(el).fontSize),
      fits: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
    };
  });
}

for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [1280, 720, 100]]) {
  test(`Advanced recent trades at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?advancedRecent&connected&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const panel = main.getByRole("region", { name: TERMINAL.recentTrades });
    await expect(panel.getByText("123,456,789.25", { exact: true })).toBeVisible();
    const table = panel.getByRole("table", { name: TERMINAL.recentTrades });
    await expect(table).toBeVisible({ timeout: 1000 });
    await table.scrollIntoViewIfNeeded();
    await table.focus();
    await expect(table).toBeFocused();
    await expect(table.getByRole("columnheader")).toHaveCount(2);
    const cells = table.getByRole("cell");
    await expect(cells).toHaveCount(40);
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await cells.evaluateAll(items => items.every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
    const scrolled = table.evaluate(el => new Promise(done => el.addEventListener("scrollend", () => done(true), { once: true })));
    await page.keyboard.press("End");
    await expect(cells.last()).toBeInViewport({ ratio: 0.99 });
    await expect(table.getByRole("columnheader").first()).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => table.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    // Home is lost when it is pressed before the browser has finished the scroll to the end.
    await scrolled;
    await page.keyboard.press("Home");
    await expect(cells.first()).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => table.evaluate(el => el.scrollTop)).toBe(0);
    await page.keyboard.press("ArrowDown");
    await expect(table).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(table).not.toBeFocused();
  });
}

test("long units do not cover the last trade when text doubles on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?advancedRecent&connected&text=200&longTradeUnits");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const table = main.getByRole("table", { name: TERMINAL.recentTrades });
  await table.scrollIntoViewIfNeeded();
  await table.focus();
  await page.keyboard.press("End");
  const last = table.getByRole("cell").last();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  const heading = table.getByRole("columnheader").last();
  await expect(heading).toContainText("WWWWWWWWWWWW");
  const box = (await heading.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await last.boundingBox())!.y);
});

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    for (const text of [100, 200, 400]) {
      test(`Advanced recent trade digits at ${width}px with ${text}% text in ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 320 && text === 400 ? 568 : 720 });
        await page.goto(`/e2e/layout/index.html?advancedRecent&connected&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        if (width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
        const sell = main.getByRole("group", { name: TERMINAL.sellForm });
        const price = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
        const amount = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        await price.fill("17");
        await amount.fill("2");
        const table = main.getByRole("table", { name: TERMINAL.recentTrades });
        await table.scrollIntoViewIfNeeded();
        await table.focus();
        await page.evaluate(() => document.fonts.ready);
        const cells = table.getByRole("cell");
        for (const [i, value] of ["123,456,789.25", "123,456,789.5"].entries()) {
          const cell = cells.nth(i);
          await expect(cell).toHaveText(value);
          await expect(cell).toHaveAccessibleName(value);
          const layout = await cell.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const selection = window.getSelection()!;
            selection.removeAllRanges();
            selection.addRange(range);
            const selected = selection.toString();
            selection.removeAllRanges();
            // Measure visible lines across text nodes, without prescribing markup.
            const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            const lines = new Map<number, string>();
            while (nodes.nextNode()) {
              const node = nodes.currentNode;
              const digits = node.textContent!;
              for (let n = 0; n < digits.length; n++) {
                range.setStart(node, n);
                range.setEnd(node, n + 1);
                const y = range.getBoundingClientRect().top;
                lines.set(y, (lines.get(y) || "") + digits[n]);
              }
            }
            return { selected, lines: [...lines.values()], overflow: el.scrollWidth - el.clientWidth };
          });
          expect(layout.selected).toBe(value);
          expect(layout.overflow).toBeLessThanOrEqual(1);
          expect(layout.lines.join("")).toBe(value);
          for (const line of layout.lines) {
            expect.soft(line, value + " split as " + layout.lines.join(" / ")).toMatch(/^(?:\d{3}[,.])*(?:\d{1,2})?$/);
          }
        }
        const headings = table.getByRole("columnheader");
        await expect(headings).toHaveText([
          TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), TERMINAL.tradeColumn(TERMINAL.size, "Unit"),
        ]);
        for (const [i, name] of [
          TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), TERMINAL.tradeColumn(TERMINAL.size, "Unit"),
        ].entries()) {
          const heading = headings.nth(i);
          await expect(heading).toHaveAccessibleName(name);
          const view = await columnLayout(heading);
          expect.soft(view.lines.flatMap(line => line.match(/\S+/g) || []), name).toEqual(name.split(/\s+/));
          expect.soft(view.font).toBeGreaterThanOrEqual(12 * text / 100);
          expect.soft(view.fits).toBe(true);
        }
        for (const key of ["End", "Home"]) {
          await page.keyboard.press(key);
          await expect.poll(() => table.evaluate((el, first) =>
            first ? el.scrollTop : el.scrollHeight - el.clientHeight - el.scrollTop, key === "Home"))
            .toBeLessThanOrEqual(1);
          await expect(table).toBeFocused();
          await expect(table).toHaveCSS("outline-width", "2px");
          await expect(table).toHaveCSS("outline-offset", "-2px");
          await expect.soft(table).toBeInViewport({ ratio: 0.99, timeout: 500 });
          const top = await table.evaluate(el => {
            const box = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(box.x + box.width / 2, box.top + 1));
          });
          expect.soft(top, "top of focus outline clear of the site header").toBe(true);
          await expect(headings.first()).toBeInViewport({ ratio: 0.99 });
          await expect(headings.last()).toBeInViewport({ ratio: 0.99 });
          const pair = table.getByRole("row").nth(key === "Home" ? 1 : 20).getByRole("cell");
          for (const i of [0, 1]) {
            await expect.soft(pair.nth(i)).toBeInViewport({ ratio: 0.99, timeout: 500 });
            const label = (await headings.nth(i).boundingBox())!;
            const box = (await pair.nth(i).boundingBox())!;
            expect.soft(box.y).toBeGreaterThanOrEqual(label.y + label.height - 1);
            expect(Math.abs(box.x - label.x)).toBeLessThan(1);
          }
        }
        await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
        await expect(sell).toBeVisible();
        if (width === 1280) await expect(sell.getByText(TERMINAL.active, { exact: true })).toBeVisible({ timeout: 800 });
        await expect(price).toHaveValue("17");
        await expect(amount).toHaveValue("2");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
    }
  }
}

for (const width of [320, 1280]) {
  test(`Long Recent trades headings leave the last fill readable on resize at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
    await page.goto("/e2e/layout/index.html?advancedRecent&connected&text=200&longTradeUnits");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const table = main.getByRole("table", { name: TERMINAL.recentTrades });
    const unit = table.getByRole("columnheader").last();
    await expect(unit).toContainText("WWWWWWWWWWWW");
    await page.evaluate(() => document.fonts.ready);
    await table.focus();
    const quote = table.getByRole("columnheader").first();
    await expect(quote).toHaveAccessibleName("Price (DOT)", { timeout: 1000 });
    await expect(unit).toHaveAccessibleName("Size (WWWWWWWWWWWW)");
    for (const scale of [400, 100]) {
      await page.evaluate(n => document.documentElement.style.fontSize = n + "%", scale);
      await table.scrollIntoViewIfNeeded();
      for (const column of [quote, unit]) {
        const layout = await columnLayout(column);
        if (column === quote) {
          expect.soft(layout.lines.flatMap(line => line.match(/\S+/g) || [])).toEqual(["Price", "(DOT)"]);
        }
        expect.soft(layout.lines).not.toContain(")");
        expect.soft(layout.lines).not.toContain("(");
        expect.soft(layout.fits).toBe(true);
      }
      await page.keyboard.press("End");
      await expect.poll(() => table.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
      const size = table.getByRole("cell").last();
      await expect(size).toHaveText("123,456,808.5");
      await expect(size).toBeInViewport({ ratio: 0.99 });
      const heading = (await unit.boundingBox())!;
      expect.soft(heading.y + heading.height, "the unit must not cover the last size")
        .toBeLessThanOrEqual((await size.boundingBox())!.y);
      if (scale === 100) await expect(unit).toBeInViewport({ ratio: 0.99 });
      await page.keyboard.press("Home");
      await expect.poll(() => table.evaluate(el => el.scrollTop)).toBe(0);
      await expect(table).toBeFocused();
    }
  });
}

for (const width of [320, 1280]) {
  for (const theme of ["light", "dark"]) {
    test(`Recent trades wording in the empty book at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto("/e2e/layout/index.html?connected&longBook&recoverDepth&sizingBalance=long&text=400");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const panel = main.getByRole("region", { name: TERMINAL.recentTrades });
      const heading = panel.getByRole("heading", { name: TERMINAL.recentTrades, level: 2 });
      const status = panel.getByRole("status");
      await expect(status).toHaveText(TERMINAL.tradesEmpty);
      await expect(panel.getByRole("table")).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        await heading.scrollIntoViewIfNeeded();
        if (width === 1280) {
          // Reading from the heading after scrolling back must clear the sticky header.
          await heading.evaluate(el => el.scrollIntoView({ block: "start" }));
          expect.soft(await heading.evaluate(el => {
            const box = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 1));
          }), `heading clears header at ${size}%`).toBe(true);
        }
        for (const [item, base] of [[heading, 12], [status, 14]] as const) {
          const view = await item.evaluate(el => {
            const range = document.createRange();
            const split = [];
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              for (const token of walker.currentNode.textContent!.matchAll(/\S+/g)) {
                range.setStart(walker.currentNode, token.index!);
                range.setEnd(walker.currentNode, token.index! + token[0].length);
                if (range.getClientRects().length !== 1) split.push(token[0]);
              }
            }
            return {
              split, font: parseFloat(getComputedStyle(el).fontSize),
              fits: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
                document.documentElement.scrollWidth <= innerWidth,
            };
          });
          expect.soft(view, `${size}% ${await item.textContent()}`).toEqual({ split: [], font: base * size / 100, fits: true });
        }
      }
    });
  }
}

for (const width of [320, 375, 1280]) {
  for (const theme of ["light", "dark"]) {
    test(`Recent trades wording through a retry at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto("/e2e/layout/index.html?connected&recentRead&sizingBalance=long");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      if (width < 768) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
      const draft = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      const amount = draft.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      const price = draft.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      await amount.fill("2");
      await price.fill("17");
      const panel = main.getByRole("region", { name: TERMINAL.recentTrades });
      const title = panel.getByRole("heading", { name: TERMINAL.recentTrades });
      const table = panel.getByRole("table", { name: TERMINAL.recentTrades });
      const update = (state: string) => page.evaluate(detail => {
        window.dispatchEvent(new CustomEvent("fixture-recent-read", { detail }));
      }, state);
      await page.evaluate(() => document.fonts.ready);
      await expect(panel.getByRole("status")).toHaveText(TERMINAL.tradesLoading, { timeout: 1200 });
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        for (const [state, role, text, cached] of [
          ["loading", "status", TERMINAL.tradesLoading, false],
          ["paused", "status", TERMINAL.tradesPaused, false],
          ["failed", "alert", TERMINAL.tradesFailed, false],
          ["offline-cache", "status", TERMINAL.tradesPausedCached, true],
          ["stale", "alert", TERMINAL.tradesStale, true],
        ] as const) {
          await update(state);
          const message = panel.getByRole(role);
          await expect(message).toHaveText(text);
          await expect(panel.getByText(TERMINAL.tradesEmpty)).toHaveCount(0);
          if (cached) await expect(table).toHaveAccessibleDescription(text);
          else await expect(table).toHaveCount(0);
          const result = await message.evaluate(el => {
            const split = [];
            const range = document.createRange();
            // Compare to the available panel, including the space occupied by padding.
            const measure = document.createElement("span");
            measure.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
            const available = el.closest("section")!.clientWidth - 12;
            el.append(measure);
            for (const token of el.firstChild!.textContent!.matchAll(/\S+/g)) {
              range.setStart(el.firstChild!, token.index!);
              range.setEnd(el.firstChild!, token.index! + token[0].length);
              measure.textContent = token[0];
              if (measure.getBoundingClientRect().width <= available && range.getClientRects().length !== 1) split.push(token[0]);
            }
            measure.remove();
            return { split, font: parseFloat(getComputedStyle(el).fontSize),
              fits: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
                document.documentElement.scrollWidth <= innerWidth };
          });
          expect.soft(result, `${state} at ${size}%`).toEqual({ split: [], font: 14 * size / 100, fits: true });
          const retry = panel.getByRole("button", { name: TERMINAL.checkTrades });
          if (role === "alert") {
            await title.focus();
            await page.keyboard.press("Tab");
            await expect(retry).toBeFocused();
            const label = await retry.evaluate(el => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const box = el.getBoundingClientRect();
              return {
                lines: range.getClientRects().length,
                fits: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
                clear: [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y))),
                ring: parseFloat(getComputedStyle(el).outlineWidth) >= 2,
              };
            });
            expect.soft(label.lines, "check and trades each fit on a line").toBeLessThanOrEqual(2);
            expect.soft(label, `retry at ${size}%`).toMatchObject({ fits: true, clear: true, ring: true });
            expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
            await retry.press("Enter");
            await expect(title).toBeFocused();
            await expect(panel.getByRole("button", { name: TERMINAL.checkingTrades })).toBeDisabled();
            expect.soft(await title.evaluate(el => {
              const box = el.getBoundingClientRect();
              return parseFloat(getComputedStyle(el).outlineWidth) >= 2 &&
                [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
            }), `focus returns to the visible heading at ${size}%`).toBe(true);
            expect.soft(await panel.getByRole("button").evaluate(el => {
              const range = document.createRange();
              range.selectNodeContents(el);
              return range.getClientRects().length;
            }), "checking and trades each fit on a line").toBeLessThanOrEqual(2);
            await update("ready");
            await expect(table.getByRole("cell", { name: "7.25", exact: true })).toBeVisible();
            await expect(table).not.toHaveAttribute("aria-describedby");
            await expect(panel.getByRole("alert")).toHaveCount(0);
            await expect(title).toBeFocused();
            await expect(price).toHaveValue("17");
            await expect(amount).toHaveValue("2");
            await expect(page.getByRole("dialog")).toHaveCount(0);
          } else await expect(retry).toHaveCount(0);
        }
      }
    });
  }
}
