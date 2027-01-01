import { expect, test, type Locator } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";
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

async function checkAction(button: Locator, text: number, shortPair: boolean) {
  const view = await button.evaluate(el => {
    const box = el.getBoundingClientRect();
    const range = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const lines: number[] = [];
    let contained = true;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.textContent!.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const glyph = range.getBoundingClientRect();
        if (node.textContent![i].trim()) {
          contained &&= glyph.width > 0 && glyph.left >= box.left - 1 && glyph.right <= box.right + 1 &&
            glyph.top >= box.top - 1 && glyph.bottom <= box.bottom + 1;
        }
        lines.push(Math.round(glyph.top));
      }
    }
    return {
      contained, size: Math.min(box.width, box.height), font: parseFloat(getComputedStyle(el).fontSize),
      fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth &&
        document.documentElement.scrollWidth <= innerWidth,
      broken: Array.from(el.textContent!.matchAll(/\S+/g)).filter(word =>
        new Set(lines.slice(word.index, word.index + word[0].length)).size > 1).map(word => word[0]),
    };
  });
  const name = await button.innerText();
  expect.soft(view.contained && view.fits, name).toBe(true);
  expect.soft(view.size, name).toBeGreaterThanOrEqual(44);
  expect.soft(view.font, name).toBeGreaterThanOrEqual(14 * text / 100);
  expect.soft(view.broken.filter(word => shortPair || !word.includes("/")), name).toEqual([]);
}

test.describe("Market cancellation review", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    for (const warning of [false, true]) {
      test(`keeps the scope and returns focus in ${theme} with warning ${warning}`, async ({ page }) => {
        for (const pair of ["Unit/VQ", "LONGASSETNAME/LONGQUOTENAME"]) {
          const short = pair === "Unit/VQ";
          await page.goto(`/e2e/layout/index.html?marketCancel&connected${short ? "" : "&longMarket"}${warning ? "&blockedCancel" : ""}`);
          await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
          const action = { name: TERMINAL.marketCancel(pair), exact: true };
          const trigger = page.getByRole("button", action);
          await page.evaluate(() => document.fonts.ready);
          for (const width of [320, 1280]) {
            await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
            for (const text of [100, 200, 400]) {
              await page.evaluate(size => document.documentElement.style.fontSize = size + "%", text);
              await trigger.focus();
              await expect(trigger).toHaveText(action.name);
              await checkAction(trigger, text, short);
              if (warning) await expect(trigger).toHaveAccessibleDescription(await page.getByRole("alert").innerText());
              else await expect(trigger).not.toHaveAttribute("aria-describedby", /.+/);
              await expect(page.getByRole("dialog")).toHaveCount(0);
              if (width === 320) await trigger.tap();
              else await page.keyboard.press("Enter");
              const review = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
              await expect(review).toBeFocused();
              if (width === 320 && text === 400) {
                await checkAction(review.getByText(TRADE_VIEW.cancelWaiting, { exact: true }), text, true);
              }
              const confirm = review.getByRole("button", action);
              await expect(confirm).toHaveAccessibleDescription(
                [TERMINAL.marketCount(1, pair), TERMINAL.marketScope, TRADE_VIEW.losePlace].join(" "),
              );
              await checkAction(confirm, text, short);
              const keep = review.getByRole("button", { name: TERMINAL.keep });
              await checkAction(keep, text, true);
              expect.soft(await review.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
              if (width === 320) await keep.tap();
              else await page.keyboard.press("Escape");
              await expect(review).toHaveCount(0);
              await expect(trigger).toBeFocused();
            }
          }
        }
      });
    }

    test(`distinguishes the market from all markets in Advanced in ${theme}`, async ({ page }) => {
      await page.goto("/e2e/layout/index.html?connected&advancedWaiting&text=400");
      await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const trigger = main.getByRole("button", { name: TERMINAL.marketCancel("Unit/VQ"), exact: true });
      const all = main.getByRole("button", { name: TERMINAL.bulk(1), exact: true });
      await page.evaluate(() => document.fonts.ready);
      // Match the maximum sticky phone navigation height missing from this fixture.
      await main.evaluate(el => {
        const bar = document.createElement("nav");
        bar.className = "md:hidden";
        bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
        el.after(bar);
      });
      for (const [width, height] of [[320, 720], [320, 568], [1024, 720], [1024, 600], [1280, 720], [1280, 400]]) {
        await page.setViewportSize({ width, height });
        await all.focus();
        await page.keyboard.press("Shift+Tab");
        await expect(trigger).toBeFocused();
        await checkAction(trigger, 400, true);
        const focus = await trigger.evaluate(el => {
          const css = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return css.outlineStyle === "solid" && parseFloat(css.outlineWidth) >= 2 &&
            css.outlineColor === getComputedStyle(document.body).color && parseFloat(css.outlineOffset) >= 2 &&
            [r.top + 2, r.bottom - 2].every(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
        });
        expect.soft(focus, `${width}x${height}`).toBe(true);
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
        await expect(dialog.getByText(TERMINAL.marketCount(1, "Unit/VQ"), { exact: true })).toBeVisible();
        await expect(dialog.getByRole("button", { name: TERMINAL.bulk(1) })).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
      }
    });
  }
});

