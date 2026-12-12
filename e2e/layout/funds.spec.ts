import { expect, test } from "@playwright/test";

for (const [width, text] of [[320, 200], [1280, 100]]) {
  test(`Funds keeps both exact coin rows readable at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/e2e/layout/index.html?connected&funds&text=${text}`);
    const rows = page.getByRole("list", { name: "Coins" }).getByRole("listitem");
    await expect(rows).toHaveCount(2);
    for (const [index, id] of ["native", "local:7"].entries()) {
      const row = rows.nth(index);
      await expect(row.getByText("9007199254740993.00000000000000001 UNIT")).toBeVisible();
      await expect(row.getByRole("link", { name: `Add UNIT (${id})` })).toHaveAttribute("href", `/wallet/transfer?direction=to-trading&asset=${encodeURIComponent(id)}`);
      if (id === "native") {
        await expect(row.getByText("9007199254740993.000000000000000019")).toBeVisible();
        await expect(row.getByText("Unlocked in wallet")).toBeVisible();
      }
      expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
  });
}

for (const [width, text] of [[320, 200], [1280, 100]]) {
  test(`Add funds address fits and explains clipboard denial at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => { throw new Error("denied"); } },
    }));
    await page.goto(`/e2e/layout/index.html?connected&addFunds&text=${text}`);
    const copy = page.getByRole("button", { name: "Copy wallet address" });
    await expect(copy).toBeVisible({ timeout: 2000 });
    const bounds = (await copy.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    await expect(copy).toHaveAccessibleDescription("5" + "A".repeat(47));
    await copy.press("Enter");
    await expect(page.getByRole("alert")).toContainText(/select.*address.*copy/i);
    await expect(copy).toBeFocused();
    await page.getByText("5" + "A".repeat(47), { exact: true }).click();
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("5" + "A".repeat(47));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
