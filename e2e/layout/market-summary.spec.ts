import { expect, test } from "@playwright/test";
import { DAY_FIGURES } from "../../src/copy/dayFigures";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { TERMS } from "../../src/copy/terms";
import { UNKNOWN_FIGURE } from "../../src/lib/trading/tickerDisplay";

// Real Trade markup and Tailwind CSS, with deterministic provider data. No live venue needed.
for (const width of [320, 390, 1440]) {
  for (const text of [100, 200]) {
    test(`24-hour absence fits at ${width}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/e2e/layout/index.html?text=${text}`);
      const sentence = page.getByText(DAY_FIGURES.notYet, { exact: true });
      await expect(sentence).toBeVisible();
      // Positive checks: an empty or crashed fixture cannot pass the width assertion.
      await expect(page.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("native-local:7");
      await expect(page.getByRole("button", { name: TERMS.simple, exact: true })).toBeVisible();
      for (const control of [sentence, page.getByRole("button", { name: TERMS.advanced, exact: true })]) {
        const rect = await control.boundingBox();
        expect(rect).not.toBeNull();
        expect(rect!.x).toBeGreaterThanOrEqual(0);
        expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
      }
      if (width === 390 && text === 200) {
        // Exercise default metrics and wider glyphs without changing the viewport.
        for (const spacing of ["normal", "0.12em"]) {
          await page.getByRole("button", { name: TERMS.advanced, exact: true }).evaluate((el, value) => {
            el.style.letterSpacing = value;
          }, spacing);
          const sharesRow = await sentence.evaluate(el => {
            const box = el.getBoundingClientRect();
            return Array.from(el.parentElement!.children).some(other => {
              const neighbor = other.getBoundingClientRect();
              return other !== el && neighbor.top < box.bottom && neighbor.bottom > box.top;
            });
          });
          expect.soft(sharesRow, `day summary shares a row with letter spacing ${spacing}`).toBe(true);
        }
      }
      const dimensions = await sentence.evaluate((el) => ({
        content: el.scrollWidth, box: el.clientWidth,
        page: document.documentElement.scrollWidth, viewport: innerWidth,
      }));
      expect(dimensions.content).toBeLessThanOrEqual(dimensions.box + 1);
      expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
    });
  }
}

test("a phone user can search the only listed market and dismiss the finder by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/e2e/layout/index.html?text=200");
  const opener = page.getByRole("button", { name: "Find a market" });
  await opener.click();
  const search = page.getByRole("searchbox");
  await expect(search).toBeFocused();
  await search.fill("absent");
  await expect(page.getByText("No markets match.")).toBeVisible();
  expect(await search.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  await search.press("Escape");
  await expect(search).toBeHidden();
  await expect(opener).toBeFocused();
});

test("the market loading indicator respects motion changes without losing its status", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/e2e/layout/index.html?loadingMarkets");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const loading = page.getByRole("status", { name: "Loading", exact: true });
  await expect(loading).toBeVisible();
  await expect(loading).toHaveCSS("animation-name", "spin");
  await expect(loading).toHaveCSS("animation-iteration-count", "infinite");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.soft(loading).toHaveCSS("animation-name", "opacity-only");
  await expect.soft(loading).toHaveCSS("animation-iteration-count", "1");
  await expect(loading).toHaveCSS("opacity", "1");
  await expect(loading).toHaveCSS("transform", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(loading).toHaveCSS("animation-name", "spin");
  await page.getByRole("button", { name: TERMS.simple, exact: true }).click();
  await expect(loading).toBeHidden();
});

test("the market loading indicator fades once when reduced motion is already on", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/e2e/layout/index.html?loadingMarkets");
  await page.addStyleTag({ content: '[role="status"] { animation-play-state: paused !important; }' });
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const loading = page.getByRole("status", { name: "Loading", exact: true });
  await expect(loading).toBeVisible();
  const frames = await loading.evaluate(el => el.getAnimations().flatMap(animation =>
    animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : []));
  expect(frames.map(frame => frame.opacity)).toEqual(["0", "1"]);
  expect(frames.some(frame => frame.transform && frame.transform !== "none")).toBe(false);
  await loading.evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
  await expect(loading).toHaveCSS("opacity", "1");
  await expect(loading).toBeVisible();
});

