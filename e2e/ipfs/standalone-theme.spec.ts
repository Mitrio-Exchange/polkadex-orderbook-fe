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
              await checkOffline();
            }
          } else {
            await expect(page.getByRole("searchbox", { name: HELP.search })).toBeVisible();
            expect(sockets).toBe(0);
            await checkTheme();
          }
          const home = page.getByRole("link", { name: recovery ? EXIT_RECOVERY.home : HELP.home });
          if (recovery) {
            await page.getByRole("link", { name: HELP.entry }).focus();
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
        }
        expect(external).toEqual([]);
      });
    }
  }
}
