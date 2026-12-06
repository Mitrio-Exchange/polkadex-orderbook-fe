// Drive the shipping account provider with Nova's documented browser marker and Polkadot.js bridge.
import { expect, test } from "@playwright/test";
import { CONNECT_WALLET, DEVICE_SETUP, TERMS } from "../lib/words";

declare global {
  interface Window {
    recordNovaRequest: () => Promise<void>;
  }
}

test.use({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (iPhone)" });

test("a late Nova bridge can refuse and then share an account on the same market", async ({ page }) => {
  let requests = 0;
  await page.exposeFunction("recordNovaRequest", () => { requests += 1; });
  await page.goto("/trading/UnitVQ?view=simple");
  await page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first().click();
  const check = page.getByRole("button", { name: CONNECT_WALLET.recheck });
  await expect(check).toBeVisible();
  const route = page.url();

  await check.evaluate((button) => {
    let declined = false;
    const account = { address: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", name: "Nova test account", type: "sr25519" };
    const bridge = {
      enable: async () => {
        await window.recordNovaRequest();
        if (!declined) {
          declined = true;
          throw new Error("Permission declined");
        }
        return {
          accounts: {
            get: async () => [account],
            subscribe: (cb: (accounts: typeof account[]) => void) => { cb([account]); return () => {}; },
          },
        };
      },
    };
    // Make the bridge available just before discovery, independently of the provider's polling timer.
    button.addEventListener("click", () => {
      Object.assign(window, { walletExtension: { isNovaWallet: true }, injectedWeb3: { "polkadot-js": bridge } });
    }, { once: true, capture: true });
  });
  await check.click();
  const nova = page.getByRole("button", { name: /Nova Wallet/ });
  await expect(nova).toBeEnabled();
  expect(requests).toBe(0);
  await nova.click();
  await expect(page.getByRole("alert").filter({ hasText: DEVICE_SETUP.walletRefused })).toBeVisible();
  expect(requests).toBe(1);
  await nova.click();
  await expect(page.getByRole("button", { name: /Nova test account/ })).toBeVisible();
  expect(requests).toBe(2);
  expect(page.url()).toBe(route);
});
