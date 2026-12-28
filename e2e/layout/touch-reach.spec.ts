import { expect, test, type Page } from "@playwright/test";
import { TERMINAL } from "../../src/copy/terminal";
import { TERMS } from "../../src/copy/terms";

/**
 * Every control that stands on its own, measured on the shipping pages (#89). A link inside a
 * sentence is left out: it takes the height of its line. A checkbox or a radio is measured with
 * the label around it, because a tap on the label works it.
 */
function small(page: Page, least: number) {
  return page.evaluate(least => {
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("a[href], button, summary, select, input, textarea")) {
      if (el.matches("a") && el.closest("p")) continue;
      const box = el.matches("[type=checkbox], [type=radio]") ? el.closest("label") ?? el : el;
      const { width, height } = box.getBoundingClientRect();
      if (width <= 1 || height <= 1 || !el.checkVisibility({ visibilityProperty: true })) continue;
      // Half a pixel, because a browser rounds a line of text.
      if (width < least - 0.5 || height < least - 0.5) {
        found.push(`${el.tagName} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(width)}x${Math.round(height)}`);
      }
    }
    return found;
  }, least);
}

const PAGES: [name: string, query: string, sure: string][] = [
  ["Funds", "connected&funds", "Take coins out directly"],
  ["Help", "help", "Back to Home"],
  ["Help, one answer", "help=funds", "Show all topics"],
  ["Markets", "marketsList", "LONGASSETNAME"],
  ["Trade", "connected", "Each view keeps its own draft"],
  ["Add funds", "connected&addFunds", "5AAAA"],
  ["The Advanced view", "advancedWaiting&connected", TERMINAL.recentTrades],
  ["Waiting trades", "waitingOutcome", "Check past order"],
];

async function open(page: Page, query: string, sure: string) {
  await page.goto(`/e2e/layout/index.html?${query}`);
  if (query.startsWith("advanced")) await page.getByRole("main").getByRole("button", { name: TERMS.advanced, exact: true }).click();
  await expect(page.getByText(sure).filter({ visible: true }).first()).toBeVisible();
}

test.describe("with a finger", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 900 } });
  for (const [name, query, sure] of PAGES) {
    test(`${name} has no control under 44 pixels`, async ({ page }) => {
      await open(page, query, sure);
      expect(await small(page, 44)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    });
  }
});

test.describe("with a mouse", () => {
  test.use({ hasTouch: false, viewport: { width: 1280, height: 900 } });
  for (const [name, query, sure] of PAGES) {
    test(`${name} has no link under 24 pixels`, async ({ page }) => {
      await open(page, query, sure);
      expect((await small(page, 24)).filter(found => found.startsWith("A "))).toEqual([]);
    });
  }
});

for (const [hasTouch, width] of [[true, 320], [false, 1280]] as const) {
  test(`the link above the Funds buttons keeps its distance at ${width}px`, async ({ browser }) => {
    const page = await browser.newPage({ hasTouch, viewport: { width, height: 900 } });
    await page.goto("/e2e/layout/index.html?connected&funds");
    const [link, button] = await Promise.all(["Take coins out directly", "Send to wallet"]
      .map(name => page.getByRole("link", { name }).boundingBox()));
    expect(button!.y - link!.y - link!.height).toBeGreaterThanOrEqual(8);
    await page.close();
  });
}

test("the Add funds choices are as wide as the page around them", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/e2e/layout/index.html?connected&addFunds");
  const cards = page.getByRole("main").getByRole("link").filter({ has: page.locator("div") });
  await expect(cards).toHaveCount(2);
  for (const card of await cards.all()) {
    const [inner, column] = await card.evaluate(el => [el.firstElementChild!, el.parentElement!].map(box => box.clientWidth));
    expect(column - inner).toBeLessThanOrEqual(2);
  }
});

test("a link inside a sentence stays in its line", async ({ page }) => {
  await page.goto("/e2e/layout/index.html?help");
  await expect(page.getByText("Back to Home")).toBeVisible();
  const display = await page.evaluate(() => {
    const line = document.createElement("p");
    line.innerHTML = 'Read <a href="#x">this page</a> first.';
    document.querySelector("main")!.append(line);
    return getComputedStyle(line.querySelector("a")!).display;
  });
  expect(display).toBe("inline");
});
