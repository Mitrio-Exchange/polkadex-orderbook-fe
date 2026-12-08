import { expect, test } from "@playwright/test";
import { ACTIVE_ACCOUNT_KEY } from "../../src/core/providers/user/profile/constants";

const savedAccountKey = [ACTIVE_ACCOUNT_KEY, process.env.VENUE_GENESIS_HASH, process.env.VENUE_ID].join(":");

test("checks a local backup file while the network is still connecting", async ({ page }) => {
  // Remember a public test address and leave the chain connection pending.
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    mainAddress: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", tradeAddress: "",
  })), savedAccountKey);
  await page.routeWebSocket(/^wss?:/, () => {});
  await page.goto("/wallet/accounts");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Use a backup file to restore a key" }).click({ timeout: 8000 });
  const picker = main.getByLabel("Backup file", { exact: true });
  const restore = main.getByRole("button", { name: "Restore key", exact: true });
  await picker.setInputFiles({ name: "empty.json", mimeType: "application/json", buffer: Buffer.alloc(0) });
  await expect(main.getByRole("alert").filter({ hasText: "That file is empty." })).toBeVisible();
  await expect(restore).toBeDisabled();
  await picker.setInputFiles({ name: "next.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ address: "fixture", encoded: "fixture" })) });
  await expect(restore).toBeEnabled();
  await expect(picker).toHaveValue(/next\.json$/);
  await expect(main.getByText("That file is empty.", { exact: false })).toHaveCount(0);
});
