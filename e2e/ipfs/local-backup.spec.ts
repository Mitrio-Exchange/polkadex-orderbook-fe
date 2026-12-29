import { MOVE_FUNDS as move } from "../../src/copy/moveFunds";
import { TERMS } from "../../src/copy/terms";
import { SEND_TO_WALLET as send } from "../../src/copy/sendToWallet";
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { ACTIVE_ACCOUNT_KEY } from "../../src/core/providers/user/profile/constants";
import { DEPOSIT_RECOVERY as transfer } from "../../src/copy/depositRecovery";
import { TRANSFER_PROGRESS as progress } from "../../src/copy/transferProgress";
import { DEVICE_ACCESS as access } from "../../src/copy/deviceAccess";
import { DEVICE_REMOVAL as copy } from "../../src/copy/deviceRemoval";

// The standalone browser harness has a newer keyring with different backup
// parameters. Generate the file with the version used by the shipping app.
const appRequire = createRequire(new URL("../../package.json", import.meta.url));
const { Keyring } = appRequire("@polkadot/keyring") as typeof import("@polkadot/keyring");
const { cryptoWaitReady } = appRequire("@polkadot/util-crypto") as typeof import("@polkadot/util-crypto");

const savedAccountKey = [ACTIVE_ACCOUNT_KEY, process.env.VENUE_GENESIS_HASH, process.env.VENUE_ID].join(":");

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    test(`transfer direction switch keeps confirmation distinct in ${theme} at ${width}px`, async ({ page }) => {
      await cryptoWaitReady();
      const main = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri("//Alice").address;
      await page.addInitScript(({ key, main, theme }) => {
        localStorage.setItem(key, JSON.stringify({ mainAddress: main, tradeAddress: "" }));
        localStorage.setItem("nova-theme", theme);
      }, { key: savedAccountKey, main, theme });
      await page.route("https://**/*", route => route.abort());
      await page.routeWebSocket("wss://**/*", socket => socket.close());
      await page.setViewportSize({ width, height: 720 });
      await page.goto("./#/wallet/transfer?direction=to-trading");
      const form = page.getByRole("main");
      const add = form.getByRole("button", { name: move.toTrading, exact: true });
      const sendBack = form.getByRole("button", { name: move.toWallet, exact: true });
      const confirm = form.getByRole("button", { name: move.confirm, exact: true });
      const text = theme === "dark" ? "rgb(255, 255, 255)" : "rgb(13, 13, 16)";
      const fill = theme === "dark" ? "rgb(31, 34, 41)" : "rgb(236, 238, 242)";
      for (const direction of [sendBack, add]) {
        await direction.press("Enter");
        await expect(direction).toHaveAttribute("aria-pressed", "true");
        await expect.soft(direction).toBeFocused({ timeout: 900 });
        await expect.soft(direction).toHaveCSS("outline-width", "2px", { timeout: 500 });
        expect.soft(await direction.evaluate(el => {
          const box = el.getBoundingClientRect();
          return [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
        })).toBe(true);
        const style = await direction.evaluate(el => {
          const css = getComputedStyle(el);
          return [css.backgroundColor, css.color, css.borderBottomColor, css.borderBottomWidth];
        });
        expect.soft(style).toEqual([fill, text, text, "2px"]);
        await expect(confirm).toBeDisabled();
        await expect(confirm).toHaveCSS("background-color", "rgb(230, 0, 122)");
        for (const option of [add, sendBack]) {
          const box = (await option.boundingBox())!;
          expect.soft(box.height).toBeGreaterThanOrEqual(44);
          expect.soft(box.x).toBeGreaterThanOrEqual(0);
          expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
        }
      }
    });
  }
}

