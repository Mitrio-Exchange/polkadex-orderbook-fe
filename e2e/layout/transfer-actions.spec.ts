import { expect, test, type Locator } from "@playwright/test";
import { TERMS } from "../../src/copy/terms";
import { MOVE_FUNDS as M } from "../../src/copy/moveFunds";
import { TRANSFER_PROGRESS as T } from "../../src/copy/transferProgress";

test.use({ hasTouch: true, reducedMotion: "reduce" });

async function readable(button: Locator, label: string) {
  await expect(button).toHaveAccessibleName(label);
  await expect(button).toHaveText(label);
  const metrics = await button.evaluate(el => {
    if (!el.checkVisibility({ checkOpacity: true })) throw new Error("Invisible action");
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

async function copyFeedback(message: Locator, cue: string) {
  // Read the outcome before the user scrolls or moves to the next control.
  await expect.soft.poll(() => message.evaluate((el, phrase) => {
    const text = el.firstChild;
    const start = text?.textContent?.indexOf(phrase) ?? -1;
    if (!text || start < 0) return false;
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + phrase.length);
    const lines = Array.from(range.getClientRects()).filter(line => line.width > 0);
    return lines.length > 0 && lines.every(line => line.left >= 0 && line.right <= innerWidth &&
      line.top >= 0 && line.bottom <= innerHeight &&
      [line.top + 1, line.bottom - 1].every(y => el.contains(document.elementFromPoint(line.left + line.width / 2, y))));
  }, cue), { message: cue + " clears the sticky navigation", timeout: 800 }).toBe(true);
}

async function keyboardFocus(button: Locator) {
  await expect(button).toBeFocused();
  await expect.soft(button).toHaveCSS("outline-style", "solid", { timeout: 500 });
  await expect.soft.poll(() => button.evaluate(el => {
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2;
    return [box.top - 4, box.top + box.height / 2, box.bottom + 4].every(y =>
      y >= 0 && y < innerHeight && !document.elementFromPoint(x, y)?.closest("nav, header"));
  }), { timeout: 800 }).toBe(true);
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 400], [320, 200], [320, 100], [1280, 100], [1280, 200], [1280, 400]]) {
    test(`Transfer action labels in ${theme} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(() => {
        let attempts = 0;
        Object.defineProperty(navigator, "clipboard", { value: {
          writeText: async (value: string) => {
            if (value !== "0x" + "aB12".repeat(16)) throw new Error("Unexpected fixture reference");
            document.documentElement.dataset.copies = String(++attempts);
            if (attempts === 1) {
              await new Promise<void>(resolve => window.addEventListener("deny-copy", () => resolve(), { once: true }));
              throw new Error("Clipboard denied");
            }
          },
        } });
      });
      await page.goto(`/e2e/layout/index.html?connected&transferCoin=unconfirmed&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      await page.evaluate(() => document.fonts.ready);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { name: M.sendTitle })).toBeVisible({ timeout: 800 });
      // The isolated fixture has the real header. Reserve the maximum AppShell phone bar.
      await main.evaluate(el => {
        const bar = document.createElement("nav");
        bar.className = "md:hidden";
        bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
        el.after(bar);
      });
      const confirm = main.getByRole("button", { name: M.confirm });
      await expect(confirm).toBeDisabled();
      await readable(confirm, M.confirm);
      await main.getByRole("textbox", { name: M.amount }).fill("1");
      await expect(confirm).toBeEnabled({ timeout: 1200 });
      await readable(confirm, M.confirm);
      await page.keyboard.press("Tab");
      if (await main.getByRole("button", { name: M.max }).evaluate(el => el === document.activeElement)) {
        await page.keyboard.press("Tab");
      }
      await expect(main.getByRole("link", { name: TERMS.history, exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await keyboardFocus(confirm);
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
      await page.keyboard.press("Tab");
      await keyboardFocus(copy);
      if (width === 320 && text === 400) {
        // Reading the reference can leave the focused button just above the bar.
        await copy.evaluate(el => scrollBy(0, el.getBoundingClientRect().bottom - innerHeight * 0.6 + 6));
      }
      await page.keyboard.down("Enter");
      await expect(copy).toHaveAttribute("aria-busy", "true");
      await expect(copy).toHaveAttribute("aria-disabled", "true");
      await readable(copy, T.copy);
      await page.keyboard.down("Enter");
      // An accessible activation can arrive without a pointer or a key event.
      await copy.evaluate(el => (el as HTMLButtonElement).click());
      await expect(page.locator("html")).toHaveAttribute("data-copies", "1", { timeout: 400 });
      await expect(main.getByRole("status", { name: T.copy })).toBeEmpty();
      // A delayed reply must not move the page under a held press.
      const button = await copy.boundingBox();
      await page.mouse.move(button!.x + 12, button!.y + 12);
      await page.keyboard.down("Space");
      await page.mouse.down();
      const held = await page.evaluate(() => scrollY);
      await page.evaluate(() => window.dispatchEvent(new Event("deny-copy")));
      await expect(main.getByRole("alert")).toHaveText(T.copyFailed);
      expect(await page.evaluate(() => scrollY)).toBe(held);
      await copyFeedback(main.getByRole("alert"), T.copyFailed.split(".")[0]);
      await page.keyboard.down("Enter");
      await page.keyboard.up("Enter");
      await page.mouse.up();
      await page.keyboard.up("Space");
      // Neither press was a retry. The original denial must stay available.
      await expect(page.locator("html")).toHaveAttribute("data-copies", "1", { timeout: 400 });
      await expect(copy).toHaveAccessibleDescription(new RegExp(T.copyFailed), { timeout: 800 });
      await expect(copy).toBeFocused();
      await copyFeedback(main.getByRole("alert"), T.copyFailed.split(".")[0]);
      const more = main.getByRole("alert").locator("svg[aria-hidden=true]");
      await expect(more).toBeInViewport({ ratio: 1, timeout: 800 });
      expect(await more.evaluate(el => {
        const box = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 1));
      })).toBe(true);
      if (width === 320 && text === 400) {
        // A touch retry near the bar cannot rely on keyboard focus scrolling.
        await copy.evaluate(el => scrollBy(0, el.getBoundingClientRect().bottom - innerHeight * 0.6 + 6));
      }
      await copy.tap();
      await expect(page.locator("html")).toHaveAttribute("data-copies", "2");
      await expect(main.getByRole("alert")).toHaveCount(0);
      await expect(main.getByRole("status", { name: T.copy })).toHaveText(T.copied);
      await copyFeedback(main.getByRole("status", { name: T.copy }), T.copied);
      if (width === 320 && text === 400) {
        // The other input may already be down when the request starts.
        const writes = page.locator("html");
        await copy.evaluate(el => scrollBy(0, el.getBoundingClientRect().bottom - innerHeight * 0.6 + 6));
        const edge = await copy.boundingBox();
        await page.mouse.move(edge!.x + 12, edge!.y + 12);
        await page.mouse.down();
        const before = await page.evaluate(() => scrollY);
        await page.keyboard.press("Enter");
        await expect(writes).toHaveAttribute("data-copies", "3");
        expect(await page.evaluate(() => scrollY)).toBe(before);
        await page.mouse.up();
        await expect.soft(writes).toHaveAttribute("data-copies", "3", { timeout: 400 });
        await copyFeedback(main.getByRole("status", { name: T.copy }), T.copied);
        await page.keyboard.down("Space");
        const count = Number(await writes.getAttribute("data-copies"));
        await copy.tap();
        await page.keyboard.up("Space");
        await expect(writes).toHaveAttribute("data-copies", String(count + 1), { timeout: 400 });
        await page.keyboard.press("Space");
        await expect(writes).toHaveAttribute("data-copies", String(count + 2));
        // Reading the reference during the press takes precedence over the reveal.
        await copy.hover();
        await page.mouse.down();
        await page.keyboard.press("Enter");
        const reading = await page.evaluate(() => { scrollBy(0, -100); return scrollY; });
        await page.mouse.up();
        await page.evaluate(() => new Promise<void>(resolve =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        expect(await page.evaluate(() => scrollY)).toBe(reading);
        await expect(writes).toHaveAttribute("data-copies", String(count + 3));
      }
      await page.setViewportSize({ width: width + 10, height: 800 });
      await page.setViewportSize({ width, height: 800 });
      await expect(main.getByText(T.unknown, { exact: true })).toBeVisible();
      await expect(main.getByText(T.noRepeat)).toBeVisible();
      await expect(reference).toHaveText("0x" + "aB12".repeat(16));
      await expect(confirm).toHaveCount(0);
      await expect(main.getByRole("button", { name: T.again })).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-fixture-sends", "1");
    });
  }
}
