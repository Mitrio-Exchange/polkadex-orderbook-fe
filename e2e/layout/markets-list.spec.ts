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
