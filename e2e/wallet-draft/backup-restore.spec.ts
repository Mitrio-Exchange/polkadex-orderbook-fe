import { checkPermissionLayout } from "../device-permission-layout";
import { DEVICE_ACCESS as device } from "../../src/copy/deviceAccess";
import { DEVICE_REMOVAL as copy } from "../../src/copy/deviceRemoval";
import { expect, test, type Locator, type Page } from "@playwright/test";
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

for (const theme of ["light", "dark"]) {
  for (const status of ["loading", "unavailable", "ready"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`This device keeps backup and restore readable in ${theme} at ${width}px while ${status}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.addInitScript(({ key, theme }) => {
          localStorage.setItem("nova-theme", theme);
          localStorage.setItem(key, JSON.stringify({
            mainAddress: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY",
            tradeAddress: "0x" + "22".repeat(32),
          }));
        }, { key: savedAccountKey, theme });
        await page.routeWebSocket(/^wss?:/, () => {});
        await page.route("https://**/*", route => route.abort());
        const name = status === "loading" ? "Desk" : "MyLongDeviceNameWithNoSpacesForThisKey";
        await page.goto(`/wallet/accounts?deviceFixture=${status}`);
        const main = page.getByRole("main");
        const selected = main.getByText(device.selected, { exact: true });
        const backup = main.getByRole("button", { name: copy.backUp, exact: true });
        const restore = main.getByRole("button", { name: copy.restore, exact: true });
        await expect(selected).toBeVisible();
        await expect(main.getByText(status === "loading" ? device.loading :
          status === "ready" ? device.noCaps : device.failed)).toBeVisible();
        await expect(selected.locator("..")).toBeVisible();
        await expect(selected.locator("..")).toHaveText(name + device.selected);
        await page.evaluate(() => document.fonts.ready);
        const checkFocus = async (control: typeof backup) => {
          await expect(control).toBeFocused();
          const visible = await control.evaluate(el => {
            const r = el.getBoundingClientRect();
            const x = r.left + r.width / 2;
            const hit = (y: number) => el.contains(document.elementFromPoint(x, y));
            return { top: hit(r.top + 2), bottom: hit(r.bottom - 2) };
          });
          expect.soft(visible, "focused action clear of navigation").toEqual({ top: true, bottom: true });
        };
        for (const size of [100, 200, 400]) {
          await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
          const label = await selected.boundingBox();
          const target = await backup.boundingBox();
          expect.soft(label!.x + label!.width <= target!.x || label!.y + label!.height <= target!.y, "separate chosen key").toBe(true);
          for (const control of [backup, restore]) {
            await control.focus();
            await checkFocus(control);
            const layout = await control.evaluate(el => {
              const r = el.getBoundingClientRect();
              const icon = el.querySelector("svg")!.getBoundingClientRect();
              return {
                text: parseFloat(getComputedStyle(el).fontSize),
                target: Math.min(r.width, r.height),
                icon: Math.min(icon.width, icon.height),
                fits: r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                  el.scrollHeight <= el.clientHeight + 1,
              };
            });
            expect.soft(layout.text, `scale at ${size}%`).toBeGreaterThanOrEqual(13 * size / 100);
            expect.soft(layout.target).toBeGreaterThanOrEqual(44);
            expect.soft(layout.icon, `visible icon at ${size}%`).toBeGreaterThanOrEqual(14);
            expect.soft(layout.fits, `action fits at ${size}%`).toBe(true);
          }
          expect.soft(await main.evaluate(el => el.scrollWidth - el.clientWidth), `page at ${size}%`).toBeLessThanOrEqual(1);
        }
        await backup.press("Enter");
        await expect(backup).toHaveAttribute("aria-expanded", "true");
        await expect(main.getByLabel(copy.backupPassword, { exact: true })).toBeVisible();
        await main.getByRole("button", { name: copy.fileCancel, exact: true }).press("Enter");
        await expect(backup).toBeFocused();
        await checkFocus(backup);
        await expect(backup).toHaveAttribute("aria-expanded", "false");
        // Follow the ordinary tab order, including any permissions and removal controls.
        const traverse = async (key: string, destination: typeof backup) => {
          for (let step = 0; step < 8; step++) {
            await page.keyboard.press(key);
            if (await destination.evaluate(el => el === document.activeElement)) break;
            expect(await main.evaluate(el => el.contains(document.activeElement))).toBe(true);
          }
          await checkFocus(destination);
        };
        await traverse("Tab", restore);
        await traverse("Shift+Tab", backup);
        await restore.press("Enter");
        await expect(main.getByLabel(copy.restoreFile, { exact: true })).toBeFocused();
        await main.getByRole("button", { name: copy.fileCancel, exact: true }).press("Enter");
        await expect(restore).toBeFocused();
        await checkFocus(restore);
      });
    }
  }
}

async function openLinkedKey(page: Page, width: number, theme: string, fixture = "ready") {
  await page.setViewportSize({ width, height: 800 });
  await page.addInitScript(({ key, theme }) => {
    localStorage.setItem("nova-theme", theme);
    localStorage.setItem(key, JSON.stringify({
      mainAddress: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY",
      tradeAddress: "0x" + "22".repeat(32),
    }));
  }, { key: savedAccountKey, theme });
  await page.routeWebSocket(/^wss?:/, () => {});
  await page.route("https://**/*", route => route.abort());
  await page.goto(`/wallet/accounts?deviceFixture=${fixture}`);
  const main = page.getByRole("main");
  await expect(main.getByText(device.noCaps)).toBeVisible();
  return main;
}

test.describe("Device permission labels on This device", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`uncapped key in ${theme} at ${width}px`, async ({ page }) => {
        const main = await openLinkedKey(page, width, theme);
        const list = main.locator("dl").filter({ hasText: device.pairs });
        await expect(list.getByRole("term")).toHaveText([device.pairs, device.perOrder, device.rolling, device.expires]);
        await expect(list.getByRole("definition")).toHaveText([
          device.allPairs, device.noLimit, device.noLimit, device.noEnd,
        ]);
        await page.evaluate(() => document.fonts.ready);
        const disclosure = main.getByText(device.details, { exact: true });
        for (const size of [100, 200, 400]) {
          await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
          await checkPermissionLayout(list, width, size);
          await disclosure.tap();
          await expect(main.getByText(device.rawPerOrder)).toBeVisible();
          expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
          await disclosure.press("Space");
          await expect(main.getByText(device.rawPerOrder)).toBeHidden();
          await expect(disclosure).toBeFocused();
        }
      });
    }
  }
});

test.describe("Backup form actions", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const theme of ["light", "dark"]) {
    for (const width of [320, 375, 768, 1280]) {
      test(`after an empty password in ${theme} at ${width}px`, async ({ page }) => {
        const main = await openLinkedKey(page, width, theme);
        const start = main.getByRole("button", { name: copy.backUp, exact: true });
        const cancel = main.getByRole("button", { name: copy.fileCancel, exact: true });
        const download = main.getByRole("button", { name: copy.downloadBackup, exact: true });
        const password = main.getByLabel(copy.backupPassword, { exact: true });
        const downloads: string[] = [];
        page.on("download", file => downloads.push(file.suggestedFilename()));
        await page.evaluate(() => document.fonts.ready);
        for (const size of [100, 200, 400]) {
          await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
          await start.press("Enter");
          await download.tap();
          await expect(password).toBeFocused();
          await expect(password).toHaveAccessibleDescription(copy.backupPasswordHelp);
          await expect(password).toHaveAttribute("aria-invalid", "true");
          await page.keyboard.press("Tab");
          await expect(main.getByLabel(copy.backupConfirm, { exact: true })).toBeFocused();
          for (const control of [cancel, download]) {
            await page.keyboard.press("Tab");
            await expect(control).toBeFocused();
            const layout = await control.evaluate(el => {
              const r = el.getBoundingClientRect();
              const hit = (y: number) => el.contains(document.elementFromPoint(r.left + r.width / 2, y));
              const range = document.createRange();
              const words = Array.from(el.textContent!.matchAll(/\S+/g)).map(match => {
                range.setStart(el.firstChild!, match.index!);
                range.setEnd(el.firstChild!, match.index! + match[0].length);
                return range.getClientRects().length;
              });
              return {
                words,
                font: parseFloat(getComputedStyle(el).fontSize),
                target: Math.min(r.width, r.height),
                fits: r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                  el.scrollHeight <= el.clientHeight + 1,
                visible: hit(r.top + 2) && hit(r.bottom - 2),
              };
            });
            expect.soft(layout.words, `whole words at ${size}%`).toEqual([1, 1]);
            expect.soft(layout.font, `scale at ${size}%`).toBeGreaterThanOrEqual(13 * size / 100);
            expect.soft(layout.target).toBeGreaterThanOrEqual(44);
            expect.soft(layout.fits, `button fits at ${size}%`).toBe(true);
            expect.soft(layout.visible, `keyboard focus clear of navigation at ${size}%`).toBe(true);
          }
          const first = (await cancel.boundingBox())!;
          const last = (await download.boundingBox())!;
          expect.soft(first.x + first.width <= last.x || first.y + first.height <= last.y).toBe(true);
          expect.soft(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
          await page.keyboard.press("Shift+Tab");
          await expect(cancel).toBeFocused();
          await page.keyboard.press("Enter");
          await expect(start).toBeFocused();
          await expect(download).toBeHidden();
          await start.tap();
          await password.fill("sample backup phrase");
          await download.press("Enter");
          const repeat = main.getByLabel(copy.backupConfirm, { exact: true });
          await expect(repeat).toBeFocused();
          await expect(repeat).toHaveAccessibleDescription(copy.backupMismatch);
          await repeat.fill("sample backup phrase");
          await expect(main.getByText(copy.backupMismatch)).toBeHidden();
          await cancel.tap();
          await expect(start).toBeFocused();
          await expect(download).toBeHidden();
          expect(downloads).toEqual([]);
        }
      });
    }
  }
});

for (const width of [320, 768]) {
  test(`Backup form actions and validation stay clear of navigation at ${width}px on a short screen`, async ({ page }) => {
    const main = await openLinkedKey(page, width, "light");
    await page.setViewportSize({ width, height: 568 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "400%", "important"));
    await page.evaluate(() => document.fonts.ready);
    const trigger = main.getByRole("button", { name: copy.backUp, exact: true });
    const cancel = main.getByRole("button", { name: copy.fileCancel, exact: true });
    const download = main.getByRole("button", { name: copy.downloadBackup, exact: true });
    const repeat = main.getByLabel(copy.backupConfirm, { exact: true });
    const password = main.getByLabel(copy.backupPassword, { exact: true });
    const checkFocus = async (control: typeof trigger, step: string) => {
      await expect(control).toBeFocused();
      const edges = await control.evaluate(el => {
        const r = el.getBoundingClientRect();
        return [r.top + 2, r.bottom - 2].map(y => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
      });
      expect.soft(edges, step).toEqual([true, true]);
    };
    await trigger.press("Enter");
    await checkFocus(main.getByLabel(copy.unlockPassword, { exact: true }), "open");
    await download.press("Enter");
    await checkFocus(password, "weak password");
    await password.fill("sample backup phrase");
    await download.press("Enter");
    await checkFocus(repeat, "mismatch");
    await repeat.fill("sample backup phrase");
    await page.keyboard.press("Tab");
    await checkFocus(cancel, "cancel");
    await page.keyboard.press("Tab");
    await checkFocus(download, "download");
    await page.keyboard.press("Shift+Tab");
    await checkFocus(cancel, "back to cancel");
    await page.keyboard.press("Enter");
    await checkFocus(trigger, "return");
  });
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 1280]) {
    test(`Backup file label stays readable in ${theme} at ${width}px on This device`, async ({ page }) => {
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
      const open = main.getByRole("button", { name: copy.restore, exact: true });
      await expect(open).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        await open.press("Enter");
        const input = main.getByLabel(copy.restoreFile, { exact: true });
        await expect(input).toBeFocused();
        await expect(input).toHaveAccessibleDescription(copy.restoreHelp);
        const label = main.getByText(copy.restoreFile, { exact: true });
        await expect(label).toBeVisible();
        const view = await label.evaluate(el => {
          const range = document.createRange();
          const node = el.firstChild!;
          const words = [...node.textContent!.matchAll(/\S+/g)];
          const split = words.filter(word => {
            range.setStart(node, word.index!);
            range.setEnd(node, word.index! + word[0].length);
            return new Set(Array.from(range.getClientRects(), r => Math.round(r.top))).size > 1;
          });
          const box = el.getBoundingClientRect();
          return {
            whole: words.length === 2 && split.length === 0,
            size: parseFloat(getComputedStyle(el).fontSize),
            fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
              document.documentElement.scrollWidth <= innerWidth,
          };
        });
        expect.soft(view.whole, "words in the picker label at " + size + "%").toBe(true);
        expect.soft(view.size).toBeGreaterThanOrEqual(12 * size / 100);
        expect.soft(view.fits).toBe(true);
        const box = (await input.boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        await expect(main.getByRole("button", { name: copy.restoreKey, exact: true })).toBeDisabled();
        await main.getByRole("button", { name: copy.fileCancel, exact: true }).press("Enter");
        await expect(open).toBeFocused();
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 1280]) {
    test(`Backup file selection stays readable in ${theme} at ${width}px on This device`, async ({ page }) => {
      // Keep file chooser interception active across text sizes, including between key presses.
      let chooserCount = 0;
      page.on("filechooser", () => { chooserCount++; });
      let activations = 0;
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
      const open = main.getByRole("button", { name: copy.restore, exact: true });
      await expect(open).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        await open.press("Enter");
        const input = main.getByLabel(copy.restoreFile, { exact: true });
        await expect(input).toBeFocused();
        const action = main.getByText("Choose file", { exact: true });
        const empty = main.getByText("No file selected", { exact: true });
        const submit = main.getByRole("button", { name: copy.restoreKey, exact: true });
        await expect(action).toBeVisible({ timeout: 800 });
        await expect(empty).toBeVisible();
        const layout = await input.evaluate(el => {
          const box = el.getBoundingClientRect();
          const frame = el.parentElement!;
          const style = getComputedStyle(frame);
          return {
            focus: style.outlineStyle === "solid" && parseFloat(style.outlineWidth) >= 2,
            clear: [box.top + 1, box.bottom - 1].every(y => document.elementFromPoint(box.left + box.width / 2, y) === el),
            size: Math.min(box.width, box.height),
          };
        });
        expect.soft(layout.focus, "visible file focus").toBe(true);
        expect.soft(layout.clear, "picker clear of navigation at " + size + "%").toBe(true);
        expect.soft(layout.size).toBeGreaterThanOrEqual(44);
        for (const text of [action, empty]) {
          const view = await text.evaluate(el => {
            const range = document.createRange();
            const node = el.firstChild!;
            const whole = [...node.textContent!.matchAll(/\S+/g)].every(word => {
              range.setStart(node, word.index!);
              range.setEnd(node, word.index! + word[0].length);
              return new Set(Array.from(range.getClientRects(), r => Math.round(r.top))).size === 1;
            });
            return { whole, size: parseFloat(getComputedStyle(el).fontSize), fits: el.scrollWidth <= el.clientWidth + 1 };
          });
          expect.soft(view.whole && view.fits).toBe(true);
          expect.soft(view.size).toBeGreaterThanOrEqual(12 * size / 100);
        }
        await expect(input).toBeFocused();
        const before = chooserCount;
        activations++;
        const choosing = page.waitForEvent("filechooser");
        await page.keyboard.press("Enter");
        const chooser = await choosing;
        expect(chooser.isMultiple()).toBe(false);
        expect(chooserCount).toBe(before + 1);
        // Synthetic files only. Compare the rendered name inside the page.
        const valid = { mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ address: "fixture", encoded: "fixture" })) };
        await chooser.setFiles({ ...valid, name: "first.json" });
        await expect(submit).toBeEnabled();
        await expect(empty).toHaveCount(0);
        await input.setInputFiles({ ...valid, name: "other  " + "x".repeat(96) + ".json" });
        await expect(submit).toBeEnabled();
        const selection = await input.evaluate(el => {
          const name = (el as HTMLInputElement).files![0].name;
          const root = el.closest("main")!;
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (node.textContent !== name) continue;
            range.selectNodeContents(node);
            const box = node.parentElement!.getBoundingClientRect();
            return !root.textContent!.includes("first.json") && parseFloat(getComputedStyle(node.parentElement!).fontSize) >=
              0.75 * parseFloat(getComputedStyle(document.documentElement).fontSize) &&
              Array.from(range.getClientRects()).every(r => r.left >= 0 && r.right <= innerWidth &&
                r.top >= box.top - 1 && r.bottom <= box.bottom + 1) && box.height > 0 &&
              document.documentElement.scrollWidth <= innerWidth;
          }
          return false;
        });
        expect.soft(selection, "complete current selection at " + size + "%").toBe(true);
        for (const [text, message] of [["", copy.emptyBackup], ["{", copy.invalidBackup]]) {
          await input.setInputFiles({ name: "test.json", mimeType: "application/json", buffer: Buffer.from(text) });
          await expect(main.getByRole("alert").filter({ hasText: message })).toBeVisible();
          await expect(input).toHaveAccessibleDescription(copy.restoreHelp + " " + message);
          await expect(empty).toBeVisible();
          await expect(submit).toBeDisabled();
        }
        await main.getByRole("button", { name: copy.fileCancel, exact: true }).press("Enter");
        await expect(open).toBeFocused();
        expect(chooserCount, "one chooser per activation through cancellation").toBe(activations);
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`This device removal choices scale in ${theme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const main = await openLinkedKey(page, width, theme);
      const local = main.getByRole("button", { name: device.removeHere, exact: true });
      const exchange = main.getByRole("button", { name: device.removeExchange, exact: true });
      await expect(local).toBeEnabled();
      await expect(exchange).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        for (const [control, name] of [[local, device.removeHere], [exchange, device.removeExchange]] as const) {
          await expect(control).toHaveAttribute("aria-expanded", "false");
          await expect(control).toHaveText(name);
          const view = await control.evaluate(el => {
            const box = el.getBoundingClientRect();
            const icon = el.querySelector("svg")?.getBoundingClientRect();
            return {
              size: parseFloat(getComputedStyle(el).fontSize),
              target: Math.min(box.width, box.height),
              icon: icon && Math.min(icon.width, icon.height),
              fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                el.scrollHeight <= el.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth,
            };
          });
          expect.soft(view.size, name + " at " + size + "%").toBeGreaterThanOrEqual(13 * size / 100);
          expect.soft(view.target).toBeGreaterThanOrEqual(44);
          expect.soft(view.fits, name + " fits at " + size + "%").toBe(true);
          if (control === local) expect.soft(view.icon).toBeGreaterThanOrEqual(14);
        }
        const a = (await local.boundingBox())!;
        const b = (await exchange.boundingBox())!;
        expect.soft(a.x + a.width <= b.x || a.y + a.height <= b.y, "separate removal scopes").toBe(true);
        await expect(exchange).toBeEnabled();
        const checkFocus = async (button: typeof local) => {
          await expect(button).toBeFocused();
          const layout = await button.evaluate(el => {
            const box = el.getBoundingClientRect();
            const x = box.left + box.width / 2;
            return {
              clear: [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y))),
              ring: box.top >= 4 && box.bottom <= innerHeight - 4,
              outline: parseFloat(getComputedStyle(el).outlineWidth),
            };
          });
          expect.soft(layout.clear, "focused choice clear of navigation at " + size + "%").toBe(true);
          expect.soft(layout.outline).toBeGreaterThanOrEqual(2);
          expect.soft(layout.ring, "complete outline at " + size + "%").toBe(true);
        };
        await local.focus();
        await page.keyboard.press("Tab");
        await checkFocus(exchange);
        await page.keyboard.press("Shift+Tab");
        await checkFocus(local);
        // Only open the reviews. No confirmation word, wallet access or key operation.
        for (const name of [device.removeHere, device.removeExchange]) {
          const here = name === device.removeHere;
          const opener = here ? local : exchange;
          if (!here) await page.keyboard.press("Tab");
          await expect(opener).toBeFocused();
          await page.keyboard.press("Enter");
          const panel = main.getByRole("group", { name, exact: true });
          const field = panel.getByRole("textbox");
          await expect(here ? field : panel).toBeFocused();
          await expect(field).toHaveAttribute("placeholder", copy.removeWord);
          await expect(field).toHaveValue("");
          await expect(panel.getByText(here ? device.endLocal : copy.orders)).toBeVisible();
          if (!here) await expect(panel.getByText(copy.feeDeposit)).toBeVisible();
          const confirm = panel.getByRole("button", { name, exact: true });
          await expect(confirm).toBeDisabled();
          await expect(confirm).toHaveClass(/bg-failure/);
          const cancel = panel.getByRole("button", { name: copy.fileCancel, exact: true });
          for (const action of here ? [cancel, confirm] :
            [cancel, confirm, panel.getByRole("button", { name: copy.feeRefresh, exact: true })]) {
            const button = await action.evaluate(el => ({
              font: parseFloat(getComputedStyle(el).fontSize),
              fits: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
                document.documentElement.scrollWidth <= innerWidth,
            }));
            expect.soft(button.font, "review action at " + size + "%").toBeGreaterThanOrEqual(13 * size / 100);
            expect.soft(button.fits).toBe(true);
          }
          if (!here) await field.focus();
          await checkFocus(field);
          const fitsWord = await field.evaluate(el => {
            const input = el as HTMLInputElement;
            const style = getComputedStyle(input);
            const context = document.createElement("canvas").getContext("2d")!;
            context.font = style.font;
            return context.measureText(input.placeholder).width <=
              input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          });
          expect.soft(fitsWord, "the full confirmation word fits at " + size + "%").toBe(true);
          await page.keyboard.press("Tab");
          await checkFocus(cancel);
          await panel.getByRole("button", { name: copy.fileCancel, exact: true }).press("Enter");
          await expect(panel).toHaveCount(0);
          await checkFocus(opener);
        }
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`This device removal scope stays readable when blocked or local only in ${theme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      // An unreadable removal record must block the exchange action, even with a current device list.
      await page.addInitScript(() => {
        const read = Storage.prototype.getItem;
        Storage.prototype.getItem = function (key) {
          if (key.startsWith("venue-device-removal:v1:")) return "{";
          return read.call(this, key);
        };
      });
      const main = await openLinkedKey(page, width, theme);
      const local = main.getByRole("button", { name: device.removeHere, exact: true });
      const exchange = main.getByRole("button", { name: device.removeExchange, exact: true });
      for (const linked of [true, false]) {
        if (linked) {
          await expect(main.getByText(copy.readFailed)).toBeVisible();
          await expect(exchange).toBeDisabled();
          await expect(exchange).toHaveAttribute("title", copy.blocked);
        } else {
          await page.goto("/wallet/accounts?deviceFixture=unavailable");
          await expect(main.getByText(device.chainUnknown)).toBeVisible();
          await expect(exchange).toHaveCount(0);
        }
        await expect(local).toBeEnabled();
        await page.evaluate(() => document.fonts.ready);
        for (const size of [100, 200, 400]) {
          await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
          for (const button of linked ? [local, exchange] : [local]) {
            const view = await button.evaluate(el => {
              const r = el.getBoundingClientRect();
              const icon = el.querySelector("svg")?.getBoundingClientRect();
              return {
                font: parseFloat(getComputedStyle(el).fontSize),
                icon: icon?.width,
                fits: r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                  el.scrollHeight <= el.clientHeight + 1 && Math.min(r.width, r.height) >= 44,
              };
            });
            expect.soft(view.font).toBeGreaterThanOrEqual(13 * size / 100);
            expect.soft(view.fits).toBe(true);
            if (button === local) expect.soft(view.icon).toBeLessThanOrEqual(20);
          }
          await local.focus();
          await page.keyboard.press("Tab");
          await expect(main.getByRole("button", { name: copy.restore, exact: true })).toBeFocused();
          await page.keyboard.press("Shift+Tab");
          await expect(local).toBeFocused();
          const clear = await local.evaluate(el => {
            const box = el.getBoundingClientRect();
            const x = box.left + box.width / 2;
            return [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y)));
          });
          expect.soft(clear, "local removal clear of the recovery notice at " + size + "%").toBe(true);
        }
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`This device status refresh scales in ${theme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const main = await openLinkedKey(page, width, theme);
      const refresh = main.getByRole("button", { name: device.refresh, exact: true });
      await expect(refresh).toBeEnabled();
      await expect(main.getByText(device.source)).toBeVisible();
      const delay = main.getByText(device.lag);
      await expect(delay).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        await refresh.focus();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Shift+Tab");
        await expect(refresh).toBeFocused();
        const control = await refresh.evaluate(el => {
          const style = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          const x = box.left + box.width / 2;
          return {
            font: parseFloat(style.fontSize),
            target: Math.min(box.width, box.height),
            outline: parseFloat(style.outlineWidth),
            top: box.top,
            clear: [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y))),
            fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
              el.scrollHeight <= el.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth,
          };
        });
        const gap = control.top - await delay.evaluate(el => el.getBoundingClientRect().bottom);
        expect.soft(gap).toBeGreaterThanOrEqual(0);
        expect.soft(gap).toBeLessThanOrEqual(8 * size / 100);
        expect.soft(control.font, "Check for changes at " + size + "%").toBeGreaterThanOrEqual(13 * size / 100);
        expect.soft(control.target).toBeGreaterThanOrEqual(44);
        expect.soft(control.fits).toBe(true);
        expect.soft(control.clear, "refresh clear of navigation at " + size + "%").toBe(true);
        expect.soft(control.outline).toBeGreaterThanOrEqual(2);
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`This device permission refresh and retry in ${theme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      let reads = 0;
      let release!: () => void;
      let gate = Promise.resolve();
      await page.route("**/fixture-device-access", async route => {
        const block = 1000 + reads++;
        await gate;
        if (block % 3 === 0) await route.fulfill({ status: 503 });
        else await route.fulfill({ json: { block: String(block) } });
      });
      const main = await openLinkedKey(page, width, theme, "refresh");
      const refresh = main.getByRole("button", { name: device.refresh, exact: true });
      const retry = main.getByRole("button", { name: device.retry, exact: true });
      const checking = main.getByRole("button", { name: device.checking, exact: true });
      const height = (block: number) => main.getByText(device.checked(block.toLocaleString("en-US")));
      await expect(height(1000)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        const clear = async (button: typeof refresh) => {
          const visible = await button.evaluate(el => {
            const box = el.getBoundingClientRect();
            const x = box.left + box.width / 2;
            return [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y)));
          });
          expect.soft(visible, "refresh or retry clear of navigation at " + size + "%").toBe(true);
        };
        const fits = async (button: typeof refresh) => {
          const layout = await button.evaluate(el => {
            const box = el.getBoundingClientRect();
            return {
              font: parseFloat(getComputedStyle(el).fontSize),
              target: Math.min(box.width, box.height),
              fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                el.scrollHeight <= el.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth,
            };
          });
          expect.soft(layout.font).toBeGreaterThanOrEqual(13 * size / 100);
          expect.soft(layout.target).toBeGreaterThanOrEqual(44);
          expect.soft(layout.fits).toBe(true);
        };
        for (const step of ["success", "failure", "retry"]) {
          const action = step === "retry" ? retry : refresh;
          await expect(action).toBeEnabled();
          await fits(action);
          const before = reads;
          gate = new Promise<void>(resolve => { release = resolve; });
          await action.press("Enter");
          try {
            await expect(checking).toBeDisabled();
            await fits(checking);
            await clear(checking);
            const pending = await checking.evaluate(el => {
              const style = getComputedStyle(el);
              return { opacity: style.opacity, lines: el.clientHeight / parseFloat(style.lineHeight) };
            });
            expect.soft(pending.opacity).toBe("1");
            expect.soft(pending.lines).toBeLessThan(4);
            await expect.poll(() => reads).toBe(before + 1);
            if (step === "retry") {
              await expect(main.getByText(device.chainUnknown)).toBeVisible();
              await expect(main.getByText(device.noCaps)).toHaveCount(0);
            }
          } finally {
            release();
          }
          if (step === "failure") {
            await expect(main.getByText(device.failed)).toBeVisible();
            await expect(main.getByText(device.chainUnknown)).toBeVisible();
            expect.soft(await page.getByText("Fixture read unavailable", { exact: true }).count()).toBe(0);
            await expect(main.getByText(device.noCaps)).toHaveCount(0);
            await expect(height(999 + before)).toHaveCount(0);
            await expect(refresh).toHaveCount(0);
          } else {
            await expect(height(1000 + before)).toBeVisible();
            await expect(main.getByText(device.noCaps)).toBeVisible();
            await expect(main.getByText(device.chainUnknown)).toHaveCount(0);
          }
          const next = step === "failure" ? retry : refresh;
          await expect(next).toBeEnabled();
          await expect(next).toBeFocused();
          expect.soft(await next.evaluate(el => el.matches(":focus-visible")), "keyboard focus after " + step).toBe(true);
          await clear(next);
        }
      }
      expect(reads).toBe(10);
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`This device restore actions scale in ${theme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const main = await openLinkedKey(page, width, theme);
      await page.setViewportSize({ width, height: 720 });
      await page.evaluate(() => document.fonts.ready);
      const opener = main.getByRole("button", { name: copy.restore, exact: true });
      const cancel = main.getByRole("button", { name: copy.fileCancel, exact: true });
      const restore = main.getByRole("button", { name: copy.restoreKey, exact: true });
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        await opener.press("Enter");
        await expect(main.getByLabel(copy.restoreFile, { exact: true })).toBeFocused();
        await expect(main.getByText(copy.filePasswordHint, { exact: true })).toBeVisible();
        await expect(restore).toBeDisabled();
        await page.keyboard.press("Tab");
        await expect(main.getByLabel(copy.restorePassword, { exact: true })).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(cancel).toBeFocused();
        for (const action of [cancel, restore]) {
          const layout = await action.evaluate(el => {
            const box = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            const x = box.left + box.width / 2;
            return {
              font: parseFloat(style.fontSize),
              target: Math.min(box.width, box.height),
              outline: parseFloat(style.outlineWidth),
              clear: [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y))),
              fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                el.scrollHeight <= el.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth,
            };
          });
          expect.soft(layout.font, (await action.innerText()) + " at " + size + "%").toBeGreaterThanOrEqual(13 * size / 100);
          expect.soft(layout.target).toBeGreaterThanOrEqual(44);
          expect.soft(layout.fits).toBe(true);
          if (action === cancel) {
            expect.soft(layout.outline).toBeGreaterThanOrEqual(2);
            expect.soft(layout.clear, "Not now clear of navigation at " + size + "%").toBe(true);
          }
        }
        const a = (await cancel.boundingBox())!;
        const b = (await restore.boundingBox())!;
        expect.soft(a.x + a.width <= b.x || a.y + a.height <= b.y, "separate restore actions").toBe(true);
        await page.keyboard.press("Enter");
        await expect(opener).toBeFocused();
        await expect(restore).toHaveCount(0);
      }
    });
  }
}

