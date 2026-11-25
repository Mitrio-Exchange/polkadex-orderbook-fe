// The top bar and the trade header on a phone and at large text: the view toggle's two words stand
// apart and stay on screen, the connect button too, and no page scrolls sideways (docs/UX.md 7). At
// desktop width both bars keep their one row. Signed out, so it signs nothing; it needs neither the
// accounts nor a stored key, so it also runs alone: npx playwright test --no-deps tests/75-layout.spec.ts
import { expect, test, type Locator, type Page } from "@playwright/test";

import { close, open } from "../lib/app";
import { LANDING } from "../lib/ui";
import { SHELL } from "../../src/copy/shell";
import { TERMS } from "../../src/copy/terms";
import { TRADE_VIEW } from "../../src/copy/tradeView";

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const ROUTES = ["/markets", LANDING, `${LANDING}?view=simple`, "/wallet", "/wallet/transfer", "/swap"];

const toggle = (page: Page) => ({
  simple: page.getByRole("button", { name: TERMS.simple, exact: true }),
  advanced: page.getByRole("button", { name: TERMS.advanced, exact: true }),
});
// Below 1680 px the app's sizes are rem-based, so a larger default font is what a text-size setting does.
const textAt = (app: Awaited<ReturnType<typeof open>>, pct: number) =>
  app.context.addInitScript((px: number) => {
    const add = () => { const s = document.createElement("style"); s.textContent = `html { font-size: ${px}px !important; }`; document.head.append(s); };
    if (document.head) add(); else document.addEventListener("DOMContentLoaded", add);
  }, (16 * pct) / 100);
// The box of the words inside an element, not of the element.
const words = (l: Locator) => l.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { left: b.left, right: b.right }; });
const onScreen = async (l: Locator, width: number) => {
  const b = await l.boundingBox();
  expect(b, "laid out").not.toBeNull();
  expect(b!.x, "left edge").toBeGreaterThanOrEqual(0);
  expect(b!.x + b!.width, "right edge").toBeLessThanOrEqual(width);
};

for (const viewport of [DESKTOP, PHONE]) {
  test(`the view toggle's two words stand apart at ${viewport.width}px`, async ({ browser }) => {
    const app = await open(browser, { roles: [], viewport });
    try {
      await app.page.goto(LANDING);
      const t = toggle(app.page);
      await expect(t.advanced).toBeVisible({ timeout: 30_000 });
      const gap = (await words(t.advanced)).left - (await words(t.simple)).right;
      test.info().annotations.push({ type: "gap", description: `${Math.round(gap)}px` });
      expect(gap, "space between Simple and Advanced").toBeGreaterThanOrEqual(12);
    } finally { await close(app, test.info()); }
  });
}

for (const pct of [100, 150, 200]) {
  test(`at 390px with text at ${pct}%, the view toggle and the connect button are on screen and no page scrolls sideways`, async ({ browser }) => {
    test.setTimeout(4 * 60_000);
    const app = await open(browser, { roles: [], viewport: PHONE });
    await textAt(app, pct);
    const wide: string[] = [];
    try {
      for (const route of ROUTES) {
        await app.page.goto(route);
        await expect(app.page.getByRole("button", { name: SHELL.connect, exact: true }).first()).toBeVisible({ timeout: 30_000 });
        await app.page.waitForTimeout(3000);
        await onScreen(app.page.getByRole("button", { name: SHELL.connect, exact: true }).first(), PHONE.width);
        if (route.startsWith(LANDING)) for (const button of Object.values(toggle(app.page))) await onScreen(button, PHONE.width);
        const sideways = await app.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (sideways > 1) wide.push(`${route} +${sideways}px`);
      }
      test.info().annotations.push({ type: "sideways scroll", description: wide.join(", ") || "none" });
      expect(wide, "routes that scroll sideways").toEqual([]);
    } finally { await close(app, test.info()); }
  });
}

test("at desktop width the top bar and the trade header keep their one row", async ({ browser }) => {
  const app = await open(browser, { roles: [], viewport: DESKTOP });
  try {
    await app.page.goto(LANDING);
    const bar = app.page.locator("fieldset", { has: toggle(app.page).simple });
    await expect(bar).toHaveAttribute("aria-label", TRADE_VIEW.title, { timeout: 30_000 });
    expect((await app.page.locator("header").first().boundingBox())?.height, "the top bar").toBeCloseTo(56, 0);
    expect((await bar.locator("xpath=..").boundingBox())?.height, "the trade header").toBeCloseTo(64, 0);
  } finally { await close(app, test.info()); }
});
