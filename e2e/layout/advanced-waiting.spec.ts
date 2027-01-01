import { expect, test, type Locator, type Route } from "@playwright/test";
import { SHELL } from "../../src/copy/shell";
import { LIST_STATE } from "../../src/copy/listState";
import { HISTORY } from "../../src/copy/history";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";
import { UNLOCK } from "../../src/copy/unlock";
import { WAITING_TRADES } from "../../src/copy/waitingTrades";

test.use({ reducedMotion: "reduce" });
for (const [width, height, text] of [[320, 568, 100], [320, 568, 200], [640, 360, 100], [900, 720, 100], [1024, 720, 100], [1280, 720, 100]]) {
  test(`Advanced waiting rows at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/e2e/layout/index.html?advancedWaiting&connected&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const waiting = main.getByRole("button", { name: TERMINAL.waitingTrades, exact: true });
    await expect(waiting).toBeVisible({ timeout: 2500 });
    await waiting.focus();
    for (const name of [TERMINAL.waitingTrades, TERMINAL.orderHistory, TERMINAL.tradeHistory, TERMS.funds]) {
      if (name !== TERMINAL.waitingTrades) await page.keyboard.press("Tab");
      const button = main.getByRole("button", { name, exact: true });
      await expect(button).toBeFocused();
      await expect.soft(button).toBeInViewport({ ratio: 0.99, timeout: 500 });
      if (text === 200) expect.soft(await button.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(26);
      expect.soft((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect.soft(await button.evaluate(el => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
    }
    const cancel = main.getByRole("button", { name: TERMINAL.cancel, exact: true });
    await cancel.focus();
    await expect(cancel).toBeInViewport({ ratio: 0.99 });
    const row = cancel.locator("xpath=ancestor::div[contains(@class, 'grid')][1]");
    await expect(row).toContainText("9,007,199,254,740,993.000001");
    await expect(row).toContainText("0.000000000001");
    const geometry = await row.evaluate(el => {
      const cells = Array.from(el.children);
      const boxes = cells.map(cell => cell.getBoundingClientRect());
      return {
        stacked: boxes.every((box, i) => !i || box.top >= boxes[i - 1].bottom),
        across: boxes.every((box, i) => !i || box.left >= boxes[i - 1].right),
        fits: el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().left >= 0,
      };
    });
    if (width === 320 || width === 1024) {
      expect.soft(geometry.stacked).toBe(true);
      const headings = await main.getByRole("columnheader").allTextContents();
      expect(headings).toHaveLength(6);
      const labels = await row.getByRole("cell").evaluateAll(cells =>
        cells.map(cell => getComputedStyle(cell, "::before").content));
      expect(labels).toEqual(headings.map(label => JSON.stringify(label)));
    }
    if (width === 900) expect.soft(geometry.across).toBe(true);
    expect.soft(geometry.fits).toBe(true);
    expect.soft(await row.evaluate(el => Array.from(el.children).every(cell =>
      cell.scrollWidth <= cell.clientWidth && cell.getBoundingClientRect().right <= innerWidth))).toBe(true);
  });
}

test("the single cancellation warning uses the full width beneath the action", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?advancedWaiting&connected&blockedCancel&text=200");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const alert = main.getByRole("table", { name: TERMINAL.waitingTrades }).getByRole("alert");
  await expect(alert).toBeVisible();
  expect(await alert.evaluate(el => el.clientWidth >= el.parentElement!.clientWidth - 1)).toBe(true);
});

for (const theme of ["light", "dark"]) {
  test(`Advanced history tabs keep each word together at 1280px and 400% text in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/e2e/layout/index.html?connected&advancedWaiting&text=400");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    const waiting = main.getByRole("button", { name: TERMINAL.waitingTrades, exact: true });
    await waiting.focus();
    for (const name of [TERMINAL.waitingTrades, TERMINAL.orderHistory, TERMINAL.tradeHistory, TERMS.funds]) {
      if (name !== TERMINAL.waitingTrades) await page.keyboard.press("Tab");
      const tab = main.getByRole("button", { name, exact: true });
      await expect(tab).toBeFocused();
      const split = await tab.evaluate(el => {
        const range = document.createRange();
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const broken: string[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const word of node.textContent!.matchAll(/\S+/g)) {
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            const lines = Array.from(range.getClientRects(), rect => Math.round(rect.top));
            if (new Set(lines).size > 1) broken.push(word[0]);
          }
        }
        return broken;
      });
      expect.soft(split, name).toEqual([]);
      await expect(waiting).toHaveAttribute("aria-pressed", "true");
    }
    await expect(main.getByRole("table", { name: TERMINAL.waitingTrades })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test.describe("Advanced history tabs on touch screens", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    test(`preserve the active list and draft during reflow in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto("/e2e/layout/index.html?connected&advancedWaiting");
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
      await page.evaluate(() => document.fonts.ready);
      // The fixture has a real header but no AppShell. Reserve the maximum
      // sticky navigation height on phones, as in advanced-sizing.spec.ts.
      await main.evaluate(el => {
        const bar = document.createElement("nav");
        bar.className = "md:hidden";
        bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
        el.after(bar);
      });
      const buy = main.getByRole("group", { name: TERMINAL.buyForm });
      const price = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
      const amount = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
      await price.fill("2.50");
      await amount.fill("3.10");
      const names = [TERMINAL.waitingTrades, TERMINAL.orderHistory, TERMINAL.tradeHistory, TERMS.funds];
      const tab = (name: string) => main.getByRole("button", { name, exact: true });
      const waiting = main.getByRole("table", { name: TERMINAL.waitingTrades });
      let active: string = TERMINAL.waitingTrades;
      for (const width of [320, 1024, 1280]) {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
        for (const text of [100, 200, 400]) {
          await page.evaluate(size => document.documentElement.style.fontSize = size + "%", text);
          await expect(tab(active)).toHaveAttribute("aria-pressed", "true");
          await tab(names[1]).focus();
          // Return to the first choice when the second is just below the header.
          if (width >= 768) await tab(names[1]).evaluate(el => {
            const edge = document.querySelector("header")!.getBoundingClientRect().bottom;
            window.scrollBy(0, el.getBoundingClientRect().top - edge - 4);
          });
          await page.keyboard.press("Shift+Tab");
          for (const name of names) {
            if (name !== names[0]) await page.keyboard.press("Tab");
            const button = tab(name);
            await expect(button).toBeFocused();
            await expect(tab(active)).toHaveAttribute("aria-pressed", "true");
            const view = await button.evaluate(async el => {
              await new Promise(requestAnimationFrame);
              const style = getComputedStyle(el);
              const box = el.getBoundingClientRect();
              const range = document.createRange();
              const node = el.firstChild!;
              const whole = Array.from(node.textContent!.matchAll(/\S+/g)).every(word => {
                range.setStart(node, word.index);
                range.setEnd(node, word.index + word[0].length);
                return range.getClientRects().length === 1;
              });
              return {
                whole,
                target: Math.min(box.width, box.height) >= 44,
                visible: [box.top + 2, box.bottom - 2].every(y =>
                  el.contains(document.elementFromPoint(box.left + box.width / 2, y))),
                fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth &&
                  document.documentElement.scrollWidth <= innerWidth,
                focus: style.outlineStyle === "solid" && parseFloat(style.outlineWidth) >= 2 &&
                  style.outlineColor !== "rgba(0, 0, 0, 0)" && style.outlineColor !== style.backgroundColor,
                selected: (style.textDecorationLine === "underline") === (el.getAttribute("aria-pressed") === "true"),
              };
            });
            expect.soft(view, `${name} at ${width}px ${text}%`).toEqual({
              whole: true, target: true, visible: true, fits: true, focus: true, selected: true,
            });
          }
          await page.keyboard.press("Enter");
          await expect(tab(TERMS.funds)).toHaveAttribute("aria-pressed", "true");
          for (const name of [TERMINAL.tradeHistory, TERMINAL.orderHistory, TERMINAL.waitingTrades]) {
            await tab(name).tap();
            await expect(tab(name)).toHaveAttribute("aria-pressed", "true");
            if (name === TERMINAL.waitingTrades) {
              await expect(waiting.getByRole("button", { name: TERMINAL.cancel, exact: true })).toBeEnabled();
            } else {
              await expect(waiting).toHaveCount(0);
              await expect(main.getByText(TERMINAL.coverage, { exact: true })).toBeVisible();
            }
          }
          await expect(price).toHaveValue("2.50");
          await expect(amount).toHaveValue("3.10");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          active = TERMINAL.orderHistory;
          await tab(active).tap();
        }
      }
    });
  }
});

test.describe("Waiting trade captions", () => {
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`keep words whole beside exact values at ${width}px in ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto("/e2e/layout/index.html?connected&advancedWaiting");
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
        const table = main.getByRole("table", { name: TERMINAL.waitingTrades });
        const headings = table.getByRole("columnheader");
        const captions = [TERMINAL.pair, HISTORY.side, HISTORY.tradePrice, WAITING_TRADES.remaining,
          HISTORY.orderStatus, TERMINAL.action];
        await expect(headings).toHaveText(captions);
        await expect(table.getByRole("row")).toHaveCount(2);
        const row = table.getByRole("row").last();
        const cells = row.getByRole("cell");
        await expect(cells).toHaveText(["LONGASSETNAME/LONGQUOTENAME", HISTORY.buy,
          "9,007,199,254,740,993.000001", "0.000000000001", "OPEN", TERMINAL.cancel + TERMINAL.orderNumber("61")]);
        await expect(row.getByRole("button", { name: TERMINAL.cancel, exact: true }))
          .toHaveAccessibleDescription(TERMINAL.orderNumber("61"));
        await page.evaluate(() => document.fonts.ready);
        for (const size of [100, 200, 400]) {
          await page.evaluate(n => document.documentElement.style.fontSize = n + "%", size);
          for (const [i, parts] of [
            ["9,", "007,", "199,", "254,", "740,", "993.", "000", "001"],
            ["0.", "000", "000", "000", "001"],
          ].entries()) {
            const figure = await cells.nth(i + 2).evaluate(el => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const selection = window.getSelection()!;
              selection.removeAllRanges();
              selection.addRange(range);
              const selected = selection.toString();
              selection.removeAllRanges();
              const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              const lines = new Map<number, string>();
              while (nodes.nextNode()) {
                const node = nodes.currentNode;
                const digits = node.textContent!;
                for (let n = 0; n < digits.length; n++) {
                  range.setStart(node, n);
                  range.setEnd(node, n + 1);
                  const top = range.getBoundingClientRect().top;
                  lines.set(top, (lines.get(top) || "") + digits[n]);
                }
              }
              return { selected, lines: [...lines.values()] };
            });
            expect.soft(figure.selected).toBe(parts.join(""));
            expect.soft(figure.lines.join("")).toBe(parts.join(""));
            const boundaries = parts.map((_, n) => parts.slice(0, n + 1).join("").length);
            let offset = 0;
            for (const line of figure.lines) {
              offset += line.length;
              expect.soft(boundaries, "split at " + size + "%: " + figure.lines.join(" / ")).toContain(offset);
            }
          }
          const layout = await cells.evaluateAll(elements => {
            const measure = document.createElement("canvas").getContext("2d")!;
            const split: string[] = [];
            const clipped: string[] = [];
            const stacked = elements[1].getBoundingClientRect().top >= elements[0].getBoundingClientRect().bottom;
            const labels = elements.map(cell => {
              const label = cell.getAttribute("data-label")!;
              const box = cell.getBoundingClientRect();
              if (box.left < 0 || box.right > innerWidth || cell.scrollWidth > cell.clientWidth + 1 ||
                  cell.scrollHeight > cell.clientHeight + 1) clipped.push(label);
              if (!stacked) return null;
              // The captions are generated content. Compare each word in its actual
              // typeface with the space the grid gave the caption, not the full cell.
              const style = getComputedStyle(cell, "::before");
              measure.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
              const available = parseFloat(style.width);
              for (const word of label.split(/\s+/)) {
                if (!(measure.measureText(word).width <= available + 1)) split.push(word);
              }
              return style.content;
            });
            return { stacked, labels, split, clipped, fits: document.documentElement.scrollWidth <= innerWidth };
          });
          if (layout.stacked) expect.soft(layout.labels).toEqual(captions.map(label => JSON.stringify(label)));
          expect.soft(layout.split, "broken captions at " + size + "%").toEqual([]);
          expect.soft(layout.clipped, "clipped values at " + size + "%").toEqual([]);
          expect.soft(layout.fits).toBe(true);
          await expect(row.getByRole("button", { name: TERMINAL.cancel, exact: true })).toBeEnabled();
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }
      });
    }
  }
});

