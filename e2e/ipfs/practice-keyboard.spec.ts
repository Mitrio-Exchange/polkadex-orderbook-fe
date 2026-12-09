import { expect, test, type Locator, type Page } from "@playwright/test";

// Move through the browser's tab order. Locator.focus() would hide unreachable controls.
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let step = 0; step < 40; step++) {
    if (await target.evaluate(el => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

test("completes the four practice tasks and recovers from an error with the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#/demo");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const amount = page.getByRole("textbox", { name: /Amount in/ });

  for (const [action, value, fails] of [
    ["Buy", "1", true], ["Add funds", "40", false], ["Buy", "20", false],
    ["Sell", "1", false], ["Send to wallet", "1", false],
  ] as const) {
    await tabTo(page, button(action));
    await page.keyboard.press("Enter");
    await tabTo(page, amount);
    await page.keyboard.type(value);
    await tabTo(page, button("Review"));
    await page.keyboard.press("Enter");
    if (fails) {
      await expect(page.getByRole("alert")).toContainText(/add funds/i);
      continue;
    }
    await expect(page.getByRole("heading", { name: "Check the amounts" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(action === "Buy" || action === "Sell" ? "Place practice trade" : "Use demo wallet")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});
