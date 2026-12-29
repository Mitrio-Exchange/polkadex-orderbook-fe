import { expect, test } from "@playwright/test";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMS } from "../../src/copy/terms";
import { DEVICE_TRADE } from "../../src/copy/deviceTrade";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [390, 200]]) {
  for (const [reason, labels] of [
    ["InsufficientFunds", [TERMS.funds, SIMPLE_TRADE.tryAgain]],
    ["MarketDisabled", [TERMS.markets]],
    ["lost", [SIMPLE_TRADE.viewHistory]],
    ["OutOfScopeMarket", [DEVICE_TRADE.manage, DEVICE_TRADE.markets]],
  ] as const) {
    test(`Simple result ${reason} at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 568 });
      await page.goto(`/e2e/layout/index.html?result=${reason}&text=${text}`);
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: SIMPLE_TRADE.done })).toBeFocused();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const label of [SIMPLE_TRADE.done, ...labels]) {
        const control = dialog.getByRole(label === SIMPLE_TRADE.done || label === SIMPLE_TRADE.tryAgain ? "button" : "link",
          { name: label, exact: true });
        await control.scrollIntoViewIfNeeded();
        const box = (await control.boundingBox())!;
        expect.soft(box.height, label).toBeGreaterThanOrEqual(44);
        expect.soft(box.width, label).toBeGreaterThanOrEqual(44);
        expect.soft(box.x, label).toBeGreaterThanOrEqual(0);
        expect.soft(box.x + box.width, label).toBeLessThanOrEqual(width);
        await expect.soft(control).toBeInViewport({ ratio: 0.99, timeout: 500 });
      }
      const headline = dialog.getByText(reason === "lost" ? SIMPLE_TRADE.unknownResult : SIMPLE_TRADE.failedBuy, { exact: true });
      await headline.scrollIntoViewIfNeeded();
      await expect.soft(headline).toBeInViewport({ ratio: 0.99, timeout: 500 });
      expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await dialog.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(-1);
    });
  }
}

for (const theme of ["dark", "light"]) {
  for (const [width, size] of [[320, 200], [1280, 100]]) {
    test(`Simple outcome colours and recovery links in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      for (const [reason, icon, token, link] of [
        ["traded", "✓", "success", null],
        ["lost", "!", "attention", SIMPLE_TRADE.viewHistory],
        ["InsufficientFunds", "×", "failure", TERMS.funds],
        ["OutOfScopeMarket", "×", "failure", DEVICE_TRADE.manage],
      ] as const) {
        await page.goto(`/e2e/layout/index.html?result=${reason}&text=${size}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const dialog = page.getByRole("dialog");
        const done = dialog.getByRole("button", { name: SIMPLE_TRADE.done });
        await expect(done).toBeFocused();
        await page.evaluate(() => document.fonts.ready);
        const mark = dialog.getByText(icon, { exact: true });
        await expect(mark).toBeVisible();
        const colors = await mark.evaluate((el, name) => {
          const style = getComputedStyle(el);
          const sample = document.createElement("span");
          sample.style.backgroundColor = `color-mix(in srgb, var(--${name}) 12%, transparent)`;
          sample.style.color = name === "attention" ? "var(--text)" : `var(--${name})`;
          el.append(sample);
          const expected = getComputedStyle(sample);
          const pair = { actual: [style.backgroundColor, style.color], expected: [expected.backgroundColor, expected.color] };
          sample.remove();
          return pair;
        }, token);
        expect.soft(colors.actual, reason).toEqual(colors.expected);
        if (link) {
          const action = dialog.getByRole("link", { name: link, exact: true });
          const text = await dialog.evaluate(el => getComputedStyle(el).color);
          await expect.soft(action).toHaveCSS("color", text, { timeout: 500 });
          await expect(action).toHaveCSS("text-decoration-line", "underline");
          if (reason === "lost") {
            await page.keyboard.press("Tab");
            await expect(action).toBeFocused();
            await expect(dialog.getByRole("button", { name: SIMPLE_TRADE.tryAgain })).toHaveCount(0);
          }
        }
        expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      }
    });
  }
}

for (const theme of ["dark", "light"]) {
  for (const [width, text] of [[320, 200], [1280, 100]]) {
    test(`Simple result opens with outcome and focus visible in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      for (const [reason, headline] of [
        ["traded", SIMPLE_TRADE.bought("1.9", "Unit", "4", "VQ")],
        ["lost", SIMPLE_TRADE.unknownResult],
        ["InsufficientFunds", SIMPLE_TRADE.failedBuy],
        ["OutOfScopeMarket", SIMPLE_TRADE.failedBuy],
      ] as const) {
        await page.goto(`/e2e/layout/index.html?result=${reason}&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const dialog = page.getByRole("dialog");
        const done = dialog.getByRole("button", { name: SIMPLE_TRADE.done });
        await expect(dialog).toHaveCSS("opacity", "1");
        await page.evaluate(() => document.fonts.ready);
        // Inspect the initial scroll position before any action can reveal the hidden control.
        await expect(done).toBeFocused();
        await expect.soft(dialog.getByText(headline, { exact: true }), reason)
          .toBeInViewport({ ratio: 0.99, timeout: 700 });
        await expect.soft(done, reason).toBeInViewport({ ratio: 0.99, timeout: 700 });
        expect.soft(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), reason).toBeLessThanOrEqual(1);
      }
    });
  }
}
