import { expect, test } from "@playwright/test";
import { AMOUNT_INPUT } from "../../src/copy/amountInput";
import { HISTORY } from "../../src/copy/history";
import { ORDER_OPTIONS } from "../../src/copy/orderOptions";
import { SIMPLE_TRADE } from "../../src/copy/simpleTrade";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";
import { contrast } from "./contrast";

test.use({ reducedMotion: "reduce" });

test.describe("Advanced Amount caption and coin unit", () => {
  for (const buy of [true, false]) {
    test(`keep ${buy ? "Buy" : "Sell"} Amount in view as the full price appears`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto("/e2e/layout/index.html?connected&sizingBalance=long&text=200");
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
      const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), exact: true });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit"), exact: true });
      const full = form.getByText(ORDER_OPTIONS.fullPrice, { exact: true });
      await page.evaluate(() => document.fonts.ready);
      await amount.fill("0");
      await price.fill("2.000");
      await expect(full).toHaveCount(0);
      // Move focus at the new size before ResizeObserver adds the full price.
      await amount.evaluate(el => {
        document.documentElement.style.setProperty("font-size", "400%", "important");
        el.focus();
      });
      await expect(full).toBeVisible();
      await expect(price).toHaveAccessibleDescription(ORDER_OPTIONS.fullPrice + " 2.000 VQ");
      await expect(amount).toBeFocused();
      await expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
      await expect(amount).toHaveValue("0");
      await expect(price).toHaveValue("2.000");
      const box = (await amount.boundingBox())!;
      const header = (await page.getByRole("banner").boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(header.y + header.height + 4);
      expect(box.y + box.height + 4).toBeLessThanOrEqual(720);
    });
  }

  for (const theme of ["light", "dark"]) for (const long of [false, true]) {
    test(`read both sides with ${long ? "long" : "typical"} units in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto("/e2e/layout/index.html?connected&sizingBalance=long" + (long ? "&longTradeUnits" : ""));
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      const unit = long ? "WWWWWWWWWWWW" : "Unit";
      const label = TERMINAL.tradeColumn(HISTORY.orderAmount, unit);
      // The caption and the correction can each take several lines. Read
      // each in turn without relying on text hidden behind the sticky header.
      const readable = (el: Element) => {
        const header = document.querySelector("header")!;
        const top = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
        window.scrollBy(0, el.getBoundingClientRect().top - top - 8);
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = Array.from(range.getClientRects());
        return lines.length > 0 && lines.every(r => [r.left + 1, r.right - 1].every(x =>
          el.contains(document.elementFromPoint(x, r.top + r.height / 2))));
      };
      for (const buy of [true, false]) {
        const word = buy ? SIMPLE_TRADE.buy : SIMPLE_TRADE.sell;
        const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
        const amount = form.getByRole("textbox", { name: label, exact: true });
        const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), exact: true });
        const rate = buy ? "2.000" : "3.00";
        await page.setViewportSize({ width: 1280, height: 720 });
        await price.fill(rate);
        await amount.fill("0");
        for (const width of [320, 1280]) {
          await page.setViewportSize({ width, height: 720 });
          const side = main.getByRole("button", { name: word, exact: true });
          if (width === 320 && !buy) await side.click();
          for (const size of [100, 200, 400]) {
            await page.evaluate(value => document.documentElement.style.setProperty("font-size", value + "%", "important"), size);
            const state = word + " at " + width + "px and " + size + "% text";
            for (const field of [price, amount]) {
              await field.focus();
              await page.keyboard.press("Tab");
              await page.keyboard.press("Shift+Tab");
              await expect(field).toBeFocused();
              const visible = await field.evaluate(el => {
                const r = el.getBoundingClientRect();
                const style = getComputedStyle(el);
                const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
                const header = document.querySelector("header")!;
                const top = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
                const nav = document.querySelector("nav.sticky")?.getBoundingClientRect();
                return style.outlineStyle === "solid" && ring >= 4 &&
                  r.left >= ring && r.right + ring <= innerWidth &&
                  r.top >= top + ring && r.bottom + ring <= (nav?.height ? nav.top : innerHeight);
              });
              expect.soft(visible, state + (field === price ? " Price" : " Amount") + " focus ring").toBe(true);
            }
            await expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
            const error = form.getByText(AMOUNT_INPUT.amount.zero, { exact: true });
            expect.soft(await error.evaluate(el => el.scrollWidth <= el.clientWidth), state + " correction").toBe(true);
            const caption = form.getByText(label, { exact: true });
            const marker = caption.locator("..").getByText(word, { exact: true });
            const priceLabel = form.getByText(TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), { exact: true });
            for (const part of [priceLabel, caption, marker, error]) {
              expect.soft(await part.evaluate(readable), state + " " + part.toString()).toBe(true);
            }
            const lines = await caption.evaluate((el, name) => {
              const range = document.createRange();
              const text = el.firstChild!;
              range.setStart(text, 0);
              range.setEnd(text, name.length);
              return {
                word: range.toString(),
                lines: new Set(Array.from(range.getClientRects(), r => r.top)).size,
                size: parseFloat(getComputedStyle(el).fontSize),
                fits: el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth,
              };
            }, HISTORY.orderAmount);
            expect.soft(lines.word, state).toBe(HISTORY.orderAmount);
            expect.soft(lines.lines, state).toBe(1);
            expect.soft(lines.size, state).toBeGreaterThanOrEqual(12 * size / 100);
            expect.soft(lines.fits, state).toBe(true);
            await expect(amount).toHaveValue("0");
            await expect(price).toHaveValue(rate);
            await expect(form.getByRole("button", { name: ORDER_OPTIONS.limit, exact: true })).toHaveAttribute("aria-pressed", "true");
            if (width === 320) await expect(side).toHaveAttribute("aria-pressed", "true");
          }
        }
        const corrected = buy ? "1.200" : "2.30";
        await amount.fill(corrected);
        await expect(amount).not.toHaveAttribute("aria-invalid", "true");
        await expect(form.getByText(AMOUNT_INPUT.amount.zero, { exact: true })).toHaveCount(0);
        await page.setViewportSize({ width: 320, height: 720 });
        await expect(amount).toHaveValue(corrected);
        await expect(price).toHaveValue(rate);
        await expect(main.getByRole("button", { name: word, exact: true })).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
    });
  }
});

for (const [width, text] of [[320, 100], [320, 200], [1024, 100], [1280, 100], [1280, 200]]) {
  test(`Advanced field corrections at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
    await page.goto(`/e2e/layout/index.html?advancedWaiting&connected&longTradeUnits&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    for (const side of width >= 1280 ? ["Buy", "Sell"] : ["Buy"]) {
      const form = main.getByRole("group", { name: side === "Buy" ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
      const fields = [
        ["Price (VQ)", "1..2", AMOUNT_INPUT.price.format],
        ["Amount (WWWWWWWWWWWW)", "0", AMOUNT_INPUT.amount.zero],
      ];
      for (const [name, bad, message] of fields) {
        const field = form.getByRole("textbox", { name, exact: true });
        const label = form.getByText(name, { exact: true });
        await label.click();
        await expect(field).toBeFocused();
        await field.fill(bad);
        await expect(field).toHaveAccessibleDescription(message);
        const error = form.getByText(message, { exact: true });
        for (const part of [label, error]) {
          const metrics = await part.evaluate(el => ({
            size: parseFloat(getComputedStyle(el).fontSize),
            fits: el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth,
          }));
          expect.soft(metrics.size).toBeGreaterThanOrEqual(11 * text / 100);
          expect.soft(metrics.fits).toBe(true);
        }
        expect.soft((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await field.fill("1");
        await expect(field).toBeFocused();
        await expect(field).not.toHaveAttribute("aria-describedby", /.+/);
        await expect(error).toHaveCount(0);
      }
      const action = form.getByRole("button", { name: side + " WWWWWWWWWWWW", exact: true });
      await action.scrollIntoViewIfNeeded();
      await expect.soft(action).toBeInViewport({ ratio: 0.99, timeout: 600 });
      expect.soft((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect.soft(await action.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  });
}

test("Advanced wallet connection has a phone touch target before sign in", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?advancedWaiting");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
  const connect = form.getByRole("button", { name: TERMS.connectWallet, exact: true });
  await connect.focus();
  await expect(connect).toBeFocused();
  await expect(connect).toBeInViewport({ ratio: 0.99 });
  expect((await connect.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

for (const theme of ["light", "dark"]) {
  for (const [width, height, text] of [
    [320, 720, 100], [320, 720, 200], [768, 720, 200], [1280, 720, 100], [1280, 720, 200],
    // A wrapped header or a long caption can leave just enough room in landscape.
    [768, 360, 200], [1280, 400, 200],
  ]) {
    test(`Advanced keyboard return keeps the field and its unit together in ${theme} at ${width}x${height}px with ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/e2e/layout/index.html?connected&longTradeUnits&sizingBalance=long&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);

      for (const buy of [true, false]) {
        const wide = width >= 1280;
        if (!wide && !buy) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
        const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
        const market = form.getByRole("button", { name: ORDER_OPTIONS.market, exact: true });
        const limit = form.getByRole("button", { name: ORDER_OPTIONS.limit, exact: true });
        const duration = form.getByRole("combobox", { name: ORDER_OPTIONS.tif });
        const expires = form.getByRole("combobox", { name: ORDER_OPTIONS.expires });
        const share = form.getByRole("button", { name: "25%", exact: true });
        const draftPrice = buy ? "2.000" : "3.00";
        const draftAmount = buy ? "4.50" : "6.700";

        const priceLabel = TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ");
        const amountLabel = TERMINAL.tradeColumn(HISTORY.orderAmount, "WWWWWWWWWWWW");
        for (const [name, previous, next, bad, message, value] of [
          [priceLabel, market, duration, "1..2", AMOUNT_INPUT.price.format, draftPrice],
          [amountLabel, expires, share, "0", AMOUNT_INPUT.amount.zero, draftAmount],
        ] as const) {
          const field = form.getByRole("textbox", { name, exact: true });
          await field.fill(bad);
          await expect(field).toHaveAccessibleDescription(message);
          for (const [key, from] of [["Tab", previous], ["Shift+Tab", next]] as const) {
            await from.focus();
            await expect(from).toBeFocused();
            // Return to an input already at the edge. Its label can take
            // several lines, and a sticky header can cover it completely.
            await field.evaluate(el => {
              const header = document.querySelector("header")!;
              const edge = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
              window.scrollBy(0, el.getBoundingClientRect().top - edge - 2);
            });
            await page.keyboard.press(key);
            await expect(field).toBeFocused();
            await expect(field).toHaveAccessibleName(name);
            await expect(field).toHaveAccessibleDescription(message);
            await expect(field).toHaveValue(bad);
            const result = await field.evaluate(async el => {
              await new Promise(requestAnimationFrame);
              await new Promise(requestAnimationFrame);
              const label = (el as HTMLInputElement).labels![0];
              const caption = label.getBoundingClientRect();
              const box = el.getBoundingClientRect();
              const header = document.querySelector("header")!.getBoundingClientRect();
              const style = getComputedStyle(el);
              const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
              const clear = (target: Element, r: DOMRect) => [r.top + 1, r.bottom - 1].every(y =>
                target.contains(document.elementFromPoint(r.left + r.width / 2, y)));
              return {
                caption: caption.top >= Math.max(0, header.bottom) && clear(label, caption),
                input: clear(el, box) && box.top - ring >= Math.max(0, header.bottom) && box.bottom + ring <= innerHeight,
                outline: style.outlineStyle === "solid" && ring >= 4,
                fits: label.scrollWidth <= label.clientWidth && document.documentElement.scrollWidth <= innerWidth,
              };
            });
            expect.soft(result, key + " to " + name).toEqual({ caption: true, input: true, outline: true, fits: true });
          }
          await field.fill(value);
          await expect(field).not.toHaveAttribute("aria-invalid", "true");
          await expect(field).toHaveValue(value);
        }
        await expect(limit).toHaveAttribute("aria-pressed", "true");
        if (wide) await expect(form.getByText(TERMINAL.active)).toBeVisible();
        else await expect(form.getByRole("button", { name: buy ? SIMPLE_TRADE.buy : SIMPLE_TRADE.sell, exact: true }))
          .toHaveAttribute("aria-pressed", "true");
        await expect(form.getByRole("textbox", { name: priceLabel, exact: true })).toHaveValue(draftPrice);
        await expect(form.getByRole("textbox", { name: amountLabel, exact: true })).toHaveValue(draftAmount);
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
    });
  }
}