async function checkRestoreMessage(message: Locator, full = false) {
  const clear = () => message.evaluate((el, full) => {
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const bottom = full ? box.bottom : box.top + parseFloat(getComputedStyle(el).lineHeight);
    return [box.top + 1, bottom - 1].every(y => el.contains(document.elementFromPoint(x, y)));
  }, full);
  // A rendered alert can precede the effect that scrolls its field into view.
  await expect.poll(clear, {
    message: full ? "restore progress visible" : "first line of restore error visible",
  }).toBe(true);
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`Restore file guidance stays beside the picker in ${theme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const main = await openLinkedKey(page, width, theme);
      await page.setViewportSize({ width, height: 720 });
      await page.evaluate(() => document.fonts.ready);
      const opener = main.getByRole("button", { name: copy.restore, exact: true });
      const input = main.getByLabel(copy.restoreFile, { exact: true });
      const password = main.getByLabel(copy.restorePassword, { exact: true });
      const restore = main.getByRole("button", { name: copy.restoreKey, exact: true });
      const alert = main.getByRole("alert");
      const fixture = (body: string) => ({ name: "sample.json", mimeType: "application/json", buffer: Buffer.from(body) });
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        await opener.press("Enter");
        for (const [body, reason] of [["", copy.emptyBackup], ["{", copy.invalidBackup], ["unreadable", copy.cannotReadBackup]]) {
          await expect(input).toBeFocused();
          if (reason === copy.cannotReadBackup) {
            await page.evaluate(() => {
              const read = File.prototype.text;
              File.prototype.text = function () {
                File.prototype.text = read;
                return Promise.reject(new Error("Fixture read failed"));
              };
            });
          }
          await input.setInputFiles(fixture(body));
          await expect(alert).toHaveCount(1);
          await expect(alert).toHaveText(reason);
          await checkRestoreMessage(alert);
          await expect(input).toHaveAccessibleDescription(copy.restoreHelp + " " + reason);
          await expect(input).toBeFocused();
          await expect(password).toHaveAccessibleDescription(copy.filePasswordHint);
          await expect(restore).toBeDisabled();
          const layout = await alert.evaluate(el => {
            const box = el.getBoundingClientRect();
            const node = el.firstChild!;
            const range = document.createRange();
            const whole = Array.from(node.textContent!.matchAll(/\S+/g)).every(word => {
              range.setStart(node, word.index!);
              range.setEnd(node, word.index! + word[0].length);
              return new Set(Array.from(range.getClientRects(), r => r.top)).size === 1;
            });
            return { top: box.top, bottom: box.bottom, whole,
              fits: box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
                document.documentElement.scrollWidth <= innerWidth };
          });
          const pickerEnd = await input.evaluate(el => el.getBoundingClientRect().bottom);
          const labelTop = await password.evaluate(el => el.closest("label")!.getBoundingClientRect().top);
          expect.soft(layout.top >= pickerEnd && layout.bottom <= labelTop, "file error before password").toBe(true);
          expect.soft(layout.whole && layout.fits, "complete file guidance at " + size + "%").toBe(true);
        }
        await input.setInputFiles(fixture(JSON.stringify({ address: "fixture", encoded: "fixture" })));
        await expect(restore).toBeEnabled();
        await expect(alert).toHaveCount(0);
        await expect(input).toHaveAccessibleDescription(copy.restoreHelp);
        await main.getByRole("button", { name: copy.fileCancel, exact: true }).press("Enter");
        await expect(opener).toBeFocused();
      }
    });
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [320, 375, 768, 1280]) {
    test(`Restore decisions remain readable through a password refusal in ${theme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const main = await openLinkedKey(page, width, theme, "restore");
      await page.setViewportSize({ width, height: 720 });
      await page.evaluate(() => document.fonts.ready);
      const opener = main.getByRole("button", { name: copy.restore, exact: true });
      const file = main.getByLabel(copy.restoreFile, { exact: true });
      const password = main.getByLabel(copy.restorePassword, { exact: true });
      const cancel = main.getByRole("button", { name: copy.fileCancel, exact: true });
      const restore = main.getByRole("button", { name: copy.restoreKey, exact: true });
      const alert = main.getByRole("alert");
      for (const size of [100, 200, 400]) {
        await page.evaluate(n => document.documentElement.style.setProperty("font-size", n + "%", "important"), size);
        const focused = async (control: typeof opener) => {
          await expect(control).toBeFocused();
          const view = await control.evaluate(el => {
            const box = el.getBoundingClientRect();
            const x = box.left + box.width / 2;
            return {
              clear: [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y))),
              outline: parseFloat(getComputedStyle(el).outlineWidth),
            };
          });
          expect.soft(view.clear, "focused restore control clear of navigation at " + size + "%").toBe(true);
          expect.soft(await control.evaluate(el => el.getBoundingClientRect().top), "room for the focus outline").toBeGreaterThanOrEqual(4);
          expect.soft(view.outline).toBeGreaterThanOrEqual(2);
        };
        await opener.press("Enter");
        await file.setInputFiles({ name: "sample.json", mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify({ address: "fixture", encoded: "fixture" })) });
        await expect(restore).toBeEnabled();
        await page.keyboard.press("Tab");
        await focused(password);
        await password.fill("fixture");
        await page.keyboard.press("Tab");
        await focused(cancel);
        await page.keyboard.press("Tab");
        await focused(restore);
        await expect(main.getByText(copy.restoring)).toHaveCount(0);
        // Only this fixture substitutes a pending callback. It ignores all form values.
        await page.keyboard.press("Enter");
        await expect(main.getByText(copy.restoring)).toBeVisible();
        await checkRestoreMessage(main.getByText(copy.restoring), true);
        for (const control of [file, password, cancel, restore]) await expect(control).toBeDisabled();
        for (const action of [cancel, restore]) {
          const view = await action.evaluate(el => ({
            font: parseFloat(getComputedStyle(el).fontSize),
            fits: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
              document.documentElement.scrollWidth <= innerWidth,
          }));
          expect.soft(view.font).toBeGreaterThanOrEqual(13 * size / 100);
          expect.soft(view.fits).toBe(true);
        }
        await page.evaluate(() => window.dispatchEvent(new Event("fixture:reject-restore")));
        await expect(alert).toHaveText(copy.wrongFilePassword);
        await focused(password);
        await expect(password).toHaveAccessibleDescription(copy.wrongFilePassword);
        await checkRestoreMessage(alert);
        await expect(file).toHaveAccessibleDescription(copy.restoreHelp);
        await password.fill("");
        await expect(alert).toHaveCount(0);
        await page.keyboard.press("Tab");
        await focused(cancel);
        await page.keyboard.press("Enter");
        await focused(opener);
      }
    });
  }
}

