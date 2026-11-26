// The top bar and the trade header on a phone and at large text: the view toggle's two words stand
// apart and stay on screen, the connect button too, and no page scrolls sideways (docs/UX.md 7). At
// desktop width both bars keep their one row. Signed out, so it signs nothing; it needs neither the
// accounts nor a stored key, so it also runs alone: npx playwright test --no-deps tests/75-layout.spec.ts
import { expect, test, type Locator, type Page } from "@playwright/test";

import { close, open } from "../lib/app";
import { LANDING } from "../lib/ui";
import { DAY_FIGURES } from "../../src/copy/dayFigures";
import { MARKET_SWITCH } from "../../src/copy/marketSwitch";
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
// A larger default font, as a text-size setting gives: below 1680 px the app's sizes are rem-based, so
// the bars' padding, gaps and most text grow with it. The toggle's text-[13px] and the stats'
// text-[11px] are fixed pixel sizes and do not grow, so this measures the layout, not those sizes.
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
// Until the page's width reads the same twice in a row: a route lays out again as its data arrives.
const settled = (page: Page) => {
  let last = -1;
  return expect.poll(async () => {
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    const same = width === last;
    last = width;
    return same;
  }, { timeout: 15_000, intervals: [500] }).toBe(true);
};
// The trade header once its 24-hour cells are known: the two stats, or the sentence that there are none.
// Until the tickers are read it shows neither, and the toggle sits further left than it will.
const dayKnown = (page: Page) =>
  expect(page.getByText(DAY_FIGURES.notYet).or(page.getByText("24h Volume", { exact: true })).first()).toBeVisible({ timeout: 30_000 });
// How far apart the centre lines of a bar's first and last child are: 0 on one row, where items-center
// centres every child on the bar's line, and a whole row or more once the bar wraps.
const rowSpread = (bar: Locator) => bar.evaluate((el) => {
  const [a, b] = [el.firstElementChild, el.lastElementChild].map((c) => c!.getBoundingClientRect());
  return Math.abs(a.top + a.height / 2 - (b.top + b.height / 2));
});

for (const viewport of [DESKTOP, PHONE]) {
  test(`the view toggle's two words stand apart at ${viewport.width}px`, async ({ browser }) => {
    const app = await open(browser, { roles: [], viewport });
    try {
      await app.page.goto(LANDING);
      const t = toggle(app.page);
      await expect(t.advanced).toBeVisible({ timeout: 30_000 });
      await dayKnown(app.page);
      const gap = (await words(t.advanced)).left - (await words(t.simple)).right;
      test.info().annotations.push({ type: "gap", description: `${Math.round(gap)}px` });
      // Each segment's side padding twice, 24 px at 100% text.
      expect(gap, "space between Simple and Advanced").toBeGreaterThanOrEqual(20);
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
        const connect = app.page.getByRole("button", { name: SHELL.connect, exact: true }).first();
        await expect(connect).toBeVisible({ timeout: 30_000 });
        if (route.startsWith(LANDING)) await dayKnown(app.page);
        await settled(app.page);
        await onScreen(connect, PHONE.width);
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
    const group = app.page.getByRole("group", { name: TRADE_VIEW.title });
    const market = app.page.getByRole("combobox", { name: MARKET_SWITCH.label });
    await expect(group).toBeVisible({ timeout: 30_000 });
    await dayKnown(app.page);
    // The trade header: the innermost element that holds both the market switcher and the view toggle.
    const tradeHeader = app.page.locator("div").filter({ has: group }).filter({ has: market }).last();
    const topBar = app.page.locator("header").first();
    expect(await rowSpread(topBar), "the top bar's children on one line").toBeLessThanOrEqual(1);
    expect(await rowSpread(tradeHeader), "the trade header's children on one line").toBeLessThanOrEqual(1);
    expect((await topBar.boundingBox())?.height, "the top bar").toBeCloseTo(56, 0);
    expect((await tradeHeader.boundingBox())?.height, "the trade header").toBeCloseTo(64, 0);
  } finally { await close(app, test.info()); }
});
