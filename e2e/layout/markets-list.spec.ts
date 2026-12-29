import { expect, test } from "@playwright/test";
import { SHELL } from "../../src/copy/shell";
import { LIST_STATE } from "../../src/copy/listState";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { DEMO } from "../../src/copy/demo";

test.use({ reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [640, 100], [1280, 100]]) {
  test(`Markets search and pair actions at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`/e2e/layout/index.html?marketsList&connected&preciseLast&text=${text}`);
    const main = page.getByRole("main");
    const search = main.getByRole("textbox", { name: MARKET_SWITCH.search });
    await search.fill("missing");
    await expect(main.getByText(MARKET_SWITCH.noMatch)).toBeVisible();
    await search.fill("longasset");
    const pair = "LONGASSETNAME/LONGQUOTENAME";
    const star = main.getByRole("button", { name: "Add " + pair + " to favourites" });
    const open = main.getByRole("button", { name: pair, exact: true });
    for (const action of [main.getByRole("link", { name: DEMO.enter }), star, open]) {
      await page.keyboard.press("Tab");
      await expect(action).toBeFocused();
      const box = (await action.boundingBox())!;
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      await expect.soft(action).toBeInViewport({ ratio: 0.99, timeout: 600 });
    }
    for (const part of [search, open, main.getByText("9,007,199,254,740,993.000001"), main.getByText("+2.50%"), main.getByText("1,234,567")]) {
      await part.scrollIntoViewIfNeeded();
      await expect.soft(part).toBeInViewport({ ratio: 0.99, timeout: 600 });
      expect.soft(await part.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    const cells = main.getByRole("cell");
    await expect(cells).toHaveCount(4, { timeout: 600 });
    const boxes = await cells.evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().toJSON()));
    if (width === 320) {
      const headings = await main.getByRole("columnheader").allTextContents();
      const labels = await cells.evaluateAll(nodes => nodes.slice(1).map(el => getComputedStyle(el, "::before").content));
      expect(labels).toEqual(headings.slice(1).map(label => JSON.stringify(label)));
      expect(boxes.every((box, i) => !i || box.top >= boxes[i - 1].bottom)).toBe(true);
    }
    if (width === 1280) expect(boxes.every((box, i) => !i || box.left >= boxes[i - 1].right)).toBe(true);
    expect.soft(await main.evaluate(el => el.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
    test(`Markets search instruction stays readable in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(`/e2e/layout/index.html?marketsList&connected&text=${text}`);
      await page.evaluate(value => document.documentElement.setAttribute("data-theme", value), theme);
      const main = page.getByRole("main");
      const search = main.getByRole("textbox", { name: MARKET_SWITCH.search });
      const label = main.getByText(MARKET_SWITCH.search, { exact: true });
      await expect(search).toBeVisible();
      const clipped = await search.evaluate(async (input: HTMLInputElement) => {
        await document.fonts.ready;
        const style = getComputedStyle(input);
        const context = document.createElement("canvas").getContext("2d")!;
        context.font = getComputedStyle(input, "::placeholder").font;
        const room = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return Math.max(0, Math.ceil(context.measureText(input.placeholder).width - room));
      });
      expect.soft(clipped, "instruction pixels outside the input").toBe(0);
      await expect(label).toBeVisible({ timeout: 900 });
      await label.click();
      await expect(search).toBeFocused();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(search).toBeFocused();
      const focus = await search.evaluate(input => {
        const style = getComputedStyle(input);
        const rect = input.getBoundingClientRect();
        const centre = rect.left + rect.width / 2;
        return {
          outline: style.outlineStyle,
          thickness: style.outlineWidth,
          colour: style.outlineColor,
          visible: [rect.top + 1, rect.bottom - 1].every(y => document.elementFromPoint(centre, y) === input),
        };
      });
      expect.soft(focus).toEqual({
        outline: "solid", thickness: "2px",
        colour: theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)",
        visible: true,
      });
      const pair = main.getByRole("button", { name: "LONGASSETNAME/LONGQUOTENAME", exact: true });
      for (const query of ["longasset", "VQ", "missing", ""]) {
        await search.fill(query);
        await expect(search).toHaveAccessibleName(MARKET_SWITCH.search);
        await expect(label).toBeVisible();
        const fit = await label.evaluate(node => {
          const rect = node.getBoundingClientRect();
          return rect.left >= 0 && rect.right <= innerWidth
            && node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1
            && document.documentElement.scrollWidth <= innerWidth;
        });
        expect.soft(fit).toBe(true);
        if (query === "missing") await expect(main.getByText(MARKET_SWITCH.noMatch)).toBeVisible();
        else await expect(pair).toBeVisible();
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const [width, text] of [[320, 100], [320, 200], [1280, 100], [1280, 200]]) {
    test(`Markets page recovers a search in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const reads: string[] = [];
      let finish!: () => void;
      const pending = new Promise<void>(resolve => { finish = resolve; });
      await page.route("**/layout-markets", async route => {
        reads.push(route.request().method());
        await pending;
        await route.fulfill({ json: [{ id: "local:1-local:7", name: "DOT/VQ", last: null, isFavourite: true }] });
      });
      await page.goto(`/e2e/layout/index.html?marketsList&recoverMarkets&connected&text=${text}`);
      await page.evaluate(value => document.documentElement.setAttribute("data-theme", value), theme);
      const main = page.getByRole("main");
      const search = main.getByRole("textbox", { name: MARKET_SWITCH.search });
      const retry = main.getByRole("button", { name: MARKET_SWITCH.retry });
      await search.fill("dot");
      await expect(main.getByRole("alert")).toHaveText(LIST_STATE.failed);
      await expect(main.getByText(MARKET_SWITCH.noMatch)).toHaveCount(0);
      await expect(retry).toBeVisible({ timeout: 1000 });
      await page.keyboard.press("Tab");
      const demo = main.getByRole("link", { name: DEMO.enter });
      await expect(demo).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(retry).toBeFocused();
      await expect(retry).toBeInViewport({ ratio: 0.99 });
      const box = (await retry.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(await retry.evaluate(b => b.scrollWidth <= b.clientWidth + 1)).toBe(true);
      await expect(retry).toHaveCSS("text-decoration-line", "underline");
      if (width === 320) await retry.click();
      else await page.keyboard.press("Enter");
      await expect(main.getByRole("status", { name: SHELL.loading })).toBeVisible();
      await expect(main.getByRole("status", { name: SHELL.loading })).toHaveCSS("opacity", "1");
      await expect(retry).toHaveCSS("text-decoration-line", "none");
      await expect(retry).toBeDisabled();
      await expect(retry).toBeFocused();
      await page.keyboard.press("Space");
      if (text === 200) await demo.focus();
      finish();
      await expect(main.getByRole("button", { name: "DOT/VQ", exact: true })).toBeVisible();
      await expect(main.getByRole("button", { name: MARKET_SWITCH.removeFavourite("DOT/VQ") })).toHaveAttribute("aria-pressed", "true");
      await expect(main.getByRole("button", { name: "LONGASSETNAME/LONGQUOTENAME", exact: true })).toHaveCount(0);
      await expect(search).toHaveValue("dot");
      await expect(text === 200 ? demo : search).toBeFocused();
      await expect(retry).toHaveCount(0);
      await expect(main.getByRole("alert")).toHaveCount(0);
      expect(reads).toEqual(["GET"]);
      const figures = main.getByRole("cell");
      await expect(figures).toHaveCount(4);
      await expect(figures).toHaveText(["DOT/VQ", "-", "-", "-"]);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const headings = await main.getByRole("columnheader").allTextContents();
      const layout = await figures.evaluateAll(cells => cells.slice(1).map(cell => {
        const label = getComputedStyle(cell, "::before");
        const style = getComputedStyle(cell);
        const context = document.createElement("canvas").getContext("2d")!;
        context.font = label.font;
        // The first grid track holds the generated label. The row can also
        // stack its value below the label, using the full track for both.
        const room = parseFloat(style.gridTemplateColumns);
        return {
          label: label.content,
          needed: context.measureText(cell.getAttribute("data-label")!).width,
          room, fits: cell.scrollWidth <= cell.clientWidth + 1,
        };
      }));
      for (const [index, item] of layout.entries()) {
        const heading = headings[index + 1];
        expect.soft(item.fits, heading + " stays in its cell").toBe(true);
        if (width === 320) {
          expect.soft(item.label).toBe(JSON.stringify(heading));
          expect.soft(item.room + 1, heading + " fits without splitting a word").toBeGreaterThanOrEqual(item.needed);
        }
      }
      expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
}