test("restores an encrypted development key locally and recognizes it after reload", async ({ page }) => {
  await cryptoWaitReady();
  const keyring = new Keyring({ type: "sr25519", ss58Format: 88 });
  const main = keyring.addFromUri("//Alice").address;
  const backup = keyring.addFromUri("//Bob").toJson("fixture passphrase");
  const file = { name: "practice.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) };
  await page.addInitScript(({ key, address }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ mainAddress: address, tradeAddress: "" }));
  }, { key: savedAccountKey, address: main });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("./#/wallet/accounts");

  const open = page.getByRole("button", { name: copy.restore, exact: true });
  const picker = page.getByLabel("Backup file", { exact: true });
  const submit = page.getByRole("button", { name: copy.restoreKey, exact: true });
  await open.click();
  await picker.setInputFiles(file);
  await page.getByLabel(copy.restorePassword, { exact: true }).fill("incorrect");
  await expect(page.getByText(copy.filePasswordHint)).toBeVisible();
  await submit.click();
  await expect(page.getByText(copy.wrongFilePassword)).toBeVisible();
  const password = page.getByLabel(copy.restorePassword, { exact: true });
  await expect.soft(password).toBeFocused({ timeout: 600 });
  await expect.soft(password).toHaveAccessibleDescription(copy.wrongFilePassword, { timeout: 600 });
  await password.fill("fixture passphrase");
  await submit.click();
  await expect(page.getByText(copy.restoredHere)).toBeVisible();

  await expect.soft(open).toBeFocused({ timeout: 600 });
  await page.setViewportSize({ width: 320, height: 720 });
  const save = page.getByRole("button", { name: "Back up", exact: true });
  await save.press("Enter", { timeout: 10000 });
  const cancel = page.getByRole("button", { name: "Not now", exact: true });
  const download = page.getByRole("button", { name: "Download backup" });
  const fresh = page.getByLabel(copy.backupPassword, { exact: true });
  for (const control of [save, page.getByLabel(copy.unlockPassword), fresh, page.getByLabel(copy.backupConfirm), cancel, download]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await download.press("Enter");
  await expect.soft(fresh).toBeFocused({ timeout: 600 });
  await cancel.press("Enter");
  await expect.soft(save).toBeFocused({ timeout: 600 });
  await save.click();
  const unlock = page.getByLabel(copy.unlockPassword);
  await unlock.fill("incorrect");
  await fresh.fill("new fixture file phrase");
  await page.getByLabel(copy.backupConfirm).fill("new fixture file phrase");
  await download.click();
  await expect(unlock).toBeFocused({ timeout: 1200 });
  await expect(unlock).toHaveAccessibleDescription(copy.unlockFailed);
  await unlock.fill("fixture passphrase");
  const [saved] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), download.click()]);
  expect(saved.suggestedFilename()).toMatch(/\.json$/);
  await expect(page.getByText(copy.backupStarted)).toBeVisible();
  expect(copy.backupStarted).toMatch(/check.*download/i);
  const remove = page.getByRole("button", { name: access.removeHere, exact: true }).first();
  await remove.press("Enter");
  const panel = page.getByRole("group", { name: access.removeHere });
  const input = panel.getByRole("textbox");
  const back = panel.getByRole("button", { name: "Not now" });
  const confirm = panel.getByRole("button", { name: access.removeHere });
  await expect.soft(input).toBeFocused({ timeout: 600 });
  await expect.soft(input).toHaveAccessibleDescription(access.removeLocal, { timeout: 600 });
  await expect(confirm).toBeDisabled();
  for (const control of [remove, input, back, confirm]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  // Read the final fill even when changing price direction would start a transition.
  await page.addStyleTag({ content: "button { transition: none !important; }" });
  await input.fill(copy.removeWord);
  await expect(confirm).toBeEnabled();
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    for (const theme of ["dark", "light"]) {
      await page.evaluate(value => document.documentElement.setAttribute("data-theme", value), theme);
      const red = theme === "dark" ? "rgb(255, 77, 77)" : "rgb(164, 19, 19)";
      const label = theme === "dark" ? "rgb(6, 7, 10)" : "rgb(255, 255, 255)";
      for (const direction of ["greenup", "redup"]) {
        await page.evaluate(value => document.documentElement.setAttribute("data-updown", value), direction);
        await confirm.hover();
        await expect(confirm).toHaveCSS("background-color", red);
        await expect(confirm).toHaveCSS("color", label);
        await expect(confirm).toHaveCSS("filter", "none");
      }
      await back.press("Tab");
      await expect(confirm).toBeFocused();
      await expect(confirm).toHaveCSS("outline-width", "2px");
      await expect(confirm).toBeInViewport({ ratio: 0.99 });
    }
  }
  await page.setViewportSize({ width: 320, height: 720 });
  await back.press("Enter");
  await expect.soft(remove).toBeFocused({ timeout: 600 });
  await page.reload();
  await open.click();
  await picker.setInputFiles(file);
  await submit.click();
  await expect(page.getByText(copy.alreadyHere)).toBeVisible();
});

