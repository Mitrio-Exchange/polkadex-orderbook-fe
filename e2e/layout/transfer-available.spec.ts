import { expect, test, type Locator } from "@playwright/test";
import { FUNDS } from "../../src/copy/funds";
import { MOVE_FUNDS as M } from "../../src/copy/moveFunds";

test.use({ hasTouch: true, reducedMotion: "reduce" });

const raw = "9007199254740993.000000000000000001";
const groups = ["9,", "007,", "199,", "254,", "740,", "993", ".000", "000", "000", "000", "000", "001"];

const entered = "1234567890123456.123456789012345670";

async function checkEntered(input: Locator, unit: string) {
  const field = await input.evaluate(el => ({
    clipped: el.scrollWidth > el.clientWidth,
    value: (el as HTMLInputElement).value,
    size: parseFloat(getComputedStyle(el).fontSize),
  }));
  const review = input.page().getByRole("main").locator("[data-entered-amount]");
  if (!field.clipped || !field.value) {
    await expect(review).toHaveCount(0);
    return;
  }
  await expect(review).toHaveText(field.value + " " + unit, { timeout: 1000 });
  await expect(review).toBeVisible();
  expect(await input.page().evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const visible = await review.evaluate((el, amount) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = el.getBoundingClientRect();
    // Group without inserting characters into a selected or copied amount.
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const selected = selection.toString();
    selection.removeAllRanges();
    const positions: DOMRect[] = [];
    const digit = document.createRange();
    const tree = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (tree.nextNode()) {
      for (let i = 0; i < tree.currentNode.textContent!.length && positions.length < amount.length; i++) {
        digit.setStart(tree.currentNode, i);
        digit.setEnd(tree.currentNode, i + 1);
        positions.push(digit.getBoundingClientRect());
      }
    }
    const point = amount.indexOf(".");
    const grouped = positions.every((rect, i) => {
      if (!i) return true;
      const previous = positions[i - 1];
      const boundary = i < point ? (point - i) % 3 === 0 : i > point + 1 && (i - point - 1) % 3 === 0;
      if (Math.abs(rect.top - previous.top) > 1) return boundary || i === point;
      const gap = (rect.left - previous.right) / parseFloat(getComputedStyle(el).fontSize);
      return boundary ? gap > 0.07 : gap < 0.04;
    });
    return {
      grouped, selected,
      hiddenFromSpeech: !!el.closest('[aria-hidden="true"]'),
      size: parseFloat(getComputedStyle(el).fontSize),
      fits: Array.from(range.getClientRects()).every(rect =>
        rect.left >= Math.max(0, box.left) - 1 && rect.right <= Math.min(innerWidth, box.right) + 1 &&
        rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1),
    };
  }, field.value);
  expect(visible.selected).toBe(field.value + " " + unit);
  expect.soft(visible.grouped, "split or ungrouped digits").toBe(true);
  expect(visible.hiddenFromSpeech).toBe(true);
  expect(visible.size).toBeGreaterThanOrEqual(field.size);
  expect(visible.fits).toBe(true);
}

