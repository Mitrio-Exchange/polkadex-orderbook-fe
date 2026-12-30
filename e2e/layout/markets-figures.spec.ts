import { expect, test, type Locator } from "@playwright/test";
import { DAY_FIGURES as D } from "../../src/copy/dayFigures";
import { DEMO } from "../../src/copy/demo";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { TERMS } from "../../src/copy/terms";
import { TERMINAL } from "../../src/copy/terminal";

test.use({ reducedMotion: "reduce" });

async function textLines(locator: Locator) {
  return locator.evaluate(element => {
    // Read actual line breaks across text nodes without depending on the markup.
    const rows = new Map<number, string>();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent!;
      for (let i = 0; i < text.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const { top } = range.getBoundingClientRect();
        rows.set(top, (rows.get(top) ?? "") + text[i]);
      }
    }
    return [...rows.values()];
  });
}

async function checkLast(cell: Locator, groups: string[]) {
  const price = groups.join("");
  await expect(cell).toHaveAttribute("data-label", D.last);
  await expect(cell).toHaveText(price);
  // In the stacked layout the generated Last caption is part of the accessible name.
  const stacked = await cell.evaluate(el => getComputedStyle(el, "::before").content !== "none");
  await expect.soft(cell).toHaveAccessibleName(stacked ? D.last + " " + price : price, { timeout: 500 });
  const lines = await textLines(cell);
  expect(lines.join("")).toBe(price);
  const boundaries = new Set<number>();
  let end = 0;
  for (const group of groups) {
    end += group.length;
    boundaries.add(end);
  }
  let offset = 0;
  for (const line of lines) {
    offset += line.length;
    expect.soft(boundaries.has(offset), "Last breaks between groups: " + lines.join(" | ")).toBe(true);
  }
  const selected = await cell.evaluate(el => {
    const selection = window.getSelection()!;
    const range = document.createRange();
    // Select the displayed number itself. Selecting the surrounding grid
    // also copies the block boundary after the number on narrow screens.
    range.selectNodeContents(el.firstElementChild ?? el);
    selection.removeAllRanges();
    selection.addRange(range);
    const text = selection.toString();
    selection.removeAllRanges();
    return text;
  });
  expect(selected).toBe(price);
}

