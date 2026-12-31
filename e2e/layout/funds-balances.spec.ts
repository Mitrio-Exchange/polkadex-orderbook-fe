import { expect, test, type Locator } from "@playwright/test";
import { TERMS } from "../../src/copy/terms";
import { UNKNOWN_FIGURE } from "../../src/lib/trading/tickerDisplay";
import { FUNDS } from "../../src/copy/funds";

test.use({ hasTouch: true });

async function checkBalance(field: Locator, value: string) {
  await expect(field).toBeVisible();
  expect.soft(await field.ariaSnapshot()).toContain(value);
  const rendered = await field.evaluate(el => {
    if (!el.checkVisibility({ checkOpacity: true })) throw new Error("Hidden balance");
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const selected = selection.toString();
    selection.removeAllRanges();

    // Measure each character even when the formatter inserts wrap opportunities.
    const bounds = el.getBoundingClientRect();
    if (el.clientHeight && el.scrollHeight > el.clientHeight + 1) throw new Error("Clipped balance");
    const lines: string[] = [];
    const gaps: number[] = [];
    let previous: DOMRect | undefined;
    const size = parseFloat(getComputedStyle(el).fontSize);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let baseline: number | undefined;
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!;
      for (let i = 0; i < text.length; i++) {
        range.setStart(walker.currentNode, i);
        range.setEnd(walker.currentNode, i + 1);
        const box = range.getBoundingClientRect();
        if (text[i] === " ") continue;
        if (box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1 ||
            box.left < bounds.left - 1 || box.right > bounds.right + 1) throw new Error("Balance outside field");
        if (!box.width || box.left < -1 || box.right > innerWidth + 1) throw new Error("Missing balance character");
        gaps.push(previous && Math.abs(previous.top - box.top) <= 1 ? (box.left - previous.right) / size : -1);
        previous = box;
        if (baseline === undefined || Math.abs(box.top - baseline) > 1) {
          baseline = box.top;
          lines.push("");
        }
        lines[lines.length - 1] += text[i];
      }
    }
    return { lines, gaps, selected, text: el.textContent,
      size: parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize) };
  });
  expect(rendered.size).toBeGreaterThanOrEqual(value.includes(" ") ? 1 : 0.875);
  expect(rendered.text).toBe(value);
  expect(rendered.selected).toBe(value);
  const [amount, unit] = value.split(" ");
  const [whole, fraction] = amount.split(".");
  // Allow wrapping between triplets, at the decimal boundary or before the unit.
  const boundaries = new Set([whole.length, amount.length]);
  for (let at = whole.length - 3; at > 0; at -= 3) boundaries.add(at);
  for (let at = 3; at < (fraction?.length ?? 0); at += 3) boundaries.add(whole.length + 1 + at);
  // A soft break alone still leaves a dense run of digits on wider lines.
  // Separate triplets visually, without opening a gap beside the point.
  const misplaced = rendered.gaps.slice(0, amount.length).some((gap, i) => {
    if (gap < 0) return false;
    return boundaries.has(i) && i !== whole.length ? gap < 0.07 : gap > 0.04;
  });
  expect.soft(misplaced, "visible triplet boundaries with a continuous decimal").toBe(false);
  let offset = 0;
  for (const line of rendered.lines.slice(0, -1)) {
    offset += line.length;
    expect.soft(boundaries.has(offset), "split group in " + rendered.lines.join(" / ")).toBe(true);
  }
  if (unit) expect.soft(rendered.lines.at(-1)).toContain(unit);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100], [1280, 200]]) {
    test(`Funds balance groups in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.goto(`/e2e/layout/index.html?connected&funds&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      // The layout fixture includes the header. Reserve the maximum AppShell phone bar.
      await page.getByRole("main").evaluate(el => {
        const bar = document.createElement("nav");
        bar.className = "md:hidden";
        bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
        el.after(bar);
      });
      const rows = page.getByRole("list", { name: FUNDS.coins }).getByRole("listitem");
      await expect(rows).toHaveCount(2);
      for (const [index, id] of ["native", "local:7"].entries()) {
        const row = rows.nth(index);
        await checkBalance(row.locator("strong"), "9007199254740993.00000000000000001 UNIT");
        const amounts = row.locator("dd");
        await checkBalance(amounts.nth(0), "9007199254740993.000000000000000001");
        await checkBalance(amounts.nth(1), "0.000000000000000009");
        await checkBalance(amounts.nth(2), index ? "3" : "9007199254740993.000000000000000019");
        if (!index) await checkBalance(amounts.nth(3), "3");
        const add = row.getByRole("link", { name: FUNDS.addCoin(`UNIT (${id})`), exact: true });
        await expect(add).toHaveAttribute("href", "/wallet/transfer?direction=to-trading&asset=" + encodeURIComponent(id));
        await add.focus();
        await expect(add).toBeFocused();
      }
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const hide = page.getByRole("checkbox", { name: FUNDS.hideZero });
      await hide.tap();
      await expect(hide).not.toBeChecked();
      await page.keyboard.press("Space");
      await expect(hide).toBeChecked();
      for (const row of await rows.all()) {
        await page.keyboard.press("Tab");
        const add = row.getByRole("link");
        await expect(add).toBeFocused();
        await expect(add).toHaveCSS("outline-style", "solid");
        expect.soft(await add.evaluate(el => {
          const box = el.getBoundingClientRect();
          return box.height >= 44 && box.width >= 44 && [box.top - 4, box.bottom + 4].every(y =>
            y >= 0 && y < innerHeight && !document.elementFromPoint(box.left + box.width / 2, y)?.closest("nav, header"));
        }), "Add target and focus clear of navigation").toBe(true);
      }
    });
  }
}

