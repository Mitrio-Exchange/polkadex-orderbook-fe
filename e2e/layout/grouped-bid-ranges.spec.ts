import { expect, test } from "@playwright/test";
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
        const split = await size.evaluate(cell => {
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
          const integer = cell.textContent!.split(".")[0];
          return Array.from(integer.matchAll(/\d{3}/g)).filter(match =>
            new Set(tops.slice(match.index, match.index + 3)).size !== 1
          ).map(match => match[0]);
        });
        expect.soft(split, multiple + "x size splits a three-digit group").toEqual([]);
        expect(await size.evaluate(cell => cell.scrollWidth <= cell.clientWidth + 1)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    });
  }
}