for (const [width, theme] of [[320, "light"], [1280, "dark"]] as const) {
  test(`Advanced correction identifies the Sell side after returning to Amount at ${width}px in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/e2e/layout/index.html?connected&longTradeUnits&sizingBalance=long&text=200");
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    if (width === 320) await main.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    const form = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
    const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), exact: true });
    const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "WWWWWWWWWWWW"), exact: true });
    await price.fill("3.00");
    await amount.fill("0");
    await expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
    await page.keyboard.press("Tab");
    await expect(form.getByRole("button", { name: "25%", exact: true })).toBeFocused();
    await amount.evaluate(el => {
      const header = document.querySelector("header")!;
      const edge = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
      window.scrollBy(0, el.getBoundingClientRect().top - edge - 2);
    });
    await page.keyboard.press("Shift+Tab");
    await expect(amount).toBeFocused();
    await expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
    // Accept the word in any readable part of this draft, including a
    // heading or action that stays in view. An offscreen group name alone
    // cannot help a sighted reader distinguish the two columns.
    const readable = await form.evaluate(async (group, side) => {
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const words = document.createTreeWalker(group, NodeFilter.SHOW_TEXT);
      for (let node = words.nextNode(); node; node = words.nextNode()) {
        const start = (node.textContent ?? "").indexOf(side);
        const parent = node.parentElement;
        if (start < 0 || !parent || !parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, start + side.length);
        const r = range.getBoundingClientRect();
        if (r.width >= 12 && r.height >= 12 && [r.top + 1, r.bottom - 1].every(y =>
          parent.contains(document.elementFromPoint(r.left + r.width / 2, y)))) return true;
      }
      return false;
    }, SIMPLE_TRADE.sell);
    expect.soft(readable, "Sell visible while correcting the focused amount").toBe(true);
    await expect(amount).toHaveValue("0");
    await expect(price).toHaveValue("3.00");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [375, 200], [768, 200], [1280, 100], [1280, 200]]) {
    test(`Advanced correction identifies both directions in ${theme} at ${width}px and ${text}%`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(`/e2e/layout/index.html?connected&longTradeUnits&sizingBalance=long&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      for (const buy of [true, false]) {
        const word = buy ? SIMPLE_TRADE.buy : SIMPLE_TRADE.sell;
        const side = main.getByRole("button", { name: word, exact: true });
        if (width < 1280 && !buy) await side.click();
        const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
        const price = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ"), exact: true });
        const label = TERMINAL.tradeColumn(HISTORY.orderAmount, "WWWWWWWWWWWW");
        const amount = form.getByRole("textbox", { name: label, exact: true });
        const rate = buy ? "2.000" : "3.00";
        await price.fill(rate);
        await amount.fill("0");
        await page.keyboard.press("Tab");
        await expect(form.getByRole("button", { name: "25%", exact: true })).toBeFocused();
        await amount.evaluate(el => {
          const header = document.querySelector("header")!;
          const top = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
          window.scrollBy(0, el.getBoundingClientRect().top - top - 2);
        });
        await page.keyboard.press("Shift+Tab");
        await expect(amount).toBeFocused();
        await expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
        const view = await amount.evaluate(async (el: HTMLInputElement, side) => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          const caption = el.labels![0];
          const error = document.getElementById(el.getAttribute("aria-describedby")!)!;
          const input = el.getBoundingClientRect();
          const onTop = (part: Element) => {
            const r = part.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth && part.scrollWidth <= part.clientWidth &&
              [r.top + 1, r.bottom - 1].every(y => part.contains(document.elementFromPoint(r.left + r.width / 2, y)));
          };
          const style = getComputedStyle(el);
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
          const marker = Array.from(caption.parentElement!.children).find(child => child.textContent === side);
          let card = caption.parentElement!;
          while (getComputedStyle(card).backgroundColor === "rgba(0, 0, 0, 0)") card = card.parentElement!;
          const labelBox = caption.getBoundingClientRect();
          const box = marker?.getBoundingClientRect();
          return {
            direction: !!marker && !!box && onTop(marker) && box.width >= 12 && box.height >= 12 &&
              box.top >= labelBox.top && box.bottom <= labelBox.bottom && (box.left > labelBox.right || box.right < labelBox.left),
            ink: marker && getComputedStyle(marker).color,
            background: getComputedStyle(card).backgroundColor,
            caption: onTop(caption) && caption.getBoundingClientRect().bottom <= input.top - ring,
            focus: onTop(el) && style.outlineStyle === "solid" && ring >= 4,
            error: onTop(error) && error.getBoundingClientRect().top >= input.bottom + ring,
            fits: document.documentElement.scrollWidth <= innerWidth,
          };
        }, word);
        const { ink, background, ...parts } = view;
        if (ink) expect.soft(contrast(ink, background), word + " text contrast").toBeGreaterThanOrEqual(4.5);
        expect.soft(parts, word + " correction").toEqual({ direction: true, caption: true, focus: true, error: true, fits: true });
        await expect(amount).toHaveValue("0");
        await expect(price).toHaveValue(rate);
        await expect(form.getByRole("button", { name: ORDER_OPTIONS.limit, exact: true })).toHaveAttribute("aria-pressed", "true");
        if (width < 1280) await expect(side).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await amount.fill(buy ? "1.200" : "2.30");
        await expect(amount).not.toHaveAttribute("aria-invalid", "true");
        await expect(amount).toHaveValue(buy ? "1.200" : "2.30");
        await expect(form.getByText(AMOUNT_INPUT.amount.zero, { exact: true })).toHaveCount(0);
      }
    });
  }
}

