import { expect, test, type Locator } from "@playwright/test";
import { MOVE_FUNDS as M } from "../../src/copy/moveFunds";

test.use({ hasTouch: true, reducedMotion: "reduce" });

const raw = "9007199254740993.000000000000000001";
const groups = ["9,", "007,", "199,", "254,", "740,", "993", ".000", "000", "000", "000", "000", "001"];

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
        if (top === undefined || Math.abs(rect.top - top) > 1) {
          top = rect.top;
          lines.push("");
        }
        lines[lines.length - 1] += text[i];
      }
    }
    return { lines, selected, text: field.textContent, visible: field.checkVisibility({ checkOpacity: true }),
      size: parseFloat(getComputedStyle(field).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize) };
  }, start);
  expect(result.text).toBe(expected);
  expect(result.selected).toBe(expected);
  expect(result.visible).toBe(true);
  expect(result.size).toBeGreaterThanOrEqual(0.75);
  const boundaries = groups.map((_, i) => groups.slice(0, i + 1).join("").length);
  let offset = 0;
  for (const line of result.lines.slice(0, -1)) {
    offset += line.length;
    expect.soft(boundaries, "split group in " + result.lines.join(" / ")).toContain(offset);
  }
  expect.soft(result.lines.at(-1)).toContain(unit);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100], [1280, 200]]) {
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
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.locator("html")).not.toHaveAttribute("data-fixture-sends", /.+/);
    });
  }
}
