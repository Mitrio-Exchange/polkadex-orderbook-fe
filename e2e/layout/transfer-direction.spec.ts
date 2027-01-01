import { expect, test, type Locator } from "@playwright/test";
import { MOVE_FUNDS as M } from "../../src/copy/moveFunds";

test.use({ hasTouch: true, reducedMotion: "reduce" });

async function visibleFocus(button: Locator) {
  await expect(button).toBeFocused();
  const result = await button.evaluate(el => {
    const box = el.getBoundingClientRect();
    const mid = box.left + box.width / 2;
    return {
      outline: parseFloat(getComputedStyle(el).outlineWidth),
      clear: [box.top + 2, box.bottom - 2].every(y =>
        y >= 0 && y < innerHeight && el.contains(document.elementFromPoint(mid, y))),
    };
  });
  expect.soft(result.outline).toBeGreaterThanOrEqual(2);
  expect.soft(result.clear, "direction focus clear of sticky navigation").toBe(true);
}

async function checkDirections(main: Locator, selected: string) {
  const boxes = [];
  for (const name of [M.toTrading, M.toWallet]) {
    const action = main.getByRole("button", { name, exact: true, pressed: name === selected });
    await expect(action).toHaveText(name);
    const metrics = await action.evaluate(el => {
      const box = el.getBoundingClientRect();
      const range = document.createRange();
      const tree = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const split: string[] = [];
      while (tree.nextNode()) {
        for (const match of tree.currentNode.textContent!.matchAll(/\S+/g)) {
          range.setStart(tree.currentNode, match.index!);
          range.setEnd(tree.currentNode, match.index! + match[0].length);
          const rect = range.getBoundingClientRect();
          if (range.getClientRects().length !== 1 || rect.left < box.left - 1 || rect.right > box.right + 1 ||
              rect.top < box.top - 1 || rect.bottom > box.bottom + 1) split.push(match[0]);
        }
      }
      return {
        marked: getComputedStyle(el).textDecorationLine.includes("underline"),
        split, size: parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize),
        target: Math.min(box.height, box.width), fits: box.left >= 0 && box.right <= innerWidth,
        left: box.left, right: box.right, top: box.top, bottom: box.bottom,
      };
    });
    expect.soft(metrics.size, name + " scales with the form").toBeGreaterThanOrEqual(0.8125);
    expect.soft(metrics.marked, "mark only the selected direction").toBe(name === selected);
    expect.soft(metrics.split, name).toEqual([]);
    expect(metrics.target).toBeGreaterThanOrEqual(44);
    expect(metrics.fits).toBe(true);
    boxes.push(metrics);
  }
  expect(boxes[0].right <= boxes[1].left + 1 || boxes[0].bottom <= boxes[1].top + 1).toBe(true);
}

