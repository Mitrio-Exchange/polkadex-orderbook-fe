import { expect, test } from "@playwright/test";
import { DEVICE_ACCESS as T } from "../../src/copy/deviceAccess";

test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce" });
for (const text of [100, 200]) {
  test(`linked limits fit at 320px and ${text}% text and open by touch and keyboard`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/e2e/layout/index.html?permissions&text=${text}`);
    const summary = page.locator("main summary");
    await expect.soft(summary).toHaveAccessibleName(T.details + " Device 2", { timeout: 1500 });
    await page.evaluate(() => document.fonts.ready);
    await summary.scrollIntoViewIfNeeded();
    const box = (await summary.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    const raw = page.getByText(T.rawPerOrder);
    await summary.tap();
    await expect(raw).toBeVisible();
    expect(await page.locator("main").evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    await summary.focus();
    await page.keyboard.press("Space");
    await expect(raw).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(raw).toBeVisible();
    await expect(summary).toBeFocused();
  });
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 1280]) {
    for (const text of [100, 200, 400]) {
      test(`Device permission labels in ${theme} at ${width}px and ${text}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/e2e/layout/index.html?permissions&text=${text}`);
        await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
        const list = page.getByRole("main").locator("dl").first();
        await expect(list.getByRole("term")).toHaveText([T.pairs, T.perOrder, T.rolling, T.expires]);
        const market = "native_local:18446744073709551615";
        const cap = "340282366920938463463374607431768211455";
        const limit = T.rawUnits("340,282,366,920,938,463,463,374,607,431,768,211,455");
        await expect(list.getByRole("definition")).toHaveText([
          market.replace("_", " / "), limit, T.noLimit, "18,446,744,073,709,551,615",
        ]);
        await expect(page.getByText(T.notExpired)).toBeVisible();
        await expect(page.getByText(T.unitUnknown)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        const cells = await list.locator("dt, dd").evaluateAll(elements => elements.map(el => {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          const split = [];
          while (walker.nextNode()) {
            for (const match of walker.currentNode.textContent!.matchAll(/\S+/g)) {
              // Exact numbers and identifiers may use multiple lines.
              if (/\d/.test(match[0])) continue;
              range.setStart(walker.currentNode, match.index!);
              range.setEnd(walker.currentNode, match.index! + match[0].length);
              if (range.getClientRects().length !== 1) split.push(match[0]);
            }
          }
          const { top, bottom, left, right } = el.getBoundingClientRect();
          return { tag: el.localName, top, bottom, left, right, split,
            size: parseFloat(getComputedStyle(el).fontSize),
            fits: el.clientWidth >= el.scrollWidth && el.clientHeight >= el.scrollHeight };
        }));
        expect(cells.map(c => c.tag).join(" ")).toBe("dt dd dt dd dt dd dt dd");
        expect.soft(cells.flatMap(c => c.split), "keep permission words intact").toEqual([]);
        for (const cell of cells) {
          expect(cell.size).toBeGreaterThanOrEqual(12 * text / 100);
          expect(cell.fits).toBe(true);
          expect(cell.left).toBeGreaterThanOrEqual(0);
          expect(cell.right).toBeLessThanOrEqual(width);
        }

        const summary = page.locator("main summary");
        await expect(summary).toHaveAccessibleName(T.details + " Device 2");
        await summary.tap();
        const raw = page.getByText(cap, { exact: true });
        await expect(raw).toBeVisible();
        await expect(page.getByText(market, { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await summary.focus();
        await page.keyboard.press("Space");
        await expect(raw).toBeHidden();
        await page.keyboard.press("Enter");
        await expect(raw).toBeVisible();
        await expect(summary).toBeFocused();
      });
    }
  }
}
