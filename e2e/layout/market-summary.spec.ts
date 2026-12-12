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
        // Exercise default metrics and wider glyphs without changing the viewport.
        for (const spacing of ["normal", "0.12em"]) {
          await page.getByRole("button", { name: TERMS.advanced, exact: true }).evaluate((el, value) => {
            el.style.letterSpacing = value;
          }, spacing);
          const sharesRow = await sentence.evaluate(el => {
            const box = el.getBoundingClientRect();
            return Array.from(el.parentElement!.children).some(other => {
              const neighbor = other.getBoundingClientRect();
              return other !== el && neighbor.top < box.bottom && neighbor.bottom > box.top;
            });
          });
          expect.soft(sharesRow, `day summary shares a row with letter spacing ${spacing}`).toBe(true);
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

test("the market loading indicator respects motion changes without losing its status", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/e2e/layout/index.html?loadingMarkets");
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const loading = page.getByRole("status", { name: "Loading", exact: true });
  await expect(loading).toBeVisible();
  await expect(loading).toHaveCSS("animation-name", "spin");
  await expect(loading).toHaveCSS("animation-iteration-count", "infinite");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.soft(loading).toHaveCSS("animation-name", "opacity-only");
  await expect.soft(loading).toHaveCSS("animation-iteration-count", "1");
  await expect(loading).toHaveCSS("opacity", "1");
  await expect(loading).toHaveCSS("transform", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(loading).toHaveCSS("animation-name", "spin");
  await page.getByRole("button", { name: TERMS.simple, exact: true }).click();
  await expect(loading).toBeHidden();
});

test("the market loading indicator fades once when reduced motion is already on", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/e2e/layout/index.html?loadingMarkets");
  await page.addStyleTag({ content: '[role="status"] { animation-play-state: paused !important; }' });
  await page.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const loading = page.getByRole("status", { name: "Loading", exact: true });
  await expect(loading).toBeVisible();
  const frames = await loading.evaluate(el => el.getAnimations().flatMap(animation =>
    animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : []));
  expect(frames.map(frame => frame.opacity)).toEqual(["0", "1"]);
  expect(frames.some(frame => frame.transform && frame.transform !== "none")).toBe(false);
  await loading.evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
  await expect(loading).toHaveCSS("opacity", "1");
  await expect(loading).toBeVisible();
});

test("a precise last price fits beside the daily figures notice and in Advanced", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?preciseLast&text=200");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const prices = main.getByText("9,007,199,254,740,993.000001", { exact: true });
  await expect(prices).toHaveCount(2, { timeout: 1500 });
  for (const item of [...await prices.all(), main.getByText(DAY_FIGURES.notYet)]) {
    await item.scrollIntoViewIfNeeded();
    await expect(item).toBeInViewport({ ratio: 0.99 });
    expect(await item.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