test("reviews a saved removal file and cancels by keyboard at 320 CSS pixels", async ({ page }) => {
  await cryptoWaitReady();
  const keyring = new Keyring({ type: "sr25519", ss58Format: 88 });
  const main = keyring.addFromUri("//Alice").address;
  const request = {
    format: "venue-removal-recovery", version: 1, main, proxy: keyring.addFromUri("//Bob").address,
    genesisHash: process.env.VENUE_GENESIS_HASH, venueId: Number(process.env.VENUE_ID),
    pallet: process.env.VENUE_PALLET, hash: "0x" + "ab".repeat(32), beforeBlock: "1000", createdAt: 1,
  };
  await page.addInitScript(({ key, address }) => {
    localStorage.setItem(key, JSON.stringify({ mainAddress: address, tradeAddress: "" }));
  }, { key: savedAccountKey, address: main });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./#/wallet/accounts");
  const summary = page.getByText(copy.fileTitle, { exact: true });
  await summary.press("Enter");
  const picker = page.getByLabel(copy.fileChoose);
  await expect(picker).toBeEnabled();
  await picker.setInputFiles({ name: "request.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(request)) });
  const use = page.getByRole("button", { name: copy.fileUse });
  const cancel = page.getByRole("button", { name: copy.fileCancel });
  await expect(use).toBeVisible();
  await expect.soft(use).toHaveAccessibleDescription(copy.fileReview + " " + copy.fileBlocks, { timeout: 600 });
  for (const control of [summary, picker, use, cancel]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await cancel.press("Enter");
  await expect(picker).toBeFocused({ timeout: 600 });
  await expect(use).toHaveCount(0);

  // Restore only this public request while the venue is offline, then export it again.
  await picker.setInputFiles({ name: "request.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(request)) });
  await use.click();
  const download = page.getByRole("button", { name: copy.fileSave, exact: true });
  await expect(download).toBeVisible();
  const [saved] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), download.press("Enter")]);
  expect(saved.suggestedFilename()).toBe("removal-request-abababababab.json");
  // The exported file uses the gateway SS58 format even for a local format 88 account.
  expect(JSON.parse(await readFile(await saved.path(), "utf8"))).toEqual({
    ...request,
    main: keyring.encodeAddress(keyring.getPair(main).publicKey, 42),
    proxy: keyring.encodeAddress(keyring.getPair(request.proxy).publicKey, 42),
  });
  await expect(page.getByText(copy.fileDownload, { exact: true })).toBeVisible();
  await expect(download).toHaveAccessibleDescription(/check.*downloads.*request file/i, { timeout: 600 });
  await expect(page.getByText(copy.pending, { exact: true })).toBeVisible();

  // Reopen the saved request outside the automatic restore lookup.
  await page.reload();
  const disclosure = page.getByText(copy.nodeTitle, { exact: true });
  await disclosure.press("Enter");
  const link = page.getByLabel(copy.nodeLabel);
  const check = page.getByRole("button", { name: copy.nodeCheck });
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await link.fill("ws://archive.test");
  await page.keyboard.press("Tab");
  await expect(check).toBeFocused();
  for (const control of [disclosure, link, check]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await expect.soft(check).toHaveAccessibleDescription([copy.nodeTrust, copy.nodeUnverified, copy.nodeScope].join(" "), { timeout: 600 });
  await page.keyboard.press("Enter");
  await expect(link).toHaveAttribute("aria-invalid", "true");
  await expect(link).toBeFocused({ timeout: 600 });
  await expect(page.getByText(copy.pending, { exact: true })).toBeVisible();
});

for (const width of [320, 1280]) {
  test(`keeps the keyboard while checking a saved transfer on a custom server at ${width}px`, async ({ page }) => {
    await cryptoWaitReady();
    const keyring = new Keyring({ type: "sr25519", ss58Format: 42 });
    const main = keyring.addFromUri("//Alice").address;
    const hash = "0x" + "ab".repeat(32);
    const pallet = process.env.VENUE_PALLET!;
    const journal = ["venue-deposit", "v1", process.env.VENUE_GENESIS_HASH!.toLowerCase(), process.env.VENUE_ID,
      pallet.charAt(0).toLowerCase() + pallet.slice(1), main].join(":");
    const saved = JSON.stringify({
      version: 1, main, hash, beforeBlock: "1000", beforeHash: "0x" + "cd".repeat(32),
      assetId: "local:7", units: "1000000", decimals: 6, ticker: "VQ", createdAt: 1,
      outcome: { state: "unknown", hash },
    });
    await page.addInitScript(({ key, main, journal, saved }) => {
      localStorage.setItem(key, JSON.stringify({ mainAddress: main, tradeAddress: "" }));
      localStorage.setItem(journal, saved);
    }, { key: savedAccountKey, main, journal, saved });
    await page.route("https://**/*", route => route.abort());
    await page.routeWebSocket("wss://**/*", socket => {
      if (!socket.url().includes("archive.test")) socket.close();
    });
    await page.setViewportSize({ width, height: 720 });
    await page.goto("./#/wallet/transfer?asset=local:7");
    await page.getByText(transfer.nodeTitle, { exact: true }).press("Enter");
    const input = page.getByLabel(transfer.nodeLabel);
    await input.fill("ws://archive.test");
    await input.press("Enter");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect.soft(input).toBeInViewport({ ratio: 1, timeout: 700 });
    await expect.soft(page.getByText(transfer.nodeUrl, { exact: true })).toBeInViewport({ ratio: 1, timeout: 700 });
    await input.fill("wss://archive.test");
    await input.press("Enter");
    const check = page.getByRole("button", { name: transfer.nodeCheck });
    const stop = page.getByRole("button", { name: transfer.stop });
    await expect(stop).toBeVisible();
    await expect(check).toBeFocused({ timeout: 800 });
    await expect(check).toHaveAttribute("aria-busy", "true");
    await page.keyboard.press("Enter");
    await expect(check).toBeFocused();
    await expect.soft(stop).toBeInViewport({ ratio: 1, timeout: 700 });
    await page.keyboard.press("Tab");
    await expect(stop).toBeFocused({ timeout: 700 });
    await page.keyboard.press("Enter");
    await expect(page.getByText(transfer.stopped)).toBeVisible();
    const retry = page.getByRole("button", { name: transfer.check, exact: true });
    await expect(retry).toBeFocused();
    await expect(retry).toBeInViewport({ ratio: 1, timeout: 700 });
    await expect.poll(() => retry.evaluate(el => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + 2));
    }), { timeout: 700 }).toBe(true);
    expect(await page.evaluate(key => localStorage.getItem(key), journal)).toBe(saved);
  });
}

