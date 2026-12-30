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

for (const theme of ["dark", "light"]) {
  for (const [width, height, size] of [[320, 720, 200], [320, 568, 400], [1280, 720, 200]]) {
    test(`Simple result reading and recovery in ${theme} at ${width}px and ${size}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const [reason, icon, actions] of [
        ["traded", "✓", []],
        ["lost", "!", [SIMPLE_TRADE.viewHistory]],
        ["InsufficientFunds", "×", [TERMS.funds, SIMPLE_TRADE.tryAgain]],
        ["OutOfScopeMarket", "×", [DEVICE_TRADE.manage, DEVICE_TRADE.markets]],
      ] as const) {
        await page.goto(`/e2e/layout/index.html?result=${reason}&text=${size}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const dialog = page.getByRole("dialog");
        const done = dialog.getByRole("button", { name: SIMPLE_TRADE.done });
        await expect(dialog).toHaveCSS("opacity", "1");
        await page.evaluate(() => document.fonts.ready);
        await expect(done).toBeFocused();
        // A bounding box in the viewport can still sit behind the sticky action.
        // Read the actual outcome, including the negation on an uncertain reply.
        const headline = reason === "traded" ? SIMPLE_TRADE.bought("1.9", "Unit", "4", "VQ")
          : reason === "lost" ? SIMPLE_TRADE.unknownResult : SIMPLE_TRADE.failedBuy;
        const cue = reason === "traded" ? headline.split("1.9")[0].trim() : headline.split(". ")[0] + ".";
        const title = dialog.getByText(headline, { exact: true });
        const words = await title.evaluate((el, length) => {
          const range = document.createRange();
          range.setStart(el.firstChild!, 0);
          range.setEnd(el.firstChild!, length);
          const box = range.getBoundingClientRect();
          return { top: box.top, bottom: box.bottom };
        }, cue.length);
        const footer = await done.evaluate(el => el.parentElement!.getBoundingClientRect().top);
        expect.soft(words.top, reason).toBeGreaterThanOrEqual(0);
        expect.soft(words.bottom, reason).toBeLessThanOrEqual(footer);
        const mark = dialog.getByText(icon, { exact: true });
        await expect(mark).toHaveAttribute("aria-hidden", "true");
        const shape = await mark.evaluate(el => {
          const box = el.getBoundingClientRect();
          const text = document.createRange();
          text.selectNodeContents(el);
          const glyph = text.getBoundingClientRect();
          return { width: box.width, height: box.height, glyph: glyph.height,
            offset: Math.abs(glyph.left + glyph.width / 2 - box.left - box.width / 2) };
        });
        expect.soft(shape.height, reason).toBeCloseTo(shape.width, 0);
        expect.soft(shape.glyph, reason).toBeLessThanOrEqual(shape.height);
        expect.soft(shape.offset, reason).toBeLessThan(2);
        await expect.soft(mark, reason).toBeInViewport({ ratio: 0.99, timeout: 400 });
        await expect.soft(done, reason).toBeInViewport({ ratio: 0.99, timeout: 400 });
        const bounds = await done.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const css = getComputedStyle(el);
          const ring = parseFloat(css.outlineWidth) + parseFloat(css.outlineOffset);
          return { ring, margin: Math.min(rect.left, innerWidth - rect.right, rect.top, innerHeight - rect.bottom) };
        });
        expect.soft(bounds.margin, reason).toBeGreaterThanOrEqual(bounds.ring);
        expect.soft(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), reason).toBeLessThanOrEqual(1);
        const result = dialog.getByRole("status");
        const more = dialog.locator("[data-result-more]");
        const hasMore = await result.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop > 1);
        if (hasMore) {
          await expect.soft(more, reason + " has more guidance below").toBeInViewport({ ratio: 0.99, timeout: 500 });
          if (await more.isVisible()) {
            await expect(more).toHaveAttribute("aria-hidden", "true");
            const box = (await more.boundingBox())!;
            expect.soft(box.y, reason).toBeGreaterThanOrEqual(words.bottom - 1);
            expect.soft(box.y + box.height, reason).toBeLessThanOrEqual((await done.boundingBox())!.y);
          }
        } else {
          await expect.soft(more, reason + " fits").toBeHidden();
        }
        if (size === 400) {
          expect.soft(hasMore, reason).toBe(true);
          if (reason !== "lost") {
            expect.soft(await title.evaluate(el => {
              const range = document.createRange();
              range.selectNodeContents(el);
              return range.getBoundingClientRect().bottom;
            }), reason + " complete outcome above cue").toBeLessThanOrEqual((await more.boundingBox())!.y);
          }
          await page.keyboard.press("End");
          // Wait for native keyboard scrolling to finish before reversing it.
          await expect.poll(() => result.evaluate(el =>
            el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
          await expect.soft(more, reason + " at the end").toBeHidden({ timeout: 500 });
          if (reason === "lost") {
            expect.soft(await title.evaluate((el, offset) => {
              const range = document.createRange();
              range.setStart(el.firstChild!, offset);
              range.setEnd(el.firstChild!, el.textContent!.length);
              return range.getBoundingClientRect().top;
            }, cue.length + 1), "the whole History instruction still fits at the end")
              .toBeGreaterThanOrEqual((await result.boundingBox())!.y - 1);
          }
          await expect.soft(mark, reason).not.toBeInViewport({ timeout: 800 });
          await expect.soft(done, reason).toBeInViewport({ ratio: 0.99, timeout: 500 });
          await page.keyboard.press("Home");
          await expect.poll(() => result.evaluate(el => el.scrollTop)).toBe(0);
          await expect.soft(more, reason + " after Home").toBeInViewport({ ratio: 0.99, timeout: 500 });
          await expect.soft(mark, reason).toBeInViewport({ ratio: 0.99, timeout: 800 });
        }
        for (const name of actions) {
          await page.keyboard.press("Tab");
          const action = dialog.getByRole(name === SIMPLE_TRADE.tryAgain ? "button" : "link", { name, exact: true });
          await expect.soft(action, reason).toBeFocused({ timeout: 500 });
          await expect.soft(action, reason).toBeInViewport({ ratio: 0.99, timeout: 500 });
          expect.soft(await action.evaluate(el => {
            const box = el.getBoundingClientRect();
            return [box.top + 2, box.bottom - 2].every(y =>
              el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
          }), name).toBe(true);
          await action.tap({ trial: true, timeout: 2000 });
        }
        await page.keyboard.press("Tab");
        await expect.soft(done, reason).toBeFocused({ timeout: 500 });
        await done.tap({ trial: true, timeout: 2000 });
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  test(`Simple result guidance follows text changes and touch in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/e2e/layout/index.html?result=lost&text=100");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const dialog = page.getByRole("dialog");
    const result = dialog.getByRole("status");
    const done = dialog.getByRole("button", { name: SIMPLE_TRADE.done });
    const history = dialog.getByRole("link", { name: SIMPLE_TRADE.viewHistory });
    const more = result.locator("[data-result-more]");
    await expect(dialog).toHaveCSS("opacity", "1");
    await page.evaluate(() => document.fonts.ready);
    const resize = (scale: number) => page.evaluate(n => {
      document.documentElement.style.fontSize = n + "%";
    }, scale);
    const fits = async () => {
      await expect(more).toBeHidden();
      await expect(history).toBeInViewport({ ratio: 0.99 });
      expect(await result.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    };
    await fits();
    await resize(400);
    await expect(done).toBeFocused();
    await expect(more).toBeVisible({ timeout: 1500 });
    await expect(more).toHaveAttribute("aria-hidden", "true");
    const arrow = more.locator("svg");
    await expect(arrow).toBeInViewport({ ratio: 0.99 });
    const box = (await arrow.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(20);
    expect(box.y + box.height).toBeLessThanOrEqual((await done.boundingBox())!.y - 4);
    await resize(100);
    await fits();
    await resize(400);
    await expect(more).toBeVisible();
    const session = await page.context().newCDPSession(page);
    for (let swipe = 0; swipe < 3 && await more.isVisible(); swipe++) {
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 160, y: 360 }] });
      for (const y of [320, 270, 220, 170, 120, 70]) {
        await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 160, y }] });
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await expect(more).toBeHidden({ timeout: 2000 });
    await expect.poll(() => result.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
    await expect(history).toBeInViewport({ ratio: 0.99 });
    await history.tap({ trial: true });
    await done.tap({ trial: true });
    await expect(dialog.getByRole("button", { name: SIMPLE_TRADE.tryAgain })).toHaveCount(0);
  });
}
