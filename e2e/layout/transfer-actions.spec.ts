import { expect, test, type Locator } from "@playwright/test";
import { MOVE_FUNDS as M } from "../../src/copy/moveFunds";
import { TRANSFER_PROGRESS as T } from "../../src/copy/transferProgress";

test.use({ hasTouch: true, reducedMotion: "reduce" });

async function readable(button: Locator, label: string) {
  await expect(button).toHaveAccessibleName(label);
  await expect(button).toHaveText(label);
  const metrics = await button.evaluate(el => {
    const box = el.getBoundingClientRect();
    const split: string[] = [];
    const tree = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (tree.nextNode()) {
      for (const word of tree.currentNode.textContent!.matchAll(/\S+/g)) {
        range.setStart(tree.currentNode, word.index);
        range.setEnd(tree.currentNode, word.index + word[0].length);
        const lines = Array.from(range.getClientRects());
        if (lines.length !== 1 || lines.some(line =>
          line.left < box.left - 1 || line.right > box.right + 1 ||
          line.top < box.top - 1 || line.bottom > box.bottom + 1)) split.push(word[0]);
      }
    }
    return { split, target: Math.min(box.width, box.height), size: parseFloat(getComputedStyle(el).fontSize) /
      parseFloat(getComputedStyle(document.documentElement).fontSize), fits: box.left >= 0 && box.right <= innerWidth };
  });
  expect.soft(metrics.split, label).toEqual([]);
  expect(metrics.target).toBeGreaterThanOrEqual(44);
  expect(metrics.size).toBeGreaterThanOrEqual(0.875);
  expect(metrics.fits).toBe(true);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 200], [320, 100], [1280, 100], [1280, 200]]) {
    test(`Transfer action labels in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", { value: {
          writeText: async (value: string) => {
            if (value !== "0x" + "aB12".repeat(16)) throw new Error("Unexpected fixture reference");
          },
        } });
      });
      await page.goto(`/e2e/layout/index.html?connected&transferCoin=unconfirmed&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      const main = page.getByRole("main");
      const confirm = main.getByRole("button", { name: M.confirm });
      await expect(confirm).toBeDisabled();
      await readable(confirm, M.confirm);
      await main.getByRole("textbox", { name: M.amount }).fill("1");
      await expect(confirm).toBeEnabled({ timeout: 1200 });
      await readable(confirm, M.confirm);
      await confirm.focus();
      await page.keyboard.press("Enter");
      await expect(confirm).toHaveAttribute("aria-busy", "true");
      await expect(confirm).toBeDisabled();
      await expect(confirm).toHaveAccessibleName(M.confirm);
      await expect(confirm).toHaveAccessibleDescription(T.preparing);
      await page.setViewportSize({ width: width + 10, height: 800 });
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => window.dispatchEvent(new Event("fixture-transfer-unknown")));
      await expect(main.getByText(T.unknown, { exact: true })).toBeVisible();
      await expect(main.getByText(T.noRepeat)).toBeVisible();
      const reference = main.locator("code");
      await expect(reference).toHaveText("0x" + "aB12".repeat(16));
      await expect(reference).toHaveCSS("user-select", "all");
      expect(await reference.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      const copy = main.getByRole("button", { name: T.copy });
      await readable(copy, T.copy);
      await copy.tap();
      await expect(main.getByRole("status", { name: T.copy })).toHaveText(T.copied);
      await expect(confirm).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-fixture-sends", "1");
    });
  }
}