test("checks saved transfer node access and correction at 320 CSS pixels", async ({ page }) => {
  await cryptoWaitReady();
  const keyring = new Keyring({ type: "sr25519", ss58Format: 42 });
  const main = keyring.addFromUri("//Alice").address;
  const hash = "0x" + "ab".repeat(32);
  const pallet = process.env.VENUE_PALLET!;
  const journal = ["venue-deposit", "v1", process.env.VENUE_GENESIS_HASH!.toLowerCase(), process.env.VENUE_ID,
    pallet.charAt(0).toLowerCase() + pallet.slice(1), main].join(":");
  const saved = JSON.stringify({
    version: 1, main, hash, beforeBlock: "1000", beforeHash: "0x" + "cd".repeat(32),
    assetId: "local:7", units: "1000000", decimals: 6, ticker: "VQ", createdAt: 1,
    outcome: { state: "unknown", hash },
  });
  await page.addInitScript(({ key, main, journal, saved }) => {
    localStorage.setItem(key, JSON.stringify({ mainAddress: main, tradeAddress: "" }));
    localStorage.setItem(journal, saved);
  }, { key: savedAccountKey, main, journal, saved });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./#/wallet/transfer?asset=local:7");
  await expect(page.getByRole("heading", { name: transfer.title })).toBeVisible();
  const disclosure = page.getByText(transfer.nodeTitle, { exact: true });
  await disclosure.press("Enter");
  const link = page.getByLabel(transfer.nodeLabel);
  const check = page.getByRole("button", { name: transfer.nodeCheck });
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await link.fill("ws://archive.test");
  await page.keyboard.press("Tab");
  await expect(check).toBeFocused();
  for (const control of [disclosure, link, check]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await expect.soft(check).toHaveAccessibleDescription([transfer.nodeTrust, transfer.nodeUnverified, transfer.nodeScope].join(" "), { timeout: 600 });
  await page.keyboard.press("Enter");
  await expect(link).toHaveAttribute("aria-invalid", "true");
  await expect(link).toBeFocused({ timeout: 600 });
  const error = page.getByText(transfer.nodeUrl, { exact: true });
  await expect(error).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200% !important }" });
  await expect(page.locator("html")).toHaveCSS("font-size", "32px");
  for (const control of [disclosure, link, check, error]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
    if (control !== link) {
      expect.soft(await control.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
  }
  const download = page.getByRole("button", { name: transfer.fileSave });
  const [result] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), download.press("Enter")]);
  expect(result.suggestedFilename()).toBe("transfer-abababababab.json");
  expect(JSON.parse(await readFile(await result.path(), "utf8"))).toEqual({
    format: "venue-deposit-recovery", version: 1, main, hash, beforeBlock: "1000", beforeHash: "0x" + "cd".repeat(32),
    assetId: "local:7", units: "1000000", decimals: 6, ticker: "VQ", createdAt: 1,
    genesisHash: process.env.VENUE_GENESIS_HASH!.toLowerCase(), venueId: Number(process.env.VENUE_ID),
    pallet: pallet.charAt(0).toLowerCase() + pallet.slice(1),
  });
  await expect(download).toHaveAccessibleDescription(/check your downloads for the transfer file/i, { timeout: 600 });
  await expect(page.getByText(transfer.pending, { exact: true })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), journal)).toBe(saved);

  // Advance the local fixture to a confirmed network receipt while the exchange is offline.
  await page.evaluate(({ journal, saved, hash }) => {
    localStorage.setItem(journal, JSON.stringify({ ...JSON.parse(saved),
      outcome: { state: "finalized", hash, blockHash: "0x" + "ef".repeat(32), ingressNonce: "41" } }));
    window.dispatchEvent(new StorageEvent("storage", { key: journal }));
  }, { journal, saved, hash });
  await expect(page.getByText(progress.finalized, { exact: true })).toBeVisible();
  await expect(page.getByText(progress.checkFailed, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: progress.activity, exact: true })).toHaveAttribute("href", /#\/wallet\/activity\?tab=deposits$/);
  const retry = page.getByRole("button", { name: progress.check, exact: true });
  const actions = [retry, page.getByRole("button", { name: progress.copy }),
    page.getByRole("link", { name: progress.funds, exact: true }),
    page.getByRole("link", { name: progress.activity, exact: true }),
    page.getByRole("button", { name: transfer.done })];
  for (const scale of [100, 200]) {
    await page.addStyleTag({ content: `html { font-size: ${scale}% !important }` });
    await expect(page.locator("html")).toHaveCSS("font-size", scale === 100 ? "16px" : "32px");
    for (const control of actions) {
      const box = (await control.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
      expect.soft(await control.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
  }
  await expect.soft(retry).toHaveAccessibleDescription(progress.checkFailed, { timeout: 600 });
  await page.route("**/healthz", route => route.fulfill({ json: {
    role: "sequencer", last_ingress_nonce: 41, chain_lag: 0, order_entry_open: true, fatal: false,
  } }));
  await retry.press("Enter");
  await expect(page.getByText(progress.applied, { exact: true })).toContainText(/caught up/i, { timeout: 2000 });
  const report = page.getByText(progress.applied, { exact: true });
  await expect(report).toBeFocused({ timeout: 600 });
  await expect(report).toHaveAccessibleDescription(progress.reported);
  await expect(report).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(actions[1]).toBeFocused();
  await expect(page.getByText(progress.reported, { exact: true })).toContainText(/does not confirm.*balance/i);
  await expect(page.getByRole("link", { name: progress.funds, exact: true })).toHaveAttribute("href", /#\/wallet$/);

});

test("reviews a transfer file import and cancels by keyboard at 320 CSS pixels", async ({ page }) => {
  await cryptoWaitReady();
  const keyring = new Keyring({ type: "sr25519", ss58Format: 42 });
  const main = keyring.addFromUri("//Alice").address;
  const hash = "0x" + "ab".repeat(32);
  const pallet = process.env.VENUE_PALLET!;
  const journal = ["venue-deposit", "v1", process.env.VENUE_GENESIS_HASH!.toLowerCase(), process.env.VENUE_ID,
    pallet.charAt(0).toLowerCase() + pallet.slice(1), main].join(":");
  const file = {
    format: "venue-deposit-recovery", version: 1, main, hash, beforeBlock: "1000", beforeHash: "0x" + "cd".repeat(32),
    assetId: "local:7", units: "1000000", decimals: 6, ticker: "VQ", createdAt: 1,
    genesisHash: process.env.VENUE_GENESIS_HASH!.toLowerCase(), venueId: Number(process.env.VENUE_ID),
    pallet: pallet.charAt(0).toLowerCase() + pallet.slice(1),
  };
  await page.addInitScript(({ key, main }) => {
    localStorage.setItem(key, JSON.stringify({ mainAddress: main, tradeAddress: "" }));
  }, { key: savedAccountKey, main });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./#/wallet/transfer?asset=local:7");
  const summary = page.getByText(transfer.fileTitle, { exact: true });
  await summary.press("Enter", { timeout: 5000 });
  const picker = page.getByLabel(transfer.fileChoose);
  await expect(picker).toBeEnabled();
  await picker.setInputFiles({ name: "transfer.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  const use = page.getByRole("button", { name: transfer.fileUse });
  const cancel = page.getByRole("button", { name: transfer.fileCancel });
  await expect(use).toBeVisible();
  await expect.soft(use).toHaveAccessibleDescription(transfer.fileReview + " " + transfer.fileBlocks, { timeout: 600 });
  const details = page.getByText(transfer.details, { exact: true });
  for (const control of [summary, picker, details, use, cancel]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await page.addStyleTag({ content: "html { font-size: 200% !important }" });
  await expect(page.locator("html")).toHaveCSS("font-size", "32px");
  await details.press("Enter");
  await expect(page.getByText(transfer.fileUnits, { exact: true })).toBeVisible();
  for (const control of [summary, picker, details, use, cancel]) {
    const box = (await control.boundingBox())!;
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await cancel.press("Enter");
  await expect(picker).toBeFocused({ timeout: 600 });
  await expect(use).toHaveCount(0);
  expect(await page.evaluate(key => localStorage.getItem(key), journal)).toBeNull();

  // Simulate a browser lock error that would expose the wallet and storage key.
  await page.evaluate(() => {
    Object.defineProperty(navigator.locks, "request", {
      configurable: true,
      value: async (key: string) => { throw new Error("private-lock-error " + key); },
    });
  });
  await picker.setInputFiles({ name: "transfer.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await use.press("Enter");
  await expect(use).toHaveAccessibleDescription([transfer.fileReview, transfer.fileBlocks, transfer.fileStoreFailed].join(" "), { timeout: 2000 });
  await expect(page.getByText("private-lock-error", { exact: false })).toHaveCount(0);
  await expect(use).toBeEnabled();
  expect(await page.evaluate(key => localStorage.getItem(key), journal)).toBeNull();

  const warning = page.getByText(transfer.fileStoreFailed, { exact: true });
  await expect(warning).toBeFocused({ timeout: 1000 });
  await expect(warning).toBeInViewport();
  await page.keyboard.press("Shift+Tab");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(use).toBeFocused();
  await page.evaluate(() => Reflect.deleteProperty(navigator.locks, "request"));
  await page.keyboard.press("Enter");
  await expect(page.getByText(transfer.pending, { exact: true })).toBeVisible();
  await expect(page.getByText(transfer.fileStoreFailed, { exact: true })).toHaveCount(0);
  const restored = await page.evaluate(key => localStorage.getItem(key), journal);
  expect(JSON.parse(restored!)).toMatchObject({ imported: true, hash, outcome: { state: "unknown", hash } });
});

test("checks saved send retry and History at 320 CSS pixels", async ({ page }) => {
  await cryptoWaitReady();
  const main = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri("//Alice").address;
  const pallet = process.env.VENUE_PALLET!;
  const scope = JSON.stringify(["venue-withdrawal", 1, process.env.VENUE_GENESIS_HASH!.toLowerCase(),
    Number(process.env.VENUE_ID), pallet.charAt(0).toLowerCase() + pallet.slice(1), main]);
  await page.addInitScript(({ key, main, scope }) => {
    localStorage.setItem(key, JSON.stringify({ mainAddress: main, tradeAddress: "" }));
    localStorage.setItem(scope, "unreadable");
  }, { key: savedAccountKey, main, scope });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./#/wallet/send");
  const retry = page.getByRole("button", { name: send.retryRead });
  await expect(retry).toBeVisible();
  await expect.soft(retry).toHaveAccessibleDescription(send.readFailed, { timeout: 800 });
  const saved = page.getByRole("region", { name: send.saved });
  const history = saved.getByRole("link");
  const measure = async (control: typeof retry) => {
    for (const size of [100, 200]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, size);
      const box = (await control.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
    }
  };
  await measure(retry);
  await page.evaluate(({ main, scope }) => {
    localStorage.setItem(scope, JSON.stringify({ scope, attempts: [
      { main, nonce: 1, asset: "native", amount: "5", decimals: 0, ticker: "Unit", state: "pending", seq: null },
    ] }));
  }, { main, scope });
  await retry.press("Enter");
  await expect(saved).toBeVisible();
  await expect.soft(saved).toBeFocused({ timeout: 800 });
  await page.keyboard.press("Tab");
  await expect.soft(history).toBeFocused({ timeout: 800 });
  await measure(history);
  await expect(history).toHaveAttribute("href", /wallet\/activity\?tab=withdrawals$/);
});

test("checks transfer amount corrections and links at 320 CSS pixels", async ({ page }) => {
  await cryptoWaitReady();
  const main = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri("//Alice").address;
  await page.addInitScript(({ key, main }) => {
    localStorage.setItem(key, JSON.stringify({ mainAddress: main, tradeAddress: "" }));
  }, { key: savedAccountKey, main });
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./#/wallet/send");
  const input = page.getByPlaceholder("0.00", { exact: true });
  await expect(input).toBeVisible();
  await expect.soft(input).toHaveAccessibleName(move.amount, { timeout: 600 });
  const history = page.getByRole("note").getByRole("link", { name: TERMS.history });
  const bridge = page.getByRole("link", { name: move.otherNetwork });
  for (const size of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, size);
    for (const control of [input, history, bridge]) {
      const box = (await control.boundingBox())!;
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(320);
    }
  }
  await input.fill("0");
  const warning = page.getByRole("alert").filter({ hasText: /greater than zero/i });
  await expect(warning).toBeVisible();
  await expect.soft(input).toHaveAccessibleDescription(/greater than zero/i, { timeout: 600 });
  await expect.soft(input).toHaveAttribute("aria-invalid", "true", { timeout: 600 });
  await input.fill("1");
  await expect(warning).toHaveCount(0);
  await expect(input).not.toHaveAccessibleDescription(/greater than zero/i);
  await expect(input).toBeFocused();
});