async function checkSummary(main: Locator, source: string, destination: string) {
  const coin = main.getByRole("combobox", { name: M.coin });
  const summary = main.locator("dl").filter({ has: main.page().getByText(source, { exact: true }) });
  await expect(summary.getByRole("term")).toHaveText(["From", "To"]);
  await expect(summary.getByRole("definition")).toHaveText([source, destination]);
  const coinTop = await coin.evaluate(el => el.getBoundingClientRect().top + scrollY);
  let previous: { top: number; right: number; bottom: number } | undefined;
  for (const label of ["From", source, "To", destination]) {
    const value = summary.getByText(label, { exact: true });
    await expect(value).toBeVisible();
    const words = await value.evaluate(el => {
      const range = document.createRange();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const parts = [];
      while (walker.nextNode()) {
        for (const match of walker.currentNode.textContent!.matchAll(/\S+/g)) {
          range.setStart(walker.currentNode, match.index!);
          range.setEnd(walker.currentNode, match.index! + match[0].length);
          const box = range.getBoundingClientRect();
          parts.push({ word: match[0], lines: range.getClientRects().length, left: box.left, right: box.right,
            top: box.top + scrollY, bottom: box.bottom + scrollY, viewport: innerWidth });
        }
      }
      return { parts, visible: el.checkVisibility({ checkOpacity: true }),
        size: parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize) };
    });
    expect(words.visible).toBe(true);
    expect(words.size).toBeGreaterThanOrEqual(0.875);
    expect(words.parts.map(part => part.word).join(" ")).toBe(label);
    for (const part of words.parts) {
      expect.soft(part.lines, "keep " + part.word + " intact").toBe(1);
      expect(part.left).toBeGreaterThanOrEqual(-1);
      expect(part.right).toBeLessThanOrEqual(part.viewport + 1);
      expect(part.bottom).toBeLessThanOrEqual(coinTop);
      if (previous) {
        expect.soft(part.top >= previous.bottom - 1 ||
          (Math.abs(part.top - previous.top) <= 1 && part.left >= previous.right - 1), "source before destination").toBe(true);
      }
      previous = part;
    }
  }
  expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [375, 200], [1280, 100], [1280, 200], [1280, 400], [768, 400]]) {
    test(`Transfer direction summary in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const open = async (mode: string) => {
        await page.goto(`/e2e/layout/index.html?connected&transferCoin=${mode}&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        await page.evaluate(() => document.fonts.ready);
      };
      const main = page.getByRole("main");
      const coin = main.getByRole("combobox", { name: M.coin });
      const input = main.getByRole("textbox", { name: M.amount });
      await open("fixed");
      await expect(coin).toBeDisabled();
      await expect(coin).toHaveValue("local:340282366920938463463374607431768211455");
      await checkSummary(main, M.inWallet, M.ready);
      await input.tap();
      await input.fill("0.0123");
      await expect(input).toBeFocused();
      await expect(input).toHaveValue("0.0123");

      await open("available");
      // The fixture has the real header. Reserve the maximum phone navigation height.
      await main.evaluate(el => {
        const bar = document.createElement("nav");
        bar.className = "md:hidden";
        bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
        el.after(bar);
      });
      await checkDirections(main, M.toTrading);
      await checkSummary(main, M.inWallet, M.ready);
      await input.fill("0.0123");
      const send = main.getByRole("button", { name: M.toWallet });
      await main.getByRole("button", { name: M.toTrading }).focus();
      await page.keyboard.press("Tab");
      await visibleFocus(send);
      await page.keyboard.press("Enter");
      await expect(send).toBeFocused();
      await expect(send).toHaveAttribute("aria-pressed", "true");
      await checkSummary(main, M.ready, M.inWallet);
      await checkDirections(main, M.toWallet);
      // Check the newly mounted button after the destination has changed.
      await expect(main.getByRole("button", { name: M.toWallet, pressed: true })).toBeFocused();
      await visibleFocus(send);
      await expect(coin).toHaveValue("native");
      // Existing safety behaviour clears the previous amount on direction change.
      await expect(input).toHaveValue("");
      const add = main.getByRole("button", { name: M.toTrading });
      if (width === 768 && text === 400) {
        // Come back from the coin list after reading below the wrapped header.
        await coin.focus();
        await coin.evaluate(el => el.scrollIntoView({ block: "center" }));
        await page.keyboard.press("Shift+Tab");
        await visibleFocus(send);
        await page.keyboard.press("Shift+Tab");
        await visibleFocus(add);
        await page.keyboard.press("Space");
        await checkSummary(main, M.inWallet, M.ready);
        await visibleFocus(add);
        await expect(add).toHaveAttribute("aria-pressed", "true");
        await expect(coin).toHaveValue("native");
        await send.tap();
        await checkSummary(main, M.ready, M.inWallet);
      }
      await add.tap();
      await expect(add).toHaveAttribute("aria-pressed", "true");
      await checkDirections(main, M.toTrading);
      await checkSummary(main, M.inWallet, M.ready);
      await expect(coin).toHaveValue("native");
      await expect(main.getByRole("button", { name: M.confirm })).toBeDisabled();
      await expect(page.locator("html")).not.toHaveAttribute("data-fixture-sends", /.+/);
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 200], [320, 400], [1280, 100]]) {
    test(`Transfer direction summary in the trade sheet in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/e2e/layout/index.html?connected&transferCoin=sheet&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      const sheet = page.getByRole("dialog", { name: M.addTitle });
      await expect(sheet).toBeFocused();
      await expect(sheet.getByRole("button", { name: M.toTrading, exact: true })).toHaveCount(0);
      await expect(sheet.getByRole("button", { name: M.toWallet, exact: true })).toHaveCount(0);
      await expect(sheet).toHaveCSS("opacity", "1");
      expect(await sheet.locator(":scope > div").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await checkSummary(sheet, M.inWallet, M.ready);
      const coin = sheet.getByRole("combobox", { name: M.coin });
      await expect(coin).toBeDisabled();
      await expect(coin).toHaveValue("local:340282366920938463463374607431768211455");
      const amount = sheet.getByRole("textbox", { name: M.amount });
      await page.keyboard.press("Tab");
      await expect(amount).toBeFocused();
      await expect(amount).toHaveValue("0.0123");
      await amount.tap();
      await expect(amount).toHaveValue("0.0123");
      await expect(sheet.getByRole("button", { name: M.confirm })).toBeDisabled();
    });
  }
}
