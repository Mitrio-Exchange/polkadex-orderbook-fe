import { expect, test } from "@playwright/test";
import { HISTORY } from "../../src/copy/history";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { SHELL } from "../../src/copy/shell";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

for (const [width, theme, text] of [[320, "dark", 100], [320, "light", 200], [1280, "light", 100], [1280, "dark", 200]] as const) {
  test(`Grouped price recovery keeps the draft at ${width}px in ${theme} with ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const attempts: string[] = [];
    let finish!: () => void;
    const slow = new Promise<void>(resolve => { finish = resolve; });
    await page.route("**/layout-depth", async route => {
      attempts.push(route.request().method());
      await slow;
      await route.fulfill({ json: { asks: [["201", "3"], ["202", "1"]], bids: [["121", "2"]] } });
    });
    await page.goto(`/e2e/layout/index.html?connected&recoverDepth&text=${text}`);
    await page.evaluate(value => document.documentElement.setAttribute("data-theme", value), theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    if (width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
    const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
    const amount = sell.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    await amount.fill("2");
    const group = main.getByRole("combobox", { name: TERMINAL.grouping });
    await group.selectOption("100");
    await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
    const retry = main.getByRole("button", { name: SHELL.tryAgain, exact: true });
    await expect(retry).toBeVisible({ timeout: 1000 });
    await group.focus();
    await page.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    await expect(retry).toBeInViewport({ ratio: 0.99 });
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect.soft(await retry.evaluate(node => {
      const box = node.getBoundingClientRect();
      const outline = parseFloat(getComputedStyle(node).outlineWidth);
      return outline >= 2 && box.top >= outline && box.bottom <= innerHeight - outline;
    }), "show the whole focus outline").toBe(true);
    await expect(retry).toHaveCSS("text-decoration-line", "underline");
    if (width === 320) await retry.click();
    else await page.keyboard.press("Enter");
    await expect(main.getByText(TERMINAL.deepLoading)).toBeVisible();
    await expect(retry).toBeDisabled();
    await expect(retry).toBeFocused();
    await page.keyboard.press("Space");
    if (text === 200) await amount.focus();
    // A successful retry must not briefly reinsert the failure alert.
    await main.evaluate(root => {
      new MutationObserver(records => {
        for (const record of records) {
          if (record.oldValue === "alert" || (record.target instanceof Element && record.target.getAttribute("role") === "alert") || [...record.addedNodes, ...record.removedNodes].some(node =>
            node instanceof Element && (node.matches('[role="alert"]') || node.querySelector('[role="alert"]')))) root.dataset.repeatedAlert = "yes";
        }
      }).observe(root, { childList: true, subtree: true, attributeFilter: ["role"], attributeOldValue: true });
    });
    finish();
    await expect(main.getByRole("button", { name: TERMINAL.useAsk("300", "VQ") })).toBeVisible();
    await expect(retry).toHaveCount(0);
    expect.soft(await main.getAttribute("data-repeated-alert")).toBeNull();
    await expect(text === 200 ? amount : group).toBeFocused();
    await expect(amount).toHaveValue("2");
    await expect(group).toHaveValue("100");
    await expect(main.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
    await group.selectOption("1");
    await expect(main.getByRole("button", { name: TERMINAL.useAsk("300", "VQ") })).toHaveCount(0);
    await expect(amount).toHaveValue("2");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(attempts).toEqual(["GET"]);
    expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("Grouped price recovery keeps missing market terms retryable without a page error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/e2e/layout/index.html?connected");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const group = main.getByRole("combobox", { name: TERMINAL.grouping });
  await group.selectOption("10");
  await main.getByRole("button", { name: SHELL.tryAgain }).click();
  await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
  await group.selectOption("1");
  await expect(main.getByText(TERMINAL.deepError)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Grouped price recovery keeps an unavailable 10x book distinct from a confirmed empty book", async ({ page }) => {
  let attempts = 0;
  await page.route("**/layout-depth", async route => {
    const status = ++attempts === 1 ? 503 : 200;
    await route.fulfill({ status, json: { asks: [], bids: [] } });
  });
  await page.goto("/e2e/layout/index.html?connected&recoverDepth");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const group = main.getByRole("combobox", { name: TERMINAL.grouping });
  await group.selectOption("10");
  const retry = main.getByRole("button", { name: SHELL.tryAgain });
  const reply = page.waitForResponse("**/layout-depth");
  await retry.click();
  expect((await reply).status()).toBe(503);
  await expect(retry).toBeEnabled({ timeout: 1500 });
  await expect(main.getByText(TERMINAL.deepError)).toBeVisible();
  await expect(main.getByText(TERMINAL.deepEmpty)).toHaveCount(0);
  await retry.press("Enter");
  await expect(main.getByText(TERMINAL.deepEmpty)).toBeVisible();
  await expect(group).toBeFocused();
  await expect(main.getByText(TERMINAL.deepError)).toHaveCount(0);
  await expect(retry).toHaveCount(0);
  expect(attempts).toBe(2);
});

for (const width of [320, 1280]) {
  for (const theme of ["light", "dark"]) {
    test(`Grouped retry guidance keeps whole words at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto("/e2e/layout/index.html?connected&longBook&recoverDepth&sizingBalance=long&text=400");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const group = main.getByRole("combobox", { name: TERMINAL.grouping });
      const recovery = main.locator("[data-book-recovery]");
      await page.evaluate(() => document.fonts.ready);
      for (const factor of ["10", "100"]) {
        await group.selectOption(factor);
        await expect(recovery.getByRole("alert")).toHaveText(TERMINAL.deepError);
        await expect(recovery.getByRole("button", { name: SHELL.tryAgain })).toHaveAccessibleDescription(TERMINAL.deepHint);
        const lines = await recovery.locator("p").evaluateAll(labels => labels.map(label => {
          const range = document.createRange();
          const split = [];
          const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            for (const token of walker.currentNode.textContent!.matchAll(/\S+/g)) {
              range.setStart(walker.currentNode, token.index!);
              range.setEnd(walker.currentNode, token.index! + token[0].length);
              if (range.getClientRects().length !== 1) split.push(token[0]);
            }
          }
          return { split, font: parseFloat(getComputedStyle(label).fontSize), fits: label.scrollWidth <= label.clientWidth + 1 };
        }));
        expect(lines).toHaveLength(2);
        for (const line of lines) {
          expect.soft(line.split, factor + "x wording and punctuation").toEqual([]);
          expect.soft(line.font).toBeGreaterThanOrEqual(56);
          expect.soft(line.fits).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await group.selectOption("1");
        await expect(recovery).toHaveCount(0);
      }
    });
  }
}

