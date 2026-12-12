import { expect, test } from "@playwright/test";
import { CONNECT_WALLET, DEVICE_SETUP, TERMS } from "../lib/words";

declare global {
  interface Window {
    shareSubWalletAccounts: () => Promise<{ address: string; name: string; type: string }[]>;
  }
}

test.use({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (Android)" });

test("a SubWallet account retry keeps the entered sell draft on the same page", async ({ page }) => {
  let requests = 0;
  await page.exposeFunction("shareSubWalletAccounts", () => {
    requests++;
    if (requests === 1) return [];
    if (requests === 2) throw new Error("Permission declined");
    return [{ address: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", name: "Shared after retry", type: "sr25519" }];
  });
  await page.addInitScript(() => {
    const bridge = { enable: async () => {
      const shared = await window.shareSubWalletAccounts();
      return { accounts: {
        get: async () => shared,
        subscribe: (cb: (accounts: typeof shared) => void) => { cb(shared); return () => {}; },
      } };
    } };
    Object.assign(window, { injectedWeb3: { "subwallet-js": bridge } });
  });
  await page.goto("/trading/UnitVQ?view=simple");
  const route = page.url();
  const sell = page.getByRole("tab", { name: "Sell", exact: true });
  await sell.click();
  const amount = page.getByRole("textbox", { name: /Unit/i });
  await amount.fill("9007199254740993.000001");
  await page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first().click();
  await page.getByRole("button", { name: /SubWallet/ }).click();
  const retry = page.getByRole("button", { name: "Check wallet again" });
  await expect(retry).toBeVisible();
  await expect.soft(retry).toBeFocused({ timeout: 600 });
  const back = page.getByRole("button", { name: CONNECT_WALLET.backToWallets });
  for (const target of [back, retry]) {
    const box = (await target.boundingBox())!;
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
  }
  const heading = page.getByRole("heading", { name: /choose an address/i });
  await expect(heading).toHaveCount(0);
  expect(requests).toBe(1);
  await retry.click();
  await expect(page.getByRole("alert").filter({ hasText: DEVICE_SETUP.walletRefused })).toBeVisible();
  await expect.soft(retry).toBeFocused({ timeout: 600 });
  await retry.click();
  await expect(page.getByRole("button", { name: /Shared after retry/ })).toBeVisible();
  await expect.soft(page.getByRole("button", { name: /Shared after retry/ })).toBeFocused({ timeout: 600 });
  await expect(heading).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect.soft(back).toBeFocused({ timeout: 600 });
  await back.press("Enter");
  await expect.soft(page.getByRole("button", { name: /SubWallet/ })).toBeFocused({ timeout: 600 });
  expect(requests).toBe(3);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL(route);
  await expect(sell).toHaveAttribute("aria-selected", "true");
  await expect(amount).toHaveValue("9007199254740993.000001");
});