test.describe("Held Space after a tap on This device", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const width of [320, 1280]) {
    test(`mixed input at ${width}px`, async ({ page }) => {
      const main = await openLinkedKey(page, width, width === 320 ? "light" : "dark");
      const summary = main.getByText(device.details, { exact: true });
      const raw = main.getByText(device.rawPerOrder);
      await expect(summary).toHaveAccessibleName(device.details + " 0x22222222…22222222");
      await page.evaluate(() => document.fonts.ready);
      for (let cycle = 0; cycle < 3; cycle++) {
        await summary.tap();
        await page.keyboard.press("Space", { delay: 250 });
        await expect(raw).toBeHidden();
        await expect(summary).toBeFocused();
        await expect(summary).toHaveCSS("outline-width", "2px");
        await page.keyboard.press("Enter");
        await expect(raw).toBeVisible();
        await expect(summary).toBeFocused();
        await summary.tap();
        await expect(raw).toBeHidden();
      }
    });
  }
});

test("Network details on This device support mouse and keyboard at desktop width", async ({ page }) => {
  const main = await openLinkedKey(page, 1280, "light");
  const summary = main.getByText(device.details, { exact: true });
  const raw = main.getByText(device.rawPerOrder);
  expect.soft((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await summary.click();
  await expect(raw).toBeVisible();
  await page.keyboard.press("Space");
  await expect(raw).toBeHidden();
  await expect(summary).toBeFocused();
  await expect(summary).toHaveCSS("outline-width", "2px");
  await page.keyboard.press("Enter");
  await expect(raw).toBeVisible();
  await summary.click();
  await expect(raw).toBeHidden();
});
