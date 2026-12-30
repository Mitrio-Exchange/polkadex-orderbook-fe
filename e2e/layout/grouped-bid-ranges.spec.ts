import { expect, test, type Locator } from "@playwright/test";
import { HISTORY } from "../../src/copy/history";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { SHELL } from "../../src/copy/shell";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

for (const [width, theme, text] of [[320, "dark", 100], [320, "light", 200], [1280, "light", 100], [1280, "dark", 200]] as const) {
  test(`Grouped bid ranges preserve drafts at ${width}px in ${theme} with ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    let reads = 0;
    await page.route("**/layout-depth", async route => {
      reads++;
      await route.fulfill({ json: {
        asks: [["201", "3"]], bids: [["100", "1"], ["21", "2"], ["3", "5"]],
      } });
    });
    await page.goto(`/e2e/layout/index.html?connected&recoverDepth&text=${text}`);
    await page.evaluate(value => document.documentElement.setAttribute("data-theme", value), theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    if (width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
    const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
    const amount = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    const price = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    await price.fill("17");
    await amount.fill("2");
    const group = main.getByRole("combobox", { name: TERMINAL.grouping });
    for (const multiple of ["10", "100"]) {
      await group.selectOption(multiple);
      await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
      await main.getByRole("button", { name: SHELL.tryAgain, exact: true }).click();
      const bound = main.getByText(`Below ${multiple} VQ`, { exact: true });
      await expect(bound).toBeVisible({ timeout: 1500 });
      await expect(main.getByText(TERMINAL.deepError)).toHaveCount(0);
      await expect(main.getByRole("button", { name: TERMINAL.useBid("0", "VQ") })).toHaveCount(0);
      await expect(main.getByRole("button", { name: TERMINAL.useBid("100", "VQ") })).toBeVisible();
      await bound.scrollIntoViewIfNeeded();
      const info = await bound.evaluate(label => {
        const row = label.parentElement!;
        const size = row.lastElementChild!;
        const left = label.getBoundingClientRect();
        const right = size.getBoundingClientRect();
        return {
          inert: !label.closest("button,[data-book-price]"),
          fits: left.left >= 0 && right.right <= innerWidth && left.right <= right.left &&
            label.scrollWidth <= label.clientWidth && size.scrollWidth <= size.clientWidth,
          size: size.textContent,
        };
      });
      expect(info).toEqual({ inert: true, fits: true, size: multiple === "10" ? "5" : "7" });
      const range = main.getByRole("group", { name: `Bids below ${multiple} VQ` });
      await expect(range).toBeVisible();
      await bound.click();
      await expect(range).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const last = main.getByRole("button", { name: TERMINAL.useBid(multiple === "10" ? "20" : "100", "VQ") });
      await last.focus();
      await page.keyboard.press("ArrowDown");
      await expect(last).toBeFocused();
      await expect(price).toHaveValue("17");
      await expect(amount).toHaveValue("2");
      await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
    }
    await group.selectOption("1");
    await expect(main.getByText("Below 100 VQ", { exact: true })).toHaveCount(0);
    await expect(price).toHaveValue("17");
    await expect(amount).toHaveValue("2");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(reads).toBe(2);
  });
}

async function splitGroups(size: Locator) {
  return size.evaluate(cell => {
    // Compare each digit's rendered line, including across markup boundaries.
    const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    const tops: number[] = [];
    const digit = document.createRange();
    while (text.nextNode()) {
      const node = text.currentNode;
      for (let i = 0; i < node.textContent!.length; i++) {
        digit.setStart(node, i);
        digit.setEnd(node, i + 1);
        tops.push(digit.getBoundingClientRect().top);
      }
    }
    // Check triples in the long fraction too. The final non-zero digit
    // was stranded by itself on a double-text phone.
    return Array.from(cell.textContent!.matchAll(/\d{3}/g)).filter(match =>
      new Set(tops.slice(match.index, match.index + 3)).size !== 1
    ).map(match => match[0]);
  });
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    test(`Grouped book sizes keep thousands together at ${width}px in ${theme} with double text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.route("**/layout-depth", route => route.fulfill({ json: {
        asks: [["201", "3"]], bids: [["100", "1"], ["3", "9007199254740993.000000000000000001"]],
      } }));
      await page.goto("/e2e/layout/index.html?connected&recoverDepth&sizingBalance=long&text=200");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
      for (const multiple of ["10", "100"]) {
        await grouping.selectOption(multiple);
        await main.getByRole("button", { name: SHELL.tryAgain, exact: true }).click();
        const range = main.getByRole("group", { name: TERMINAL.bidsBelow(multiple, "VQ") });
        const size = range.locator(":scope > :last-child");
        await expect(size).toHaveText("9,007,199,254,740,993.000000000000000001");
        await range.scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
        const split = await splitGroups(size);
        expect.soft(split, multiple + "x size splits a three-digit group").toEqual([]);
        expect(await size.evaluate(cell => cell.scrollWidth <= cell.clientWidth + 1)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    for (const text of [100, 200, 400]) {
      test(`Grouped book sizes preserve selection and exact text at ${width}px in ${theme} with ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        const shown = "9,007,199,254,740,993.000000000000000001";
        await page.route("**/layout-depth", route => route.fulfill({ json: {
          asks: [["201", "3"]], bids: [["100", "9007199254740993.000000000000000001"], ["3", "0.125"]],
        } }));
        await page.goto(`/e2e/layout/index.html?connected&longBook&recoverDepth&sizingBalance=long&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        if (width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
        const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
        const amount = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        const price = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
        await amount.fill("2");
        const group = main.getByRole("combobox", { name: TERMINAL.grouping });
        for (const multiple of ["1", "10", "100"]) {
          await price.fill("17");
          if (multiple !== "1") {
            await group.selectOption(multiple);
            await main.getByRole("button", { name: SHELL.tryAgain, exact: true }).click();
            const range = main.getByRole("group", { name: TERMINAL.bidsBelow(multiple, "VQ") });
            await range.click();
            await expect(range).toHaveAccessibleDescription("Size 0.125");
            await expect(range.locator(":scope > :last-child")).toHaveText("0.125");
            await expect(range).not.toHaveAttribute("data-book-price");
          }
          const askPrice = multiple === "1" ? "201" : multiple === "10" ? "210" : "300";
          const ask = main.getByRole("button", { name: TERMINAL.useAsk(askPrice, "VQ"), exact: true });
          const bid = main.getByRole("button", { name: TERMINAL.useBid("100", "VQ"), exact: true });
          await expect(bid).toBeVisible({ timeout: 2000 });
          await page.evaluate(() => document.fonts.ready);
          const size = bid.locator(":scope > :last-child");
          expect.soft(await size.textContent()).toBe(shown);
          expect.soft(await splitGroups(size)).toEqual([]);
          await expect(ask.locator(":scope > :last-child")).toHaveText("3");
          await expect(ask).toHaveAccessibleDescription("Size 3");
          await expect(bid).toHaveAccessibleDescription(`Size ${shown}`);
          await group.focus();
          await page.keyboard.press("Tab");
          await expect(ask).toBeFocused();
          await expect(ask).toBeInViewport();
          const clearOfNavigation = async (row: Locator) => {
            await expect.poll(() => row.evaluate(el => {
              const price = el.firstElementChild!;
              const box = price.getBoundingClientRect();
              return price.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
            }), { timeout: 1200, message: "the focused price clears navigation" }).toBe(true);
          };
          if (text === 400) await clearOfNavigation(ask);
          await page.keyboard.press("Tab");
          await expect(bid).toBeFocused();
          await expect(bid).toBeInViewport();
          if (text === 400) await clearOfNavigation(bid);
          for (const row of [ask, bid]) {
            expect(await row.evaluate((el, scale) => {
              const left = el.firstElementChild!;
              const right = el.lastElementChild!;
              return el.clientHeight >= 44 && el.clientWidth >= 44 &&
                (left.getBoundingClientRect().right < right.getBoundingClientRect().left ||
                  (scale === 400 && left.getBoundingClientRect().bottom < right.getBoundingClientRect().top)) &&
                right.scrollWidth <= right.clientWidth && el.scrollWidth <= el.clientWidth;
            }, text)).toBe(true);
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await expect(price).toHaveValue("17");
          await page.keyboard.press("Enter");
          await expect(price).toHaveValue("100");
          await ask.click();
          await expect(price).toHaveValue(askPrice);
          await expect(amount).toHaveValue("2");
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }
      });
    }
  }
}

for (const [width, theme] of [[320, "light"], [1280, "dark"]] as const) {
  test(`Advanced book overflow reveals hidden bids and ranges at ${width}px with double text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.route("**/layout-depth", route => route.fulfill({ json: {
      asks: [["201", "3"]], bids: [["100", "9007199254740993.000000000000000001"], ["3", "0.125"]],
    } }));
    await page.goto("/e2e/layout/index.html?connected&longBook&recoverDepth&sizingBalance=long&text=200");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const grouping = main.getByRole("combobox", { name: TERMINAL.grouping });
    const best = main.getByRole("button", { name: TERMINAL.useBid("100", "VQ"), exact: true });
    const below = main.getByText(/scroll bids down/i);
    const above = main.getByText(/scroll bids up/i);
    for (const step of ["1", "10", "100"]) {
      if (step !== "1") {
        await grouping.selectOption(step);
        await main.getByRole("button", { name: SHELL.tryAgain, exact: true }).click();
      }
      const next = step === "1"
        ? main.getByRole("button", { name: TERMINAL.useBid("3", "VQ"), exact: true })
        : main.getByRole("group", { name: TERMINAL.bidsBelow(step, "VQ") });
      await expect(next).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      await best.focus();
      await expect(best).toBeInViewport();
      await expect(next).not.toBeInViewport();
      await expect.soft(below, step + "x hides a bid or range below the best bid").toBeVisible({ timeout: 500 });
      await expect.soft(below).toBeInViewport({ ratio: 0.99, timeout: 500 });
      await expect(above).toHaveCount(0);
      await expect(main.getByText(/scroll asks (up|down)/i)).toHaveCount(0);
      await next.scrollIntoViewIfNeeded();
      await expect(next).toBeInViewport();
      await expect.soft(above, step + "x now hides the top of the best bid").toBeVisible({ timeout: 500 });
      await expect(below).toHaveCount(0);
      if (step !== "1") await expect(next).not.toHaveAttribute("data-book-price");
    }
  });
}

for (const [width, theme, text] of [[320, "dark", 100], [320, "light", 200], [1280, "light", 100], [1280, "dark", 200]] as const) {
  test(`Advanced book overflow follows both sides at ${width}px in ${theme} with ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const asks = Array.from({ length: 12 }, (_, i) => [String(210 + i * 10), "3"]);
    const bids = Array.from({ length: 12 }, (_, i) => [String(120 - i * 10), "2"]);
    await page.route("**/layout-depth", route => route.fulfill({ json: { asks, bids } }));
    await page.goto(`/e2e/layout/index.html?connected&recoverDepth&text=${text}`);
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    if (width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
    const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
    const amount = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    const price = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    await price.fill("17");
    await amount.fill("2");
    const group = main.getByRole("combobox", { name: TERMINAL.grouping });
    await group.selectOption("10");
    await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
    await main.getByRole("button", { name: SHELL.tryAgain, exact: true }).click();
    const ask = main.getByRole("button", { name: TERMINAL.useAsk("210", "VQ"), exact: true });
    const bid = main.getByRole("button", { name: TERMINAL.useBid("120", "VQ"), exact: true });
    await expect(ask).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const row of [ask, bid]) {
      expect(await row.evaluate(el => {
        const list = el.closest(".overflow-y-auto")!.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        return r.height >= 44 && r.top >= list.top - 1 && r.bottom <= list.bottom + 1;
      })).toBe(true);
    }
    const asksAbove = main.getByText("Scroll asks up", { exact: true });
    const bidsBelow = main.getByText("Scroll bids down", { exact: true });
    await expect.soft(asksAbove).toBeVisible({ timeout: 500 });
    await expect.soft(bidsBelow).toBeVisible({ timeout: 500 });
    await ask.focus();
    for (let i = 0; i < 11; i++) await page.keyboard.press("ArrowUp");
    const lastAsk = main.getByRole("button", { name: TERMINAL.useAsk("320", "VQ"), exact: true });
    await expect(lastAsk).toBeFocused();
    await expect(lastAsk).toBeInViewport();
    await expect.soft(main.getByText("Scroll asks down", { exact: true })).toBeInViewport({ ratio: 0.99, timeout: 500 });
    await expect.soft(main.getByText("Scroll asks down", { exact: true })).toBeVisible({ timeout: 500 });
    await expect(asksAbove).toHaveCount(0);
    await expect(price).toHaveValue("17");
    await page.keyboard.press("Enter");
    await expect(price).toHaveValue("320");
    const lastBid = main.getByRole("button", { name: TERMINAL.useBid("10", "VQ"), exact: true });
    await lastBid.click();
    await expect.soft(main.getByText("Scroll bids up", { exact: true })).toBeVisible({ timeout: 500 });
    await expect(bidsBelow).toHaveCount(0);
    await expect.soft(main.getByText("Scroll bids up", { exact: true })).toBeInViewport({ ratio: 0.99, timeout: 500 });
    await expect(price).toHaveValue("10");
    await group.selectOption("100");
    await main.getByRole("button", { name: SHELL.tryAgain, exact: true }).click();
    await expect(main.getByRole("group", { name: TERMINAL.bidsBelow("100", "VQ") })).toBeVisible();
    await expect(main.getByText(/Scroll (asks|bids)/)).toHaveCount(0);
    await expect(amount).toHaveValue("2");
    await expect(price).toHaveValue("10");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    test(`Long book sizes keep prices in view while scrolling at ${width}px in ${theme} with quadruple text`, async ({ page }) => {
      const raw = "9007199254740993.000000000000000001";
      const shown = "9,007,199,254,740,993.000000000000000001";
      await page.setViewportSize({ width, height: 720 });
      await page.route("**/layout-depth", route => route.fulfill({ json: {
        asks: [["201", raw]], bids: [["100", raw], ["3", raw]],
      } }));
      await page.goto("/e2e/layout/index.html?connected&longBook&recoverDepth&sizingBalance=long&text=400");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const group = main.getByRole("combobox", { name: TERMINAL.grouping });
      await page.evaluate(() => document.fonts.ready);
      for (const multiple of ["10", "100"]) {
        await group.selectOption(multiple);
        await main.getByRole("button", { name: SHELL.tryAgain, exact: true }).click();
        const ask = main.getByRole("button", { name: TERMINAL.useAsk(multiple === "10" ? "210" : "300", "VQ") });
        const bid = main.getByRole("button", { name: TERMINAL.useBid("100", "VQ") });
        const range = main.getByRole("group", { name: TERMINAL.bidsBelow(multiple, "VQ") });
        await expect(range).toBeVisible();
        for (const row of [ask, bid, range]) {
          const size = row.locator(":scope > :last-child");
          await expect(row).toHaveAccessibleDescription("Size " + shown);
          await expect(size).toHaveText(shown);
          expect.soft(await splitGroups(size)).toEqual([]);
          expect.soft(await size.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(48);
          expect.soft(await size.evaluate(el => el.clientWidth >= 4 * parseFloat(getComputedStyle(el).fontSize) * 0.6 - 0.5)).toBe(true);
        }
        for (const row of [ask, bid]) {
          const price = row.locator(":scope > :first-child");
          const fits = () => price.evaluate(el => {
            const box = el.getBoundingClientRect();
            const list = el.closest(".overflow-y-auto")!.getBoundingClientRect();
            const text = document.createRange();
            text.selectNodeContents(el);
            return text.getClientRects().length === 1 && box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
          });
          expect.soft(await fits(), "best price at the midpoint").toBe(true);
          for (const block of ["start", "end"] as const) {
            await row.evaluate((el, block) => el.scrollIntoView({ block }), block);
            expect.soft(await fits(), "price at the " + block + " of the size").toBe(true);
          }
        }
        const bound = range.locator(":scope > :first-child");
        await expect(bound).toHaveText(TERMINAL.belowPrice(multiple, "VQ"));
        expect.soft(await bound.evaluate(el => {
          const word = document.createRange();
          word.setStart(el.firstChild!, 0);
          word.setEnd(el.firstChild!, el.textContent!.indexOf(" "));
          return word.getClientRects().length;
        }), "the range qualifier stays readable").toBe(1);
        const separate = () => range.evaluate(el => {
          const left = el.firstElementChild!.getBoundingClientRect();
          const right = el.lastElementChild!.getBoundingClientRect();
          return left.right + 4 <= right.left || left.bottom + 4 <= right.top;
        });
        for (const block of ["start", "end"] as const) {
          await range.evaluate((el, block) => el.scrollIntoView({ block }), block);
          expect.soft(await separate(), "range label cannot cover size").toBe(true);
        }
        await range.click();
        await expect(range).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(range).not.toHaveAttribute("data-book-price");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    });
  }
}