async function checkScopeFocus(button: Locator) {
  await expect(button).toBeFocused();
  const visible = await button.evaluate(el => {
    const box = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    const margin = parseFloat(css.outlineWidth) + parseFloat(css.outlineOffset);
    const panel = el.closest('[role="dialog"]')?.getBoundingClientRect();
    return css.outlineStyle === "solid" && parseFloat(css.outlineWidth) >= 2 &&
      css.outlineColor === getComputedStyle(document.body).color &&
      box.top - margin >= (panel?.top ?? 0) && box.bottom + margin <= (panel?.bottom ?? innerHeight) &&
      [box.top + 2, box.bottom - 2].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
  });
  const viewport = button.page().viewportSize()!;
  expect.soft(visible, `${await button.innerText()} at ${viewport.width}x${viewport.height}`).toBe(true);
}

test.describe("Account cancellation scope", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    for (const warning of [false, true]) {
      for (const count of [1, 3]) {
        test(`stays readable for ${count} in ${theme} with warning ${warning}`, async ({ page }) => {
          const errors: string[] = [];
          page.on("pageerror", error => errors.push(error.message));
          const advanced = count === 1;
          const route = advanced ? "advancedWaiting" : "allMarketsCancel";
          await page.goto(`/e2e/layout/index.html?connected&${route}${warning ? "&blockedCancel" : ""}`);
          await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
          const main = page.getByRole("main");
          const pair = { name: TERMINAL.marketCancel("Unit/VQ"), exact: true };
          const market = main.getByRole("button", pair);
          const action = { name: TERMINAL.bulk(count), exact: true };
          const trigger = page.getByRole("button", action);
          if (advanced) {
            await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
            await expect(market).toBeVisible();
            // Reserve the sticky navigation missing from the phone fixture.
            await main.evaluate(el => {
              const bar = document.createElement("nav");
              bar.className = "md:hidden";
              bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
              el.after(bar);
            });
          }
          await expect(trigger).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          const dialog = page.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
          const screens = advanced
            ? [[320, 568], [375, 720], [768, 720], [1024, 720], [1280, 720], [1024, 600], [1280, 400]]
            : [[320, 568], [1280, 720]];
          for (const [width, height] of screens) {
            await page.setViewportSize({ width, height });
            for (const size of height === 400 || height === 600 ? [400] : [100, 200, 400]) {
              await page.evaluate(value => document.documentElement.style.fontSize = value + "%", size);
              if (advanced) {
                await market.focus();
                await page.keyboard.press("Tab");
                await checkScopeFocus(trigger);
              } else {
                await trigger.focus();
              }
              await expect(trigger).toBeFocused();
              await expect(page.getByRole("dialog")).toHaveCount(0);
              await expect(trigger).toHaveText(action.name);
              await checkAction(trigger, size, true);
              if (warning) {
                const warningId = await trigger.getAttribute("aria-describedby");
                const message = page.getByRole("alert").and(page.locator(`[id="${warningId}"]`));
                await expect(message).toBeVisible();
                await expect(trigger).toHaveAccessibleDescription(await message.innerText());
                expect.soft(await message.evaluate(el => el.scrollWidth <= el.clientWidth &&
                  el.getBoundingClientRect().right <= innerWidth), "device warning fits").toBe(true);
              } else await expect(trigger).not.toHaveAttribute("aria-describedby", /.+/);
              if (width === 320) await trigger.tap();
              else await page.keyboard.press("Enter");
              await expect(dialog).toBeFocused();
              for (const line of [TRADE_VIEW.cancelWaiting, TERMINAL.waiting(count), TERMINAL.scope, TRADE_VIEW.losePlace]) {
                const copy = dialog.getByText(line, { exact: true });
                await expect(copy).toBeVisible();
                const broken = await copy.evaluate(el => {
                  const range = document.createRange();
                  const words = Array.from(el.textContent!.matchAll(/\S+/g));
                  return words.filter(word => {
                    range.setStart(el.firstChild!, word.index);
                    range.setEnd(el.firstChild!, word.index + word[0].length);
                    return new Set(Array.from(range.getClientRects(), rect => Math.round(rect.top))).size > 1;
                  }).map(word => word[0]);
                });
                expect.soft(broken, line).toEqual([]);
              }
              await expect(dialog.getByRole("button", pair)).toHaveCount(0);
              const confirm = dialog.getByRole("button", action);
              await expect(confirm).toHaveAccessibleDescription(
                [TERMINAL.waiting(count), TERMINAL.scope, TRADE_VIEW.losePlace].join(" "),
              );
              const keep = dialog.getByRole("button", { name: TERMINAL.keep });
              for (const choice of [keep, confirm]) {
                await page.keyboard.press("Tab");
                await checkScopeFocus(choice);
                await checkAction(choice, size, true);
              }
              expect.soft(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
              if (width === 320) await keep.tap();
              else await page.keyboard.press("Escape");
              await expect(page.getByRole("dialog")).toHaveCount(0);
              await expect(trigger).toBeFocused();
            }
          }
          expect(errors).toEqual([]);
        });
      }
    }
  }
});
