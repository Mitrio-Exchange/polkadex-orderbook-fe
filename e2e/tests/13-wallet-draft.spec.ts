import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

for (const side of ["Buy", "Sell"] as const) {
  test(`a ${side} draft survives a fresh wallet browser with the same market and units`, async ({ page, browser }) => {
    const exactAmount = "9007199254740993.000001";
    await page.goto("/trading/UnitVQ?view=simple");
    await page.getByRole("tab", { name: side, exact: true }).click();
    await page.getByRole("textbox").first().fill(exactAmount);
    await page.getByText("Move a draft to your wallet browser").click();
    const link = await page.getByRole("link", { name: /market link/i }).evaluate(el => (el as HTMLAnchorElement).href);
    expect(link).not.toContain(exactAmount);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save draft file" }).click();
    const path = await (await download).path();
    const contents = await readFile(path!);
    const destination = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const wallet = await destination.newPage();
      await wallet.goto(link);
      const amount = wallet.getByRole("textbox").first();
      await expect(amount).toHaveValue("");
      await wallet.getByText("Move a draft to your wallet browser").click();
      await wallet.getByLabel("Open draft file").setInputFiles({ name: "trade.json", mimeType: "application/json", buffer: contents });
      await expect(wallet.getByRole("button", { name: "Use this draft" })).toBeVisible();
      await expect(amount).toHaveValue("");
      await wallet.getByRole("button", { name: "Use this draft" }).click();
      await expect(amount).toHaveValue(exactAmount);
      await expect(wallet.getByRole("tab", { name: side, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(wallet.getByRole("textbox", { name: new RegExp(side === "Buy" ? "VQ" : "Unit", "i") })).toHaveValue(exactAmount);
      await expect(wallet).toHaveURL(link);
    } finally {
      await destination.close();
    }
  });
}
