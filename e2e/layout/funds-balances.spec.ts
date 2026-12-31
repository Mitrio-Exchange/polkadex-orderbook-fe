import { expect, test, type Locator } from "@playwright/test";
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
    const lines: string[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let baseline: number | undefined;
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!;
      for (let i = 0; i < text.length; i++) {
        range.setStart(walker.currentNode, i);
        range.setEnd(walker.currentNode, i + 1);
        const box = range.getBoundingClientRect();
        if (text[i] === " ") continue;
        if (!box.width || box.left < -1 || box.right > innerWidth + 1) throw new Error("Missing balance character");
        if (baseline === undefined || Math.abs(box.top - baseline) > 1) {
          baseline = box.top;
          lines.push("");
        }
        lines[lines.length - 1] += text[i];
      }
    }
    return { lines, selected, text: el.textContent,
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
