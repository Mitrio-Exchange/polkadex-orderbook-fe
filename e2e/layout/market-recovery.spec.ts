import { expect, test } from "@playwright/test";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
import { ORDER_OPTIONS as O } from "../../src/copy/orderOptions";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

for (const [width, text] of [[320, 100], [1280, 100], [320, 200], [1280, 200]]) {
  test(`market list recovery keeps the Advanced draft at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const attempts: string[] = [];
    let finish!: () => void;
    const response = new Promise<void>(resolve => { finish = resolve; });
    await page.route("**/layout-markets", async route => {
      attempts.push(route.request().method());
      await response;
      await route.fulfill({ json: [{ id: "local:1-local:7", name: "DOT/VQ" }] });
    });
    await page.goto(`/e2e/layout/index.html?recoverMarkets&connected&text=${text}`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: TERMS.advanced, exact: true }).click();
    const form = main.getByRole("group", { name: TERMINAL.buyForm, exact: true });
    const amount = form.getByRole("textbox", { name: /Amount/ });
    await amount.fill("12.3");
    const retry = main.getByRole("button", { name: "Retry market list", exact: true });
    const selector = main.getByRole("combobox", { name: MARKET_SWITCH.label });
    await expect(main.getByText(MARKET_SWITCH.failed)).toBeVisible({ timeout: 1000 });
    await expect(main.getByText(MARKET_SWITCH.none)).toHaveCount(0);
    await retry.scrollIntoViewIfNeeded();
    await expect(retry).toBeInViewport({ ratio: 0.99 });
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(retry).toHaveCSS("text-decoration-line", "underline");
    if (width === 320) await retry.click();
    else await retry.press("Enter");
    await expect(main.getByText(MARKET_SWITCH.loading)).toBeVisible();
    await expect(retry).toBeDisabled();
    await expect(retry).toHaveCSS("text-decoration-line", "none", { timeout: 600 });
    await expect(retry).toBeFocused();
    await page.keyboard.press("Space");
    if (text === 200) await amount.focus();
    finish();
    await expect(selector.getByRole("option", { name: "DOT/VQ" })).toHaveCount(1);
    await expect(selector).toHaveValue("native-local:7");
    await expect(retry).toHaveCount(0);
    await expect(text === 200 ? amount : selector).toBeFocused();
    await expect(amount).toHaveValue("12.3");
    expect(attempts).toEqual(["GET"]);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const balance = form.getByText(O.available, { exact: true }).locator("..").getByText(O.unknown, { exact: true });
    const controls = form.getByRole("group", { name: O.share });
    await expect(balance).toBeVisible();
    await expect(form.getByRole("slider", { name: O.share })).toBeDisabled();
    const labels = [balance];
    for (const name of ["25%", "50%", "75%", "100%"]) {
      const choice = controls.getByRole("button", { name, exact: true });
      await expect(choice).toBeDisabled();
      const box = (await choice.boundingBox())!;
      expect.soft(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(44);
      labels.push(choice);
    }
    for (const label of labels) {
      const layout = await label.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = Array.from(range.getClientRects());
        const box = el.getBoundingClientRect();
        return {
          lines: new Set(lines.map(rect => rect.top)).size,
          inside: lines.every(rect => rect.left >= box.left - 1 && rect.right <= box.right + 1),
          size: parseFloat(getComputedStyle(el).fontSize),
        };
      });
      const name = await label.innerText();
      expect.soft(layout.lines, name + " stays together").toBe(1);
      expect.soft(layout.inside, name + " stays visible").toBe(true);
      expect.soft(layout.size, name + " scales with text").toBeGreaterThanOrEqual(12 * text / 100);
    }
    expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