test.describe("Waiting sell actions", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`keep the draft and the single order at ${width}px in ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto("/e2e/layout/index.html?connected&advancedWaiting=ask&lockedCancel");
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
        const buy = main.getByRole("group", { name: TERMINAL.buyForm });
        const price = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
        const amount = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        await price.fill("2.50");
        await amount.fill("3.10");
        const table = main.getByRole("table", { name: TERMINAL.waitingTrades });
        const row = table.getByRole("row").last();
        const cells = row.getByRole("cell");
        await expect(cells).toHaveCount(6);
        expect.soft(await cells.nth(1).textContent()).toBe(HISTORY.sell);
        const cancel = row.getByRole("button", { name: TERMINAL.cancel, exact: true });
        const all = main.getByRole("button", { name: TERMINAL.bulk(1), exact: true });
        const dialog = page.getByRole("dialog", { name: UNLOCK.title });
        const field = dialog.getByLabel(UNLOCK.password, { exact: true });
        await page.evaluate(() => document.fonts.ready);
        // Reserve the sticky phone navigation missing from the layout fixture.
        await main.evaluate(el => {
          const bar = document.createElement("nav");
          bar.className = "md:hidden";
          bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
          el.after(bar);
        });
        for (const size of [100, 200, 400]) {
          await page.evaluate(n => document.documentElement.style.fontSize = n + "%", size);
          await expect(table.getByRole("columnheader")).toHaveCount(6);
          await expect(cells.nth(1)).toHaveAttribute("data-label", HISTORY.side);
          await expect(cells.nth(2)).toHaveText("9,007,199,254,740,993.000001");
          await expect(cells.nth(3)).toHaveText("0.000000000001");
          await all.focus();
          await page.keyboard.press("Tab");
          await expect(cancel).toBeFocused();
          await expect(cancel).toHaveAccessibleDescription(TERMINAL.orderNumber("61"));
          await expect(page.getByRole("dialog")).toHaveCount(0);
          const view = await cancel.evaluate(el => {
            const style = getComputedStyle(el);
            const box = el.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(el);
            const side = el.closest('[role="row"]')!.querySelectorAll('[role="cell"]')[1];
            const sideRange = document.createRange();
            sideRange.selectNodeContents(side);
            return {
              whole: range.getClientRects().length === 1 && sideRange.getClientRects().length === 1,
              target: Math.min(box.width, box.height) >= 44,
              ring: el.matches(":focus-visible") && parseFloat(style.outlineWidth) >= 2,
              clear: [box.top + 1, box.bottom - 1].every(y =>
                el.contains(document.elementFromPoint(box.left + box.width / 2, y))),
            };
          });
          expect.soft(view, "single cancellation at " + size + "%").toEqual({
            whole: true, target: true, ring: true, clear: true,
          });
          await page.keyboard.press("Enter");
          await expect(field).toHaveAccessibleDescription(UNLOCK.prompt(TERMINAL.cancelOnePurpose));
          await page.keyboard.press("Escape");
          await expect(cancel).toBeFocused();
          await cancel.tap();
          await expect(field).toBeFocused();
          await dialog.getByRole("button", { name: UNLOCK.notNow }).tap();
          await expect(cancel).toBeFocused();
          await expect(page.getByRole("dialog")).toHaveCount(0);
          await expect(price).toHaveValue("2.50");
          await expect(amount).toHaveValue("3.10");
        }
      });
    }
  }
});

for (const theme of ["light", "dark"]) {
  test(`Waiting row warning stays below its action in ${theme}`, async ({ page }) => {
    await page.goto("/e2e/layout/index.html?advancedWaiting&connected&blockedCancel&text=400");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const table = main.getByRole("table", { name: TERMINAL.waitingTrades });
    const cancel = table.getByRole("button", { name: TERMINAL.cancel, exact: true });
    const alert = table.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(cancel).toHaveAccessibleDescription(`${TERMINAL.orderNumber("61")} ${await alert.innerText()}`);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      const warning = await alert.evaluate(el => {
        const cell = el.parentElement!;
        const action = cell.querySelector("button")!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const range = document.createRange();
        const node = el.firstChild!;
        const broken = Array.from(node.textContent!.matchAll(/\w+/g)).filter(word => {
          range.setStart(node, word.index!);
          range.setEnd(node, word.index! + word[0].length);
          return range.getClientRects().length !== 1;
        }).map(word => word[0]);
        return { broken, below: box.top >= action.bottom, full: box.width >= cell.clientWidth - 1,
          fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 };
      });
      expect.soft(warning, width + "px").toEqual({ broken: [], below: true, full: true, fits: true });
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });
}

for (const theme of ["light", "dark"]) {
  test(`Waiting focus below the wrapped header in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 568 });
    await page.goto("/e2e/layout/index.html?connected&advancedWaiting=ask&lockedCancel&text=400");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const cancel = main.getByRole("table", { name: TERMINAL.waitingTrades })
      .getByRole("button", { name: TERMINAL.cancel, exact: true });
    const all = main.getByRole("button", { name: TERMINAL.bulk(1), exact: true });
    await page.evaluate(() => document.fonts.ready);
    for (const width of [768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 568 });
      await all.focus();
      await page.keyboard.press("Tab");
      for (const step of ["tab", "dismiss"]) {
        if (step === "dismiss") {
          await page.keyboard.press("Enter");
          await expect(page.getByRole("dialog", { name: UNLOCK.title })).toBeVisible();
          await page.keyboard.press("Escape");
        }
        await expect(cancel).toBeFocused();
        const clear = await cancel.evaluate(el => {
          const box = el.getBoundingClientRect();
          return box.top >= document.querySelector("header")!.getBoundingClientRect().bottom + 4 &&
            box.bottom + 4 <= innerHeight;
        });
        expect.soft(clear, step + " at " + width + "px").toBe(true);
      }
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });
}