for (const width of [320, 1280]) {
  for (const theme of ["light", "dark"]) {
    test(`Grouped retry guidance during recovery at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const methods: string[] = [];
      let gate: Promise<void>;
      await page.route("**/layout-depth", async route => {
        methods.push(route.request().method());
        await gate;
        await route.fulfill({ json: { asks: [["201", "3"]], bids: [["100", "1"]] } });
      });
      await page.goto("/e2e/layout/index.html?connected&longBook&recoverDepth&sizingBalance=long");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      if (width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
      const form = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      const group = main.getByRole("combobox", { name: TERMINAL.grouping });
      const panel = main.locator("[data-book-recovery]");
      const retry = panel.getByRole("button", { name: SHELL.tryAgain });
      await amount.fill("2");
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) for (const factor of ["10", "100"]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        await price.fill("17");
        await group.selectOption(factor);
        await group.selectOption("1");
        await expect(panel).toHaveCount(0);
        await expect(price).toHaveValue("17");
        await expect(amount).toHaveValue("2");
        await group.selectOption(factor);
        await group.press("Tab");
        await expect(retry).toBeFocused();
        await expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
        const check = async (loading: boolean) => {
          await expect(panel.getByRole(loading ? "status" : "alert")).toHaveText(loading ? TERMINAL.deepLoading : TERMINAL.deepError);
          const result = await panel.evaluate(root => {
            const split: string[] = [];
            const range = document.createRange();
            const labels = [...root.querySelectorAll("p")];
            for (const label of labels) {
              const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
              while (walker.nextNode()) {
                for (const token of walker.currentNode.textContent!.matchAll(/\S+/g)) {
                  range.setStart(walker.currentNode, token.index!);
                  range.setEnd(walker.currentNode, token.index! + token[0].length);
                  if (range.getClientRects().length !== 1) split.push(token[0]);
                }
              }
            }
            const button = root.querySelector("button")!;
            const rect = button.getBoundingClientRect();
            const css = getComputedStyle(button);
            return {
              split,
              fonts: labels.map(el => parseFloat(getComputedStyle(el).fontSize)),
              fits: labels.every(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) &&
                document.documentElement.scrollWidth <= innerWidth,
              target: Math.min(rect.height, rect.width) >= 44,
              focused: button === document.activeElement && parseFloat(css.outlineWidth) >= 2 &&
                [rect.top + 1, rect.bottom - 1].every(y => button.contains(document.elementFromPoint(rect.left + rect.width / 2, y))),
            };
          });
          expect.soft(result, `${factor}x ${size}% ${loading ? "loading" : "failed"}`).toEqual({
            split: [], fonts: [14 * size / 100, 14 * size / 100], fits: true, target: true, focused: true,
          });
        };
        await check(false);
        let finish!: () => void;
        gate = new Promise<void>(resolve => { finish = resolve; });
        try {
          await page.keyboard.press("Enter");
          await expect(retry).toBeDisabled();
          await check(true);
          await page.keyboard.press("Space");
          await expect(price).toHaveValue("17");
          await expect(amount).toHaveValue("2");
        } finally { finish(); }
        const expected = factor === "10" ? "210" : "300";
        const ask = main.getByRole("button", { name: TERMINAL.useAsk(expected, "VQ"), exact: true });
        await expect(ask).toBeVisible();
        await expect(group).toBeFocused();
        await expect(price).toHaveValue("17");
        await page.keyboard.press("Tab");
        await expect(ask).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(price).toHaveValue(expected);
        await expect(amount).toHaveValue("2");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await group.selectOption("1");
      }
      expect(methods).toEqual(Array(6).fill("GET"));
    });
  }
}