async function checkAction(control: Locator) {
  await expect(control).toBeFocused();
  const focus = await control.evaluate(button => {
    const box = button.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const style = getComputedStyle(button);
    return {
      visible: [box.top + 1, box.bottom - 1].every(y => button.contains(document.elementFromPoint(x, y))),
      fits: button.scrollWidth <= button.clientWidth + 1 && button.scrollHeight <= button.clientHeight + 1,
      size: Math.min(box.width, box.height),
      ring: style.outlineStyle, width: style.outlineWidth, colour: style.outlineColor,
      ink: getComputedStyle(document.body).color,
    };
  });
  expect.soft(focus.size).toBeGreaterThanOrEqual(44);
  expect.soft(focus.fits).toBe(true);
  expect.soft(focus.visible, "action clear of sticky bars").toBe(true);
  expect.soft(focus.ring).toBe("solid");
  expect.soft(focus.width).toBe("2px");
  expect.soft(focus.colour).toBe(focus.ink);
  await expect.soft(control).toHaveCSS("box-shadow", "rgba(230, 0, 122, 0.2) 0px 0px 0px 4px", { timeout: 350 });
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [610, 100], [611, 100], [1280, 100], [1280, 200]]) {
    for (const daily of [true, false]) {
      test(`Markets figures ${daily ? "with" : "without"} daily data in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(`/e2e/layout/index.html?marketsList&connected&preciseLast&text=${text}${daily ? "" : "&noDaily"}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const main = page.getByRole("main");
        const search = main.getByRole("textbox", { name: MARKET_SWITCH.search });
        await search.fill("longasset");
        await page.evaluate(() => document.fonts.ready.then(() => true));
        const table = main.getByRole("table", { name: TERMS.markets });
        await expect(table.getByRole("row")).toHaveCount(2);
        const headings = [TERMINAL.pair, D.last, ...(daily ? [D.change, D.volume] : [])];
        await expect(table.getByRole("columnheader")).toHaveText(headings, { timeout: 800 });
        await expect(main.getByText(D.notYet)).toHaveCount(daily ? 0 : 1);
        const cells = table.getByRole("cell");
        const pair = "LONGASSETNAME/LONGQUOTENAME";
        const values = [pair, "9,007,199,254,740,993.000001", ...(daily ? ["+2.50%", "1,234,567"] : [])];
        await expect(cells).toHaveText(values);
        const narrow = width <= 610;
        const boxes = await cells.evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().toJSON()));
        for (const [i, box] of boxes.entries()) {
          if (!i) continue;
          const previous = boxes[i - 1];
          expect.soft(narrow ? box.top >= previous.bottom : box.left >= previous.right).toBe(true);
          const info = await cells.nth(i).evaluate(el => {
            const label = getComputedStyle(el, "::before");
            const ctx = document.createElement("canvas").getContext("2d")!;
            ctx.font = label.font;
            const range = document.createRange();
            range.selectNodeContents(el);
            const box = el.getBoundingClientRect();
            const lines = Array.from(range.getClientRects());
            return {
              content: label.content,
              lineHeight: parseFloat(getComputedStyle(el).lineHeight),
              valueInset: lines[0].left - box.left,
              innerGap: parseFloat(getComputedStyle(el).rowGap),
              outerGap: parseFloat(getComputedStyle(el.parentElement!).rowGap),
              room: parseFloat(getComputedStyle(el).gridTemplateColumns),
              needed: ctx.measureText(el.getAttribute("data-label")!).width,
              spill: {
                scroll: el.scrollWidth - el.clientWidth,
                left: Math.max(...lines.map(r => box.left - r.left)),
                right: Math.max(...lines.map(r => r.right - box.right)),
                top: Math.max(...lines.map(r => box.top - r.top)),
                bottom: Math.max(...lines.map(r => r.bottom - box.bottom)),
              },
              fits: el.scrollWidth <= el.clientWidth + 1 && lines.every(r =>
                r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1),
              rows: new Set(lines.map(r => r.top)).size,
            };
          });
          expect.soft(info.fits, headings[i] + " keeps every digit " + JSON.stringify(info.spill)).toBe(true);
          for (const [edge, pixels] of Object.entries(info.spill)) {
            expect.soft(pixels, headings[i] + " overflow at " + edge).toBeLessThanOrEqual(1);
          }
          if (narrow) {
            expect.soft(info.content).toBe(JSON.stringify(headings[i]));
            expect.soft(info.room + 1, headings[i] + " fits in one line").toBeGreaterThanOrEqual(info.needed);
          } else expect.soft(info.content).toBe("none");
          if (width === 320 && text === 200) {
            expect.soft(info.valueInset, "value starts under the label").toBeCloseTo(0, 0);
            expect.soft(info.innerGap, "label is closer to its value than the next figure").toBeLessThan(info.outerGap);
          }
          // Hosted Chromium measured 23px and 45px text rectangles for the
          // semibold Last price. Reserve that space even with shorter local fonts.
          if (headings[i] === D.last) {
            expect.soft(info.lineHeight, "Last lines do not collide").toBeGreaterThanOrEqual(text === 200 ? 45 : 23);
          }
          if (headings[i] === D.volume) expect.soft(info.rows, "sample volume fits without splitting digits").toBe(1);
          if (headings[i] === D.change) expect.soft(info.rows, "signed change stays together").toBe(1);
        }
        await page.keyboard.press("Tab");
        const demo = main.getByRole("link", { name: DEMO.enter });
        await expect(demo).toBeFocused();
        if (width === 320) {
          // The isolated table fixture has the real header. Reserve AppShell's
          // maximum sticky phone navigation height before tabbing into the row.
          await demo.evaluate(el => {
            const bar = document.createElement("nav");
            bar.style.cssText = "position:sticky;bottom:0;z-index:20;height:40dvh;flex-shrink:0;background:var(--bg)";
            el.closest("main")!.after(bar);
            scrollBy(0, el.getBoundingClientRect().bottom + 5 - bar.getBoundingClientRect().top);
          });
        }
        const star = table.getByRole("button", { name: MARKET_SWITCH.addFavourite(pair) });
        const open = table.getByRole("button", { name: pair, exact: true });
        await expect(open).toHaveAccessibleName(pair);
        const lines = await textLines(open);
        expect(lines.join("")).toBe(pair);
        if (lines.length > 1) {
          expect.soft(lines.some(line => line.endsWith("/") || line.startsWith("/")),
            "separate the two symbols when the pair wraps: " + lines.join(" | ")).toBe(true);
          expect.soft(lines.filter(line => line.replace("/", "").length < 2),
            "avoid isolated letters or a lone separator: " + lines.join(" | ")).toEqual([]);
        }
        await page.keyboard.press("Tab");
        await checkAction(star);
        await page.keyboard.press("Tab");
        await checkAction(open);
        await page.keyboard.press("Shift+Tab");
        await checkAction(star);
        await expect(star).toHaveAttribute("aria-pressed", "false");
        await expect(search).toHaveValue("longasset");
        await checkLast(cells.nth(1), ["9,", "007,", "199,", "254,", "740,", "993.", "000", "001"]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
    }
  }
}