for (const width of [320, 1280]) {
  test(`Advanced correction identifies the side without squeezing the caption at ${width}px with 400% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/e2e/layout/index.html?connected&longTradeUnits&sizingBalance=long&text=400");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    for (const buy of [true, false]) {
      const word = buy ? SIMPLE_TRADE.buy : SIMPLE_TRADE.sell;
      if (!buy && width === 320) await main.getByRole("button", { name: word, exact: true }).click();
      const form = main.getByRole("group", { name: buy ? TERMINAL.buyForm : TERMINAL.sellForm, exact: true });
      const amount = form.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "WWWWWWWWWWWW"), exact: true });
      await amount.fill("0");
      const layout = await amount.evaluate((el: HTMLInputElement, side) => {
        const caption = el.labels![0];
        const marker = Array.from(caption.parentElement!.children).find(child => child.textContent === side)!;
        const labelBox = caption.getBoundingClientRect();
        const box = marker.getBoundingClientRect();
        return {
          enlarged: parseFloat(getComputedStyle(caption).fontSize) >= 44,
          fullWidth: labelBox.width >= el.getBoundingClientRect().width - 1,
          fits: caption.scrollWidth <= caption.clientWidth && marker.scrollWidth <= marker.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth,
          besideInput: labelBox.bottom <= box.top && box.bottom <= el.getBoundingClientRect().top - 4,
        };
      }, word);
      expect.soft(layout, word).toEqual({ enlarged: true, fullWidth: true, fits: true, besideInput: true });
      await expect(amount).toHaveValue("0");
      await expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
    }
  });
}
