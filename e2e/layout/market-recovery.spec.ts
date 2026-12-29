import { expect, test } from "@playwright/test";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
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
    expect(await main.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