test.describe("Waiting read retry", () => {
  test.use({ hasTouch: true });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`checks again without losing a draft at ${width}px in ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        const requests: Route[] = [];
        await page.route("**/layout-waiting", route => { requests.push(route); });
        await page.goto("/e2e/layout/index.html?connected&advancedWaiting&recoverWaiting");
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        await main.getByRole("button", { name: TERMS.advanced, exact: true }).tap();
        const buy = main.getByRole("group", { name: TERMINAL.buyForm });
        const price = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
        const amount = buy.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
        await price.fill("2.50");
        await amount.fill("3.10");
        const tab = main.getByRole("button", { name: TERMINAL.waitingTrades, exact: true });
        const table = main.getByRole("table", { name: TERMINAL.waitingTrades });
        const panel = table.locator("..");
        const retry = panel.getByRole("button", { name: SHELL.tryAgain, exact: true });
        const alert = panel.getByRole("alert");
        await expect(alert).toHaveText(LIST_STATE.failed, { timeout: 1200 });
        await page.evaluate(() => document.fonts.ready);
        // The layout fixture lacks the sticky phone navigation.
        await main.evaluate(el => {
          const bar = document.createElement("nav");
          bar.className = "md:hidden";
          bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
          el.after(bar);
        });
        const checkDraft = async () => {
          await expect(price).toHaveValue("2.50");
          await expect(amount).toHaveValue("3.10");
          await expect(tab).toHaveAttribute("aria-pressed", "true");
          await expect(page.getByRole("dialog")).toHaveCount(0);
        };
        const uncertain = async () => {
          await checkDraft();
          await expect(panel.getByText(HISTORY.noWaiting)).toHaveCount(0);
          await expect(table.getByRole("cell")).toHaveCount(0);
          await expect(main.getByRole("button", { name: TERMINAL.bulk(1) })).toHaveCount(0);
          await expect(main.getByRole("button", { name: TERMINAL.marketCancel("Unit/VQ") })).toHaveCount(0);
        };
        const checkFeedback = async (locator: Locator) => {
          const layout = await locator.evaluate(el => {
            const range = document.createRange();
            const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            const split: string[] = [];
            while (nodes.nextNode()) {
              const node = nodes.currentNode;
              for (const word of node.textContent!.matchAll(/\S+/g)) {
                range.setStart(node, word.index!);
                range.setEnd(node, word.index! + word[0].length);
                if (range.getClientRects().length !== 1) split.push(word[0]);
              }
            }
            const last = Array.from(range.getClientRects()).at(-1)!;
            const hit = document.elementFromPoint(last.x + last.width / 2, last.y + last.height / 2);
            return { split, lastVisible: el.contains(hit), font: parseFloat(getComputedStyle(el).fontSize) };
          });
          expect.soft(layout.split).toEqual([]);
          expect.soft(layout.lastVisible, "last line of " + await locator.textContent()).toBe(true);
          return layout.font;
        };
        const checkFocus = async (target: Locator, keyboard: boolean) => {
          await expect(target).toBeFocused();
          const view = await target.evaluate(el => {
            const box = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return {
              visible: [box.top + 1, box.bottom - 1].every(y =>
                el.contains(document.elementFromPoint(box.left + box.width / 2, y))),
              target: Math.min(box.width, box.height) >= 44,
              fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth &&
                document.documentElement.scrollWidth <= innerWidth,
              ring: el.matches(":focus-visible") && parseFloat(style.outlineWidth) >= 2,
              font: parseFloat(style.fontSize),
            };
          });
          expect.soft(view.visible, "visible " + await target.textContent()).toBe(true);
          expect.soft(view.fits).toBe(true);
          expect.soft(view.target).toBe(true);
          if (keyboard) expect.soft(view.ring).toBe(true);
          return view.font;
        };
        for (const [i, size] of [100, 200, 400].entries()) {
          await page.evaluate(n => document.documentElement.style.fontSize = n + "%", size);
          await uncertain();
          await expect(retry).toHaveAccessibleDescription(LIST_STATE.failed);
          await main.getByRole("button", { name: TERMS.funds, exact: true }).focus();
          await page.keyboard.press("Tab");
          expect.soft(await checkFocus(retry, true)).toBeGreaterThanOrEqual(12 * size / 100);
          await page.keyboard.press("Enter");
          await expect.poll(() => requests.length).toBe(i + 1);
          await expect(retry).toHaveAttribute("aria-disabled", "true");
          await expect(panel.getByRole("status", { name: SHELL.loading })).toBeVisible();
          await expect(retry).toHaveAccessibleDescription(WAITING_TRADES.checking);
          await checkFocus(retry, true);
          expect.soft(await checkFeedback(panel.getByRole("status", { name: SHELL.loading }))).toBeGreaterThanOrEqual(12 * size / 100);
          await page.keyboard.press("Enter");
          await page.keyboard.press("Space");
          await uncertain();
          expect(requests).toHaveLength(i + 1);
          await requests[i].fulfill({ status: 503, json: {} });
          await expect(alert).toHaveText(LIST_STATE.failed);
          await checkFocus(retry, true);
          expect.soft(await checkFeedback(alert)).toBeGreaterThanOrEqual(12 * size / 100);
        }
        await retry.tap();
        await expect.poll(() => requests.length).toBe(4);
        await uncertain();
        await requests[3].fulfill({ json: { empty: theme === "dark" } });
        await checkFocus(tab, false);
        await checkDraft();
        await expect(retry).toHaveCount(0);
        await expect(alert).toHaveCount(0);
        if (theme === "dark") {
          await expect(panel.getByText(HISTORY.noWaiting)).toBeVisible();
          await expect(table.getByRole("cell")).toHaveCount(0);
        } else {
          await expect(table.getByRole("button", { name: TERMINAL.cancel, exact: true })).toBeEnabled();
          await expect(table).toContainText("9,007,199,254,740,993.000001");
        }
        expect(requests).toHaveLength(4);
      });
    }
  }
});
