import { expect, test } from "@playwright/test";
import { HELP, HELP_TOPICS } from "../../src/copy/help";

for (const theme of ["dark", "light"]) {
  for (const width of [320, 1280]) {
    test(`offline support review in ${theme} at ${width}px`, async ({ page, context, baseURL }) => {
      await page.setViewportSize({ width, height: 820 });
      const requests: string[] = [];
      const origin = new URL(baseURL!).origin;
      await page.route("**/*", route => {
        if (new URL(route.request().url()).origin === origin) return route.continue();
        requests.push("external");
        return route.abort();
      });
      await page.routeWebSocket(/.*/, socket => { requests.push("socket"); return socket.close(); });
      const copies: string[] = [];
      await page.exposeFunction("writeSupportText", (text: string) => {
        copies.push(text);
        if (copies.length === 1) throw new Error("Copy refused");
      });
      await page.addInitScript(value => {
        localStorage.setItem("nova-theme", value);
        const writeText = (window as unknown as { writeSupportText: (text: string) => Promise<void> }).writeSupportText;
        Object.defineProperty(navigator, "clipboard", { value: { writeText } });
      }, theme);
      await page.goto("./#/help?topic=permissions");
      const review = page.getByRole("button", { name: HELP.review });
      await expect(review).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await context.setOffline(true);
      page.on("request", () => requests.push("request"));
      await review.press("Enter");
      const heading = page.getByRole("heading", { name: "Support details" });
      await expect(heading).toBeFocused({ timeout: 1000 });
      await expect(heading).toBeInViewport();
      await expect.soft(page.getByRole("button", { name: HELP.copy })).toBeInViewport({ ratio: 1, timeout: 500 });
      const terms = page.getByRole("term");
      await expect(terms).toHaveText(["Help topic", "Site type", "Browser connection"]);
      await expect(page.getByRole("definition")).toHaveText([HELP_TOPICS.permissions.title, "IPFS copy", "Offline"]);
      for (const size of [100, 200]) {
        await page.evaluate(percent => document.documentElement.style.fontSize = percent + "%", size);
        const fits = await terms.evaluateAll(items => items.every(term => {
          const value = term.nextElementSibling!;
          const a = term.getBoundingClientRect();
          const b = value.getBoundingClientRect();
          return term.scrollWidth <= term.clientWidth && value.scrollWidth <= value.clientWidth &&
            Math.abs(a.left - b.left) < 1 && b.top >= a.bottom && b.top - a.bottom <= 8;
        }));
        expect.soft(fits).toBe(true);
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
      const copy = page.getByRole("button", { name: HELP.copy });
      const raw = page.getByLabel(HELP.preview);
      await expect(raw).toBeHidden();
      expect(copies).toEqual([]);
      await page.keyboard.press("Tab");
      await expect(copy).toBeFocused();
      await expect(copy).toHaveCSS("outline-width", "2px");
      await page.keyboard.press("Enter");
      await expect(page.getByText(HELP.copyFailed)).toBeVisible();
      await expect(raw).toBeVisible();
      const expected = JSON.stringify({ topic: "permissions", hosting: "ipfs", browserOnline: false }, null, 2);
      expect(copies).toEqual([expected]);
      await page.keyboard.press("Tab");
      await expect(page.locator("summary")).toBeFocused();
      await expect(page.locator("summary")).toHaveCSS("outline-width", "2px");
      await page.keyboard.press("Tab");
      await expect(raw).toBeFocused();
      await expect(raw).toHaveCSS("outline-width", "2px");
      await expect(raw).toHaveValue(expected);
      await raw.press("ControlOrMeta+a");
      expect(await raw.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(expected);
      expect(await raw.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await copy.press("Enter");
      await expect(page.getByText(HELP.copied)).toBeVisible();
      expect(copies).toEqual([expected, expected]);
      expect(requests).toEqual([]);
    });
  }
}
