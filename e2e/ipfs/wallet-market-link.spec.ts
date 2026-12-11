import { expect, test } from "@playwright/test";
import { TERMS } from "../../src/copy/terms";

test.use({ userAgent: "Mozilla/5.0 (iPhone)", viewport: { width: 320, height: 800 } });

test("copies only the selected market from a nested hash-routed release", async ({ page, context, baseURL }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("https://**/*", route => route.abort());
  await page.routeWebSocket("wss://**/*", socket => socket.close());
  await page.goto("./?note=private#/Trading/native-local%3A7?amount=123.45");
  await page.getByRole("button", { name: TERMS.connectWallet, exact: true }).first().click();
  const link = page.getByRole("link", { name: "Market link for your wallet" });
  const expected = new URL("./#/trading/native-local%3A7?view=simple", baseURL).href;
  await expect(link).toHaveAttribute("href", expected);
  await page.getByRole("button", { name: "Copy the market link" }).click();
  await expect(page.getByText("You can paste the market link now.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
});
