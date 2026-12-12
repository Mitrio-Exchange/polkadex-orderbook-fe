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

for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100]]) {
  test(`wallet choice labels and addresses at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    // The app displays the wallet key in the Polkadex address format.
    const address = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
    const name = "LongWalletLabelWithoutSpaces";
    await page.addInitScript(({ address, name }) => {
      const shared = [
        { address, name, type: "sr25519" },
        { address: "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty", name: "SecondLongLabelWithoutSpaces", type: "sr25519" },
      ];
      const bridge = { enable: async () => ({ accounts: {
        get: async () => shared,
        subscribe: (cb: (accounts: typeof shared) => void) => { cb(shared); return () => {}; },
      } }) };
      Object.assign(window, { injectedWeb3: { "subwallet-js": bridge } });
    }, { address, name });
    await page.goto("/trading/UnitVQ?view=simple");
    const opener = page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first();
    await opener.click();
    const dialog = page.getByRole("dialog", { name: CONNECT_WALLET.title });
    const wallet = dialog.getByRole("button", { name: /SubWallet/ });
    await wallet.waitFor();
    await page.evaluate(scale => { document.documentElement.style.fontSize = scale + "%"; }, text);
    await dialog.evaluate(async el => {
      await document.fonts.ready;
      await Promise.all(el.getAnimations().map(animation => animation.finished));
    });
    for (const [index, choice] of [wallet, dialog.getByRole("button", { name: new RegExp(name) })].entries()) {
      if (!index) await choice.focus();
      await expect(choice).toBeFocused();
      await expect.soft(choice).toHaveAccessibleName(index ? name : "SubWallet", { timeout: 500 });
      await expect.soft(choice).toHaveAccessibleDescription(index ? address : CONNECT_WALLET.detected, { timeout: 500 });
      const box = (await choice.boundingBox())!;
      // When the whole choice cannot fit, show the start of the name first.
      const firstLine = await choice.getByText(index ? name : "SubWallet", { exact: true }).evaluate(label => {
        const range = document.createRange();
        range.selectNodeContents(label);
        const line = range.getClientRects()[0];
        return { top: line.top, bottom: line.bottom };
      });
      expect.soft(firstLine.top).toBeGreaterThanOrEqual(0);
      expect.soft(firstLine.bottom).toBeLessThanOrEqual(720);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(await choice.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      expect.soft(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      if (!index) await page.keyboard.press("Enter");
    }
    await page.keyboard.press("Tab");
    const second = dialog.getByRole("button", { name: /SecondLongLabel/ });
    await expect(second).toBeFocused();
    const secondName = await second.getByText("SecondLongLabelWithoutSpaces").boundingBox();
    expect.soft(secondName!.y).toBeGreaterThanOrEqual(0);
    expect.soft(secondName!.y).toBeLessThan(720);
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
  });
}
