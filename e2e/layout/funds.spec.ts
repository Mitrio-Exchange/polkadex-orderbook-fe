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