test("Funds balance groups also fit inside Advanced with pending transfers and a long symbol", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/e2e/layout/index.html?advancedWaiting&connected&fundsTab&sizingBalance=long&text=200");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
  await main.getByRole("button", { name: TERMS.funds, exact: true }).tap();
  const rows = main.getByRole("list", { name: FUNDS.coins }).getByRole("listitem");
  await expect(rows).toHaveCount(2, { timeout: 1800 });
  await page.evaluate(() => document.fonts.ready);
  const amount = "9007199254740993.00000000000000001";
  await checkBalance(rows.first().locator("strong"), amount + " UNIT");
  const ticker = "LONGASSETIDENTIFIER";
  const other = rows.last();
  await expect(other.locator("strong")).toHaveText(amount + " " + ticker);
  await expect(other.getByText(FUNDS.toExchange(amount, ticker))).toBeVisible();
  await expect(other.getByText(FUNDS.toWalletUnknown)).toBeVisible();
  for (const row of await rows.all()) {
    expect.soft(await row.evaluate(el => {
      const box = el.getBoundingClientRect();
      const panel = el.closest(".overflow-auto");
      return box.left >= 0 && box.right <= innerWidth && panel !== null && panel.scrollWidth <= panel.clientWidth + 1;
    }), "rows fit the Advanced panel").toBe(true);
    expect.soft(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "no sideways row scrolling").toBe(true);
    expect.soft(await row.evaluate(el => Array.from(el.querySelectorAll("strong, dd, p")).every(field => {
      const range = document.createRange();
      range.selectNodeContents(field);
      const box = el.getBoundingClientRect();
      return Array.from(range.getClientRects()).every(line => line.left >= box.left - 1 && line.right <= box.right + 1);
    })), "all figures inside row").toBe(true);
  }
});

test("Funds balance groups recover from old or missing values without exposing cached digits", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const rows = page.getByRole("list", { name: FUNDS.coins }).getByRole("listitem");
  for (const [state, message] of [["loading", FUNDS.checking], ["failed", FUNDS.notRefreshed], ["stale", FUNDS.stale]]) {
    await page.goto("/e2e/layout/index.html?connected&funds=" + state + "&text=200");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText(message, { timeout: 1000 });
    await expect(rows.first()).not.toContainText("900719");
    await expect(rows.first().locator("strong")).toHaveText(UNKNOWN_FIGURE);
  }
  await page.goto("/e2e/layout/index.html?connected&funds&text=200");
  await checkBalance(rows.first().locator("strong"), "9007199254740993.00000000000000001 UNIT");
});
