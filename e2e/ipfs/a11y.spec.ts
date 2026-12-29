import { readFileSync } from "node:fs";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { compare } from "../scripts/a11y.mjs";
import { WALLET } from "../../src/lib/routes/wallet";

const known = JSON.parse(readFileSync(new URL("../a11y-known.json", import.meta.url), "utf8"));
// The real app without a wallet and with every outside service blocked, so also its waiting and failed states.
const PAGES = {
  Home: "/", Markets: "/markets", Trade: "/trading", Demo: "/demo", Swap: "/swap",
  Funds: WALLET.root, "Add funds": WALLET.deposit, "Send to wallet": WALLET.withdraw, History: WALLET.activity, "Trading keys": WALLET.accounts,
};

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const check = (page: Page) => new AxeBuilder({ page }).withTags(TAGS).analyze();

// A list without problems only means something if the check can see one.
test("the accessibility check finds a problem that is really there", async ({ page }) => {
  await page.goto("./#/demo");
  await expect(page.locator("main")).toBeVisible();
  await page.evaluate(() => {
    const bad = document.createElement("div");
    bad.innerHTML = '<button></button><input type="text"><p style="color: rgb(60, 60, 60); background: rgb(50, 50, 50)">Hard to read</p>';
    document.querySelector("main")!.append(bad);
  });
  const { violations } = await check(page);
  expect(violations.map(({ id }) => id)).toEqual(expect.arrayContaining(["button-name", "color-contrast", "label"]));
});

test("main pages have no new accessibility problem at phone and desktop width", async ({ page }) => {
  test.setTimeout(180_000);
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.emulateMedia({ reducedMotion: "reduce" });
  const found: Record<string, Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"]> = {};
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [name, path] of Object.entries(PAGES)) {
      await page.goto(`./#${path}`);
      // The part after # does not load a page by itself.
      await page.reload();
      await expect(page.locator("main")).toBeVisible();
      // Let the first reads fail, so the page shows what a person would then see.
      await page.waitForTimeout(1000);
      // The page itself is there, not an empty frame around it.
      await expect(page.locator("main")).toContainText(/\w{3}[\s\S]*\w{3}/);
      const { violations, passes } = await check(page);
      expect(passes.length, `rules that found something to check on ${name}`).toBeGreaterThan(5);
      found[`${name} ${width}`] = violations;
    }
  }
  const { fail, lines, next } = compare(found, known);
  for (const line of lines) console.log(line);
  if (!known.recorded) console.log(`The list for e2e/a11y-known.json:\n${JSON.stringify(next)}`);
  expect(fail).toEqual([]);
});