async function checkAvailable(input: Locator, label: string, unit: string) {
  const start = label + ": ";
  const expected = start + groups.join("") + " " + unit;
  await expect(input).toHaveAccessibleDescription(expected);
  const result = await input.evaluate((el, prefix) => {
    const field = document.getElementById(el.getAttribute("aria-describedby")!.split(" ")[0])!;
    const box = field.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(field);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const selected = selection.toString();
    selection.removeAllRanges();
    const lines: string[] = [];
    let top: number | undefined;
    const gaps: number[] = [];
    const size = parseFloat(getComputedStyle(field).fontSize);
    let previous: DOMRect | undefined;
    let offset = 0;
    const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!;
      for (let i = 0; i < text.length; i++) {
        if (offset++ < prefix.length || text[i] === " ") continue;
        range.setStart(walker.currentNode, i);
        range.setEnd(walker.currentNode, i + 1);
        const rect = range.getBoundingClientRect();
        if (!rect.width || rect.left < Math.max(box.left, 0) - 1 || rect.right > Math.min(box.right, innerWidth) + 1 ||
            rect.top < box.top - 1 || rect.bottom > box.bottom + 1) throw new Error("Clipped available balance");
        gaps.push(previous && Math.abs(rect.top - previous.top) <= 1 ? (rect.left - previous.right) / size : -1);
        previous = rect;
        if (top === undefined || Math.abs(rect.top - top) > 1) {
          top = rect.top;
          lines.push("");
        }
        lines[lines.length - 1] += text[i];
      }
    }
    return { lines, gaps, selected, text: field.textContent, visible: field.checkVisibility({ checkOpacity: true }),
      size: parseFloat(getComputedStyle(field).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize) };
  }, start);
  expect(result.text).toBe(expected);
  expect(result.selected).toBe(expected);
  expect(result.visible).toBe(true);
  expect(result.size).toBeGreaterThanOrEqual(0.75);
  const boundaries = groups.map((_, i) => groups.slice(0, i + 1).join("").length);
  const amount = groups.join("");
  for (let i = amount.indexOf("."); i < amount.length; i++) {
    const gap = result.gaps[i];
    if (gap === -1) continue;
    if (i > amount.indexOf(".") && boundaries.includes(i)) expect.soft(gap).toBeGreaterThan(0.07);
    else expect.soft(gap).toBeLessThan(0.04);
  }
  let offset = 0;
  for (const line of result.lines.slice(0, -1)) {
    offset += line.length;
    if (offset > amount.length) break; // An oversized unit can span lines too.
    expect.soft(boundaries, "split group in " + result.lines.join(" / ")).toContain(offset);
  }
  expect.soft(result.lines.join("")).toBe(amount + unit);
  if (unit === "UNIT") expect.soft(result.lines.at(-1)).toContain(unit);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [375, 200], [1280, 100], [1280, 200]]) {
    test(`Transfer available balance for Send to wallet in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/e2e/layout/index.html?connected&transferCoin=unconfirmed&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      const main = page.getByRole("main");
      const input = main.getByRole("textbox", { name: M.amount });
      const confirm = main.getByRole("button", { name: M.confirm });
      await expect(confirm).toBeDisabled();
      await checkAvailable(input, M.ready, "UNIT");
      await input.focus();
      await page.keyboard.press("Tab");
      const max = main.getByRole("button", { name: M.max });
      await expect(max).toBeFocused();
      await max.tap();
      await expect(input).toHaveValue(raw);
      await expect(confirm).toBeEnabled();
      await expect(input).toHaveAccessibleDescription(M.ready + ": " + groups.join("") + " UNIT");
      if (width === 375 && text === 200) expect(await input.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
      const selected = "UNIT (native)";
      await checkEntered(input, selected);
      await input.fill(entered);
      await expect(input).toBeFocused();
      await checkEntered(input, selected);
      await page.keyboard.press("Tab");
      await expect(max).toBeFocused();
      await checkEntered(input, selected);
      if (width === 1280 && text === 100) {
        // Reflow can narrow a field without a window resize or a new font.
        await expect(main.locator("[data-entered-amount]")).toHaveCount(0);
        await input.evaluate(el => el.style.maxWidth = "180px");
        await expect(main.locator("[data-entered-amount]")).toHaveCount(1, { timeout: 1000 });
        await input.evaluate(el => el.style.removeProperty("max-width"));
        await expect(main.locator("[data-entered-amount]")).toHaveCount(0, { timeout: 1000 });
        await expect(max).toBeFocused();
      }
      if ((width === 375 && text === 200) || (width === 320 && text === 100)) {
        if (text === 100) await expect(main.locator("[data-entered-amount]")).toHaveCount(1);
        await page.setViewportSize({ width: 1280, height: 800 });
        if (text === 100) await expect(main.locator("[data-entered-amount]")).toHaveCount(0, { timeout: 1000 });
        await checkEntered(input, selected);
        await page.setViewportSize({ width, height: 800 });
        await checkEntered(input, selected);
        await expect(max).toBeFocused();
      }
      await expect(input).toHaveValue(entered);
      await expect(confirm).toBeEnabled();
      await expect(input).toHaveAccessibleDescription(M.ready + ": " + groups.join("") + " UNIT");
      const coin = main.getByRole("combobox", { name: M.coin });
      await coin.selectOption({ index: 1 });
      await expect(input).toHaveValue("");
      await expect(main.locator("[data-entered-amount]")).toHaveCount(0);
      await expect(confirm).toBeDisabled();
      await input.fill(raw);
      await checkEntered(input, "UNIT (local:340282366920938463463374607431768211455)");
      await input.fill("1");
      await checkEntered(input, "UNIT");
      await input.clear();
      await checkEntered(input, "UNIT");
      await expect(confirm).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.locator("html")).not.toHaveAttribute("data-fixture-sends", /.+/);
    });

    test(`Transfer available balance from wallet in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/e2e/layout/index.html?connected&transferCoin=available&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      const main = page.getByRole("main");
      const input = main.getByRole("textbox", { name: M.amount });
      const coin = main.getByRole("combobox", { name: M.coin });
      await checkAvailable(input, FUNDS.unlocked, "LONGASSETIDENTIFIER");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await input.tap();
      await input.fill(entered);
      await checkEntered(input, "LONGASSETIDENTIFIER");
      await expect(input).toHaveValue(entered);
      await expect(input).toBeFocused();
      await input.fill("1..2");
      await expect(main.locator("[data-entered-amount]")).toHaveCount(0);
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await coin.selectOption({ index: 1 });
      await expect(input).toHaveValue("");
      await checkEntered(input, "UNIT");
      await expect(input).toHaveAccessibleDescription(new RegExp(M.inWallet + ": - UNIT"));
      await expect(main.getByRole("button", { name: M.max })).toBeDisabled();
      await coin.focus();
      await page.keyboard.press("l");
      await expect(coin).toHaveValue("native");
      await checkAvailable(input, FUNDS.unlocked, "LONGASSETIDENTIFIER");
      await expect(main.getByRole("button", { name: M.confirm })).toBeDisabled();
      await expect(page.locator("html")).not.toHaveAttribute("data-fixture-sends", /.+/);
    });
  }
}

for (const state of ["loading", "failed"]) {
  test("Transfer available balance remains unknown while " + state, async ({ page }) => {
    await page.goto("/e2e/layout/index.html?connected&transferCoin=unconfirmed&funds=" + state);
    const main = page.getByRole("main");
    await expect(main.getByRole("textbox", { name: M.amount })).toHaveAccessibleDescription(new RegExp(M.ready + ": - UNIT"));
    await expect(main.getByRole("button", { name: M.max })).toBeDisabled();
    await expect(main.getByRole("button", { name: M.confirm })).toBeDisabled();
  });
}
