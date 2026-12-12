import { expect, test } from "@playwright/test";
import { AMOUNT_INPUT } from "../../src/copy/amountInput";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

test.use({ reducedMotion: "reduce" });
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
