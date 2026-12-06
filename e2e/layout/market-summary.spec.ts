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
        const sharesRow = await sentence.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return Array.from(el.parentElement!.children).some((other) => {
            const neighbor = other.getBoundingClientRect();
            return other !== el && neighbor.top < box.bottom && neighbor.bottom > box.top;
          });
        });
        expect(sharesRow, "the day summary shares a row at 390px").toBe(true);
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
