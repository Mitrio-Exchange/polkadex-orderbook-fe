import { DEVICE_REMOVAL as copy } from "../../src/copy/deviceRemoval";
import { expect, test } from "@playwright/test";
import { ACTIVE_ACCOUNT_KEY } from "../../src/core/providers/user/profile/constants";

const savedAccountKey = [ACTIVE_ACCOUNT_KEY, process.env.VENUE_GENESIS_HASH, process.env.VENUE_ID].join(":");

test("checks a local backup file while the network is still connecting", async ({ page }) => {
  // Remember a public test address and leave the chain connection pending.
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    mainAddress: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", tradeAddress: "",
  })), savedAccountKey);
  await page.routeWebSocket(/^wss?:/, () => {});
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/wallet/accounts");
  const main = page.getByRole("main");
  const start = main.getByRole("button", { name: "Use a backup file to restore a key" });
  await start.waitFor({ timeout: 8000 });
  await expect.soft(start).not.toBeFocused();
  await start.press("Enter");
  const picker = main.getByLabel(copy.restoreFile, { exact: true });
  const restore = main.getByRole("button", { name: "Restore key", exact: true });
  const cancel = main.getByRole("button", { name: copy.fileCancel, exact: true });
  await expect.soft(picker).toBeFocused({ timeout: 600 });
  for (const control of [picker, main.getByLabel(copy.restorePassword, { exact: true }), cancel, restore]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await picker.setInputFiles({ name: "empty.json", mimeType: "application/json", buffer: Buffer.alloc(0) });
  await expect(main.getByRole("alert").filter({ hasText: "That file is empty." })).toBeVisible();
  await expect.soft(picker).toHaveAccessibleDescription(/That file is empty/, { timeout: 600 });
  await expect(restore).toBeDisabled();
  await picker.setInputFiles({ name: "next.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ address: "fixture", encoded: "fixture" })) });
  await expect(restore).toBeEnabled();
  await expect(picker).toHaveValue(/next\.json$/);
  await expect(main.getByText("That file is empty.", { exact: false })).toHaveCount(0);
  await cancel.press("Enter");
  await expect.soft(start).toBeFocused({ timeout: 600 });
  expect.soft((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375]) {
    test(`This device scales the restore action at ${width}px in ${theme} while connecting`, async ({ page }) => {
      await page.addInitScript(({ key, theme }) => {
        localStorage.setItem("nova-theme", theme);
        localStorage.setItem(key, JSON.stringify({
          mainAddress: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", tradeAddress: "",
        }));
      }, { key: savedAccountKey, theme });
      await page.routeWebSocket(/^wss?:/, () => {});
      await page.route("https://**/*", route => route.abort());
      await page.setViewportSize({ width, height: 720 });
      await page.goto("/wallet/accounts");
      const main = page.getByRole("main");
      const start = main.getByRole("button", { name: copy.restore, exact: true });
      await expect(start).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const fontSize = () => start.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      const baseline = await fontSize();
      expect(baseline).toBeGreaterThanOrEqual(13);
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await start.focus();
      await expect(start).toBeFocused();
      expect.soft(await fontSize(), "double the restore label").toBeGreaterThanOrEqual(baseline * 2);
      const box = (await start.boundingBox())!;
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
      expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect.soft(await start.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await page.keyboard.press("Enter");
      await expect(main.getByLabel(copy.restoreFile, { exact: true })).toBeFocused();
      await main.getByRole("button", { name: copy.fileCancel, exact: true }).press("Enter");
      await expect(start).toBeFocused();
    });
  }
}
