import { expect, test } from "@playwright/test";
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
