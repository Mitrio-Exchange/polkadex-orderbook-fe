import { expect, test } from "@playwright/test";
import { LEGAL_DOCS } from "../../src/config/legal";

test.use({ hasTouch: true, reducedMotion: "reduce" });

for (const theme of ["light", "dark"]) {
  for (const width of [320, 1280]) {
    test(`Hosted Legal navigation starts each document in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.addInitScript(saved => localStorage.setItem("nova-theme", saved), theme);
      await page.goto("/e2e/layout/index.html?legal");
      const heading = (title: string) => page.getByRole("heading", { level: 1, name: title, exact: true });
      const link = (title: string) => page.getByRole("link", { name: title, exact: true });
      await expect(heading(LEGAL_DOCS.terms.title)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const size of [100, 200, 400]) {
        await page.evaluate(percent => document.documentElement.style.setProperty("font-size", percent + "%", "important"), size);
        await link("Search sanctions lists").focus();
        await page.keyboard.press("Tab");
        await expect(link(LEGAL_DOCS.privacy.title)).toBeFocused();
        await page.keyboard.press("Enter");
        for (const key of ["privacy", "terms"] as const) {
          const title = LEGAL_DOCS[key].title;
          if (key === "terms") await link(title).tap();
          await expect(page).toHaveURL(new RegExp("/" + key + "$"));
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
          const target = heading(title);
          await expect(target).toBeVisible();
          const view = await target.evaluate(el => {
            const box = el.getBoundingClientRect();
            return {
              focused: el === document.activeElement,
              visible: box.top >= 4 && box.bottom <= innerHeight - 4,
              fits: document.documentElement.scrollWidth <= innerWidth + 1,
            };
          });
          expect.soft(view, title + " at " + size).toEqual({ focused: true, visible: true, fits: true });
        }
      }
    });
  }
}
