import { expect, test } from "@playwright/test";

test("a signed-out trader can check both bridge routes without connecting or sending", async ({ page }) => {
  await page.goto("/wallet/bridge");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Bridge", exact: true })).toBeVisible();
  await expect(main.getByRole("status").filter({ hasText: "Sending is turned off." })).toBeVisible();
  await main.getByRole("textbox", { name: "Amount" }).fill("1");
  await expect(main.getByText(/use Add funds to trade/)).toBeVisible();
  await main.getByRole("button", { name: "Swap direction" }).click();
  await expect(main.getByText("Check your Sepolia Testnet wallet for the coins.")).toBeVisible();
  await expect(main.getByText("You receive")).toBeVisible();
  await expect(main.getByRole("button", { name: /connect|send ETH|bridge ETH|withdraw ETH/i })).toHaveCount(0);
});
