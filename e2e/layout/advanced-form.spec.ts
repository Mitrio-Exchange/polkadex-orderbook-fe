import { expect, test } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [1024, 100], [1279, 100], [1280, 100], [1280, 200]]) {
  test(`Advanced order choices at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
    await page.goto(`/e2e/layout/index.html?advancedWaiting&connected&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const dual = width >= 1280;
    for (const name of dual ? [TERMINAL.buyForm, TERMINAL.sellForm] : [TERMINAL.buyForm]) {
      const form = main.getByRole("group", { name, exact: true });
      const button = (label: string) => form.getByRole("button", { name: label, exact: true });
      const choices = dual ? ["Limit", "Market"] : ["Buy", "Sell", "Limit", "Market"];
      await button(choices[0]).focus();
      for (const label of choices) {
        if (label !== choices[0]) await page.keyboard.press("Tab");
        const control = button(label);
        await expect(control).toBeFocused();
        await expect.soft(control).toBeInViewport({ ratio: 0.99, timeout: 500 });
        const size = await control.evaluate(el => ({
          height: el.getBoundingClientRect().height,
          width: el.getBoundingClientRect().width,
          font: parseFloat(getComputedStyle(el).fontSize),
          fits: el.scrollWidth <= el.clientWidth && el.parentElement!.scrollWidth <= el.parentElement!.clientWidth,
        }));
        expect.soft(size.height).toBeGreaterThanOrEqual(44);
        expect.soft(size.width).toBeGreaterThanOrEqual(44);
        expect.soft(size.font).toBeGreaterThanOrEqual(13 * text / 100);
        expect.soft(size.fits).toBe(true);
      }
      await page.keyboard.press("Enter");
      await expect(button("Market")).toHaveAttribute("aria-pressed", "true");
      await expect(button("Market")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Space");
      await expect(button("Limit")).toHaveAttribute("aria-pressed", "true");
    }
    if (!dual) {
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Enter");
      const sell = main.getByRole("group", { name: TERMINAL.sellForm, exact: true });
      await expect(sell.getByRole("button", { name: "Sell", exact: true })).toBeFocused({ timeout: 600 });
    }
  });
}

test("a pending Advanced order keeps its full name inside the phone at large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/e2e/layout/index.html?advancedWaiting&connected&text=200&longTradeUnits&orderPending");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
  const action = main.getByRole("button", { name: "Buy WWWWWWWWWWWW", exact: true });
  await expect(action).toHaveAttribute("aria-busy", "true");
  await expect(action).toBeDisabled();
  await action.scrollIntoViewIfNeeded();
  await expect.soft(action).toBeInViewport({ ratio: 0.99, timeout: 600 });
  expect(await action.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