test("a precise last price fits beside the daily figures notice and in Advanced", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?preciseLast&text=200");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const prices = main.getByText("9,007,199,254,740,993.000001", { exact: true });
  await expect(prices).toHaveCount(2, { timeout: 1500 });
  for (const item of [...await prices.all(), main.getByText(DAY_FIGURES.notYet)]) {
    await item.scrollIntoViewIfNeeded();
    await expect(item).toBeInViewport({ ratio: 0.99 });
    expect(await item.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

for (const [width, text] of [[320, 100], [320, 200], [768, 100], [1280, 100]]) {
  test(`market bar targets and keyboard exit at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/e2e/layout/index.html?text=${text}`);
    const main = page.getByRole("main");
    const selector = main.getByRole("combobox", { name: MARKET_SWITCH.label });
    const finder = main.getByRole("button", { name: MARKET_SWITCH.find, exact: true });
    const simple = main.getByRole("button", { name: TERMS.simple, exact: true });
    const advanced = main.getByRole("button", { name: TERMS.advanced, exact: true });
    const note = main.getByText(MARKET_SWITCH.none, { exact: true });
    for (const info of [note, main.getByText(DAY_FIGURES.notYet), main.getByText(DAY_FIGURES.last, { exact: true })]) {
      expect.soft(await info.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12 * text / 100);
    }
    await selector.focus();
    await page.keyboard.press("Tab");
    await expect(finder).toBeFocused();
    await page.keyboard.press("Enter");
    const results = main.getByRole("group", { name: MARKET_SWITCH.find });
    const search = results.getByRole("searchbox");
    await expect(search).toBeFocused();
    const buttons = results.getByRole("button");
    await expect(buttons).toHaveCount(2);
    for (const target of [selector, finder, search, ...await buttons.all()]) {
      const box = (await target.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await page.keyboard.press("Tab");
    await expect(results.getByRole("checkbox")).toBeFocused();
    for (const target of [...await buttons.all(), simple, advanced]) {
      await page.keyboard.press("Tab");
      await expect(target).toBeFocused();
      await expect.soft(target).toBeInViewport({ ratio: 0.99, timeout: 500 });
    }
    await expect.soft(finder).toHaveAttribute("aria-expanded", "false", { timeout: 500 });
    for (const target of [simple, advanced]) expect.soft((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
}

for (const theme of ["dark", "light"]) {
  test(`market loading uses the waiting colour with a visible track in ${theme}`, async ({ page }) => {
    await page.goto("/e2e/layout/index.html?loadingMarkets");
    await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    const loading = page.getByRole("status", { name: "Loading", exact: true });
    await expect(loading).toBeVisible();
    await expect.soft(loading).toHaveCSS("border-top-color", "rgb(255, 165, 0)", { timeout: 500 });
    await expect(loading).toHaveCSS("border-left-color", theme === "light" ? "rgb(13, 13, 16)" : "rgb(31, 34, 41)", { timeout: 500 });
  });
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`Trade summary keeps the short last price and caption whole in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto("/e2e/layout/index.html?connected");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      const caption = main.getByText(DAY_FIGURES.last, { exact: true });
      const price = caption.locator("..").getByText("0.5", { exact: true });
      const notice = main.getByText(DAY_FIGURES.notYet, { exact: true });
      for (const size of [100, 200, 400]) {
        await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
        for (const mode of [TERMS.simple, TERMS.advanced]) {
          await main.getByRole("button", { name: mode, exact: true }).click();
          await expect(notice).toBeVisible();
          await expect(price).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await price.scrollIntoViewIfNeeded();
          for (const [target, min] of [[caption, 12], [price, 14]] as const) {
            const view = await target.evaluate(el => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const box = el.getBoundingClientRect();
              return {
                lines: new Set(Array.from(range.getClientRects(), r => Math.round(r.top))).size,
                fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1,
                font: parseFloat(getComputedStyle(el).fontSize),
              };
            });
            expect.soft(view.lines, mode + " " + size + "% " + await target.innerText()).toBe(1);
            expect.soft(view.fits).toBe(true);
            expect.soft(view.font).toBeGreaterThanOrEqual(min * size / 100);
          }
          expect.soft(await notice.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
            document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    for (const state of ["preciseLast", "preciseLast&tradeDaily", "tradeDaily", "noLast", "loadingMarkets"]) {
      test(`Trade summary preserves last price for ${state} in ${theme} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(`/e2e/layout/index.html?connected&${state}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        const caption = main.getByText(DAY_FIGURES.last, { exact: true });
        const price = caption.locator("..").locator("span").last();
        const daily = state.includes("tradeDaily");
        const groups = state.includes("preciseLast") ? ["9,", "007,", "199,", "254,", "740,", "993.", "000", "001"]
          : [daily ? "0.5" : UNKNOWN_FIGURE];
        const expected = groups.join("");
        const boundaries = groups.map((_, index) => groups.slice(0, index + 1).join("").length);
        for (const size of [100, 200, 400]) {
          await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
          for (const mode of [TERMS.simple, TERMS.advanced]) {
            await main.getByRole("button", { name: mode, exact: true }).click();
            await expect(caption).toBeVisible();
            await expect(price).toHaveText(expected, { timeout: 1000 });
            await expect(main.getByText(DAY_FIGURES.notYet)).toHaveCount(daily || state === "loadingMarkets" ? 0 : 1);
            const volume = main.getByText(DAY_FIGURES.volume24h, { exact: true });
            await expect(volume).toHaveCount(daily ? 1 : 0, { timeout: 1000 });
            if (daily) {
              await expect(volume.locator("..")).toContainText("1,234,567");
              await expect(main.getByText(DAY_FIGURES.change, { exact: true }).locator("..")).toContainText("+2.50%");
            }
            await page.evaluate(() => document.fonts.ready);
            await price.scrollIntoViewIfNeeded();
            expect.soft(await price.ariaSnapshot()).toContain(expected);
            const view = await price.evaluate(el => {
              const rows = new Map<number, string>();
              const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              const range = document.createRange();
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                const text = node.textContent!;
                for (let i = 0; i < text.length; i++) {
                  range.setStart(node, i);
                  range.setEnd(node, i + 1);
                  const y = Math.round(range.getBoundingClientRect().top);
                  rows.set(y, (rows.get(y) ?? "") + text[i]);
                }
              }
              range.selectNodeContents(el);
              const selection = window.getSelection()!;
              selection.removeAllRanges();
              selection.addRange(range);
              const copied = selection.toString();
              selection.removeAllRanges();
              const box = el.getBoundingClientRect();
              return { copied, lines: [...rows.values()], font: parseFloat(getComputedStyle(el).fontSize),
                fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                  document.documentElement.scrollWidth <= innerWidth };
            });
            expect.soft(view.copied).toBe(expected);
            expect.soft(view.font).toBeGreaterThanOrEqual(14 * size / 100);
            expect.soft(view.fits).toBe(true);
            expect.soft(view.lines.join("")).toBe(expected);
            let end = 0;
            for (const line of view.lines) {
              end += line.length;
              expect.soft(boundaries, mode + " " + size + "% " + view.lines.join(" | ")).toContain(end);
            }
          }
        }
      });
    }
  }
}
