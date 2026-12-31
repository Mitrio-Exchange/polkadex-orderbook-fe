import { expect, test } from "@playwright/test";
import { LEGAL_COPY } from "../../src/copy/legal";
import { LEGAL_DOCS } from "../../src/config/legal";

for (const width of [320, 1280]) {
  for (const theme of ["light", "dark"]) {
    test(`standalone Legal theme on direct visits and keyboard navigation at ${width}px in ${theme}`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const origin = new URL(baseURL!).origin;
      const unexpected: string[] = [];
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin === origin) return route.continue();
        unexpected.push(url.hostname);
        return route.abort();
      });
      await page.routeWebSocket(/.*/, socket => {
        unexpected.push("socket");
        return socket.close();
      });
      await page.exposeFunction("unexpectedRequest", (kind: string) => unexpected.push(kind));
      await page.addInitScript(saved => {
        if (location.protocol !== "http:") return;
        const report = (window as unknown as { unexpectedRequest(kind: string): void }).unexpectedRequest;
        Object.assign(window, { injectedWeb3: { fixture: { enable: () => report("wallet") } } });
        localStorage.setItem("nova-theme", saved);
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === "nova-theme") report("theme write");
          set.call(this, key, value);
        };
        const first = new MutationObserver(() => {
          if (!document.querySelector("h1, [role=status]")) return;
          first.disconnect();
          document.documentElement.dataset.firstTheme = document.documentElement.dataset.theme ?? "unset";
        });
        first.observe(document, { childList: true, subtree: true });
      }, theme);

      const check = async (title: string) => {
        await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
        await expect.soft(page.locator("html")).toHaveAttribute("data-first-theme", theme, { timeout: 500 });
        await expect.soft(page.locator("body")).toHaveCSS("background-color",
          theme === "light" ? "rgb(244, 245, 247)" : "rgb(6, 7, 10)", { timeout: 500 });
        expect(await page.evaluate(() => localStorage.getItem("nova-theme"))).toBe(theme);
        expect(unexpected).toEqual([]);
      };
      await page.goto("./#/legal");
      await check(LEGAL_COPY.title);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: LEGAL_DOCS.terms.title })).toBeFocused();
      await page.keyboard.press("Enter");
      await check(LEGAL_DOCS.terms.title);
      for (const key of ["terms", "risks", "privacy"] as const) {
        const title = LEGAL_DOCS[key].title;
        if (key !== "terms") {
          await page.getByRole("link", { name: title, exact: true }).press("Enter");
          await check(title);
        }
        await page.reload();
        await check(title);
      }
    });
  }
}
