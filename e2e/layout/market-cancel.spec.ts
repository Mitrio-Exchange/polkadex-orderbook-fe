import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TRADE_VIEW } from "../../src/copy/tradeView";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [1280, 720, 100]]) {
  test(`market cancellation at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?marketCancel&connected&text=${text}`);
    const action = { name: TERMINAL.marketCancel("Unit/VQ"), exact: true };
    const trigger = page.getByRole("button", action);
    await expect(trigger).toBeEnabled();
    expect.soft((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
    await expect(dialog).toBeFocused();
    await expect(dialog.getByRole("button", action)).toHaveAccessibleDescription(
      [TERMINAL.marketCount(1, "Unit/VQ"), TERMINAL.marketScope, TRADE_VIEW.losePlace].join(" "), { timeout: 1200 },
    );
    const keep = dialog.getByRole("button", { name: TERMINAL.keep });
    for (const button of [dialog.getByRole("button", { name: "Close" }), keep, dialog.getByRole("button", action)]) {
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      const box = (await button.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 700 });
    }
    expect.soft(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Shift+Tab");
    await expect(keep).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test("long market cancellation labels scale and wrap inside a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?marketCancel&connected&longMarket");
  const action = { name: TERMINAL.marketCancel("LONGASSETNAME/LONGQUOTENAME"), exact: true };
  const trigger = page.getByRole("button", action);
  const initial = await trigger.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const fits = (el: Element) => el.getBoundingClientRect().right <= 320 && el.scrollWidth <= el.clientWidth;
  expect.soft(await trigger.evaluate(fits)).toBe(true);
  expect.soft(await trigger.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(initial * 2);
  await trigger.click();
  const dialog = page.getByRole("dialog");
  for (const button of [dialog.getByRole("button", action), dialog.getByRole("button", { name: TERMINAL.keep })]) {
    expect.soft(await button.evaluate(fits)).toBe(true);
    expect.soft(await button.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(initial * 2);
  }
  const keep = (await dialog.getByRole("button", { name: TERMINAL.keep }).boundingBox())!;
  const confirm = (await dialog.getByRole("button", action).boundingBox())!;
  expect.soft(confirm.y).toBeGreaterThanOrEqual(keep.y + keep.height);
  expect.soft(await dialog.evaluate(fits)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

for (const theme of ["light", "dark"]) {
  test(`Market cancellation keeps the short pair intact above the phone warning at 400% in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/e2e/layout/index.html?marketCancel&blockedCancel&connected&text=400");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const label = TERMINAL.marketCancel("Unit/VQ");
    const action = page.getByRole("button", { name: label, exact: true });
    const warning = page.getByRole("alert");
    await expect(warning).toBeVisible();
    await expect(action).toHaveAccessibleDescription(await warning.innerText());
    await page.evaluate(() => document.fonts.ready);
    const view = await action.evaluate(el => {
      const box = el.getBoundingClientRect();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const rows: number[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let i = 0; i < node.textContent!.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          rows.push(Math.round(range.getBoundingClientRect().top));
        }
      }
      const lines = Array.from(el.textContent!.matchAll(/\S+/g), word => [
        word[0], new Set(rows.slice(word.index, word.index + word[0].length)).size,
      ]);
      return {
        lines, font: parseFloat(getComputedStyle(el).fontSize),
        fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth &&
          document.documentElement.scrollWidth <= innerWidth,
      };
    });
    expect.soft(view.lines).toEqual(label.split(" ").map(word => [word, 1]));
    expect.soft(view.font).toBeGreaterThanOrEqual(56);
    expect.soft(view.fits).toBe(true);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