for (const theme of ["light", "dark"]) {
  for (const text of [100, 200]) {
    test(`Markets figures keep reverse focus below the desktop header in ${theme} at ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      const markets = Array.from({ length: 22 }, (_, index) => ({
        id: `local:${index + 20}-local:7`, name: `COIN${index}/VQ`, last: "0.5",
      }));
      await page.route("**/layout-markets", route => route.fulfill({ json: markets }));
      await page.goto(`/e2e/layout/index.html?marketsList&recoverMarkets&connected&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: MARKET_SWITCH.retry }).click();
      const star = main.getByRole("button", { name: MARKET_SWITCH.addFavourite(markets[8].name) });
      await star.focus();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      // The row above is behind the sticky header. Only position the starting control.
      await star.evaluate(el => scrollBy(0, el.getBoundingClientRect().top -
        document.querySelector("header")!.getBoundingClientRect().bottom - 5));
      await page.keyboard.press("Shift+Tab");
      await checkAction(main.getByRole("button", { name: markets[7].name, exact: true }));
      await page.keyboard.press("Shift+Tab");
      await checkAction(main.getByRole("button", { name: MARKET_SWITCH.addFavourite(markets[7].name) }));
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
    test(`Markets pair names after retry in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const names = ["DOT/VQ", "WWWWWWWWWWWWW/WIDEQUOTENAME"];
      const markets = names.map((name, i) => ({ id: `local:${i + 1}-local:7`, name, last: "0.5" }));
      await page.route("**/layout-markets", route => route.fulfill({ json: markets }));
      await page.goto(`/e2e/layout/index.html?marketsList&recoverMarkets&connected&text=${text}`);
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: MARKET_SWITCH.retry }).click();
      await expect(main.getByRole("row")).toHaveCount(4);
      await page.evaluate(() => document.fonts.ready);
      for (const name of names) {
        const open = main.getByRole("button", { name, exact: true });
        const star = main.getByRole("button", { name: MARKET_SWITCH.addFavourite(name) });
        const lines = await textLines(open);
        expect(lines.join("")).toBe(name);
        if (name === "DOT/VQ") expect(lines).toEqual([name]);
        else if (lines.length > 1) {
          expect.soft(lines.some(line => line.endsWith("/")), lines.join(" | ")).toBe(true);
          expect.soft(lines.every(line => line.replace("/", "").length >= 2), lines.join(" | ")).toBe(true);
        }
        const a = (await star.boundingBox())!;
        const b = (await open.boundingBox())!;
        expect(a.x + a.width).toBeLessThanOrEqual(b.x);
        expect(Math.min(a.width, a.height, b.width, b.height)).toBeGreaterThanOrEqual(44);
        expect(await open.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
    for (const daily of [true, false]) {
      test(`Markets Last after recovery ${daily ? "with" : "without"} daily data in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        const samples = [
          { name: "DOT/VQ", last: "0.5", groups: ["0.5"] },
          { name: "SMALL/VQ", last: "0.000000000000000123", groups: ["0.", "000", "000", "000", "000", "000", "123"] },
          { name: "EMPTY/VQ", last: null, groups: ["-"] },
          { name: "ZERO/VQ", last: "0", groups: ["0"] },
        ];
        const markets = samples.map(({ name, last }, i) => ({ id: `local:${i + 1}-local:7`, name, last }));
        await page.route("**/layout-markets", route => route.fulfill({ json: markets }));
        await page.goto(`/e2e/layout/index.html?marketsList&recoverMarkets&connected&text=${text}${daily ? "" : "&noDaily"}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const table = page.getByRole("table", { name: TERMS.markets });
        await page.getByRole("button", { name: MARKET_SWITCH.retry }).click();
        await expect(table.getByRole("row")).toHaveCount(samples.length + 2);
        await expect(table.getByRole("columnheader")).toHaveCount(daily ? 4 : 2);
        await expect(table.getByRole("columnheader").nth(1)).toHaveText(D.last);
        await page.evaluate(() => document.fonts.ready);
        for (const { name, groups } of samples) {
          const row = table.getByRole("row").filter({ has: page.getByRole("button", { name, exact: true }) });
          const cell = row.getByRole("cell").nth(1);
          await checkLast(cell, groups);
          expect(await cell.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
    }
  }
}
