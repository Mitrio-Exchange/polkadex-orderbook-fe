import { expect, test } from "@playwright/test";
import { DAY_FIGURES } from "../../src/copy/dayFigures";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { TERMS } from "../../src/copy/terms";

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
        // Native select width varies by browser. Include its natural width first.
        for (const width of ["", "100px", "140px", "180px", "220px", ""]) {
          await page.getByRole("combobox", { name: MARKET_SWITCH.label }).evaluate((el, value) => {
            el.style.width = value;
          }, width);
          const sharesRow = await sentence.evaluate(el => {
            const box = el.getBoundingClientRect();
            return Array.from(el.parentElement!.children).some(other => {
              const neighbor = other.getBoundingClientRect();
              return other !== el && neighbor.top < box.bottom && neighbor.bottom > box.top;
            });
          });
          expect.soft(sharesRow, `day summary shares a row with selector width ${width || "auto"}`).toBe(true);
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
