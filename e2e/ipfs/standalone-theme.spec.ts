import { expect, test } from "@playwright/test";
import { HELP } from "../../src/copy/help";
import { EXIT_RECOVERY } from "../../src/copy/exitRecovery";
import { EXIT_STATUS } from "../../src/copy/exitStatus";
import { TERMS } from "../../src/copy/terms";

for (const width of [320, 1280]) {
  for (const theme of ["light", "dark"]) {
    for (const route of ["help", "exit"]) {
      test(`standalone saved theme on ${route} at ${width}px in ${theme}`, async ({ page, baseURL }) => {
        const recovery = route === "exit";
        const origin = new URL(baseURL!).origin;
        const external: string[] = [];
        let sockets = 0;
        await page.setViewportSize({ width, height: 720 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.route("**/*", request => {
          const url = new URL(request.request().url());
          if (url.origin === origin) return request.continue();
          external.push(url.hostname);
          return request.abort();
        });
        await page.routeWebSocket(/.*/, socket => {
          sockets++;
          return socket.close();
        });
        await page.addInitScript(value => {
          if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("nova-theme", value);
            sessionStorage.setItem("seeded", "yes");
          }
          Object.assign(window, { injectedWeb3: { fixture: { enable: async () => {
            document.documentElement.dataset.walletPrompt = "true";
            throw new Error("Standalone routes must not request wallet access");
          } } } });
        }, theme);
        if (recovery) await page.clock.install();
        const colour = theme === "light" ? "rgb(13, 13, 16)" : "rgb(255, 255, 255)";
        const background = theme === "light" ? "rgb(244, 245, 247)" : "rgb(6, 7, 10)";
        const checkTheme = async () => {
          await expect.soft(page.locator("body")).toHaveCSS("background-color", background, { timeout: 500 });
          await expect.soft(page.locator("body")).toHaveCSS("color", colour, { timeout: 500 });
          await expect(page.locator("html")).not.toHaveAttribute("data-wallet-prompt", "true");
          await expect(page.getByRole("button", { name: TERMS.connectWallet })).toHaveCount(0);
          expect(await page.evaluate(() => localStorage.getItem("nova-theme"))).toBe(theme);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        };
        const checkOffline = async () => {
          await expect(page.getByText(EXIT_RECOVERY.checking)).toBeVisible();
          await checkTheme();
          await page.clock.fastForward(16000);
          await expect(page.getByText(EXIT_STATUS.unreadable)).toBeVisible();
          await checkTheme();
        };
        await page.goto("./#/" + route);
        for (const reload of [false, true]) {
          if (reload) await page.reload();
          const title = page.getByRole("heading", { level: 1, name: recovery ? EXIT_RECOVERY.title : HELP.title });
          await expect(title).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          if (recovery) {
            await checkOffline();
            if (!reload) {
              const retry = page.getByRole("button", { name: EXIT_RECOVERY.again });
              await retry.press("Enter");
              await expect.soft(page.getByText(EXIT_RECOVERY.checking)).toBeFocused({ timeout: 500 });
              await checkOffline();
              const message = page.getByText(EXIT_STATUS.unreadable);
              await expect.soft(message).toBeFocused({ timeout: 500 });
              await expect.soft(message).toHaveCSS("outline-color", colour, { timeout: 500 });
              await page.keyboard.press("Tab");
              await expect.soft(retry).toBeFocused({ timeout: 500 });
            }
          } else {
            await expect(page.getByRole("searchbox", { name: HELP.search })).toBeVisible();
            expect(sockets).toBe(0);
            await checkTheme();
          }
          if (!reload) {
            const actions = page.getByRole("main").locator("a[href], button, input");
            expect(await actions.count()).toBeGreaterThan(2);
            const small = await actions.evaluateAll(items => items.filter(item => {
              const rect = item.getBoundingClientRect();
              return Math.min(rect.width, rect.height) < 44;
            }).map(item => item.textContent));
            expect.soft(small).toEqual([]);
            for (const link of await page.getByRole("link").all()) {
              expect.soft(await link.evaluate(el => getComputedStyle(el).color)).toBe(colour);
              await expect(link).toHaveCSS("text-decoration-line", "underline");
            }
          }
          const home = page.getByRole("link", { name: recovery ? EXIT_RECOVERY.home : HELP.home });
          if (recovery) {
            const help = page.getByRole("link", { name: HELP.entry });
            await page.getByRole("button", { name: EXIT_RECOVERY.again }).focus();
            await page.keyboard.press("Tab");
            await expect(help).toBeFocused();
            await expect.soft(help).toHaveCSS("outline-width", "2px", { timeout: 500 });
            await page.keyboard.press("Tab");
          } else {
            await page.getByRole("searchbox", { name: HELP.search }).focus();
            await page.keyboard.press("Shift+Tab");
          }
          await expect(home).toBeFocused();
          await expect.soft(home).toHaveCSS("text-decoration-line", "underline");
          await expect.soft(home).toHaveCSS("color", colour, { timeout: 500 });
          await expect.soft(home).toHaveCSS("outline-width", "2px", { timeout: 500 });
          await expect.soft(home).toHaveCSS("outline-color", colour, { timeout: 500 });
          await expect(home).toBeInViewport({ ratio: 0.99 });
          if (reload && !recovery) {
            const search = page.getByRole("searchbox", { name: HELP.search });
            await page.keyboard.press("Tab");
            await expect(search).toBeFocused();
            await expect.soft(search).toHaveCSS("border-color",
              theme === "light" ? "rgb(87, 90, 96)" : "rgb(168, 173, 183)", { timeout: 500 });
            await search.fill("zzzxyz");
            await expect(page.getByText(HELP.noMatch)).toBeVisible();
            await page.keyboard.press("Tab");
            await expect(page.getByRole("button", { name: HELP.all })).toBeFocused();
            await page.keyboard.press("Enter");
            await expect.soft(search).toBeFocused({ timeout: 500 });
            await expect(search).toHaveValue("");
            await page.getByRole("button", { name: HELP.review }).click();
            await page.getByText(HELP.exact, { exact: true }).click();
            const preview = page.getByLabel(HELP.preview);
            await expect(preview).toBeVisible();
            const details = await preview.textContent();
            await page.addStyleTag({ content: "html { font-size: 200% !important }" });
            await page.evaluate(() => document.fonts.ready);
            await expect(preview).toHaveText(details!);
            expect(await preview.evaluate(node => node.clientWidth)).toBeGreaterThan(0);
            expect.soft(await preview.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
            expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
            const externalLink = page.locator('main a[href^="https://"]').first();
            await externalLink.scrollIntoViewIfNeeded();
            expect.soft(await externalLink.evaluate(link => link.scrollWidth <= link.clientWidth)).toBe(true);
            await expect.soft(externalLink).toBeInViewport({ ratio: 0.99, timeout: 800 });
          }
        }
        expect(external).toEqual([]);
      });
    }
  }
}
