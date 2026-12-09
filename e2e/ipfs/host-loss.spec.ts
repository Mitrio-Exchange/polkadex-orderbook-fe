import { expect, test } from "@playwright/test";

const alternate = "http://127.0.0.1:5199";
for (const losePrimary of [true, false]) {
  test(`surviving release works after losing ${losePrimary ? "primary" : "alternate"} origin`, async ({ page, baseURL, context }) => {
    const primary = new URL(baseURL!);
    const backup = new URL(primary.pathname, alternate);
    const [lost, survivor] = losePrimary ? [primary, backup] : [backup, primary];
    const stamp = (base: URL) => new URL("ipfs-release.json", base).href;
    const first = await context.request.get(stamp(lost));
    const second = await context.request.get(stamp(survivor));
    expect(first.ok() && second.ok()).toBe(true);
    expect(await second.body()).toEqual(await first.body());

    await page.goto(lost.href + "#/demo");
    await expect(page.getByRole("heading", { name: "Practice market" })).toBeVisible();
    await page.evaluate(() => localStorage.setItem("q4-origin-marker", "old"));
    const outside: string[] = [];
    await context.route("**/*", route => {
      if (new URL(route.request().url()).origin === survivor.origin) return route.continue();
      outside.push(route.request().url());
      return route.abort();
    });
    await page.goto(survivor.href + "#/risks");
    await expect(page.getByRole("heading", { name: "Trading risks", exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Trading risks", exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("q4-origin-marker"))).toBeNull();
    await page.goto(survivor.href + "#/demo");
    await page.getByRole("textbox", { name: /Amount in/ }).fill("10");
    await page.getByRole("button", { name: "Review", exact: true }).click();
    await page.getByRole("button", { name: "Use demo wallet" }).click();
    await expect(page.getByRole("status")).toContainText("10 USDT");
    expect(outside).toEqual([]);
  });
}
