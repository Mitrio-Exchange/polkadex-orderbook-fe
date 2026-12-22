import { expect, test } from "@playwright/test";
import { FAUCET } from "../../src/copy/faucet";

test.use({ reducedMotion: "reduce" });
for (const [width, text] of [[320, 100], [320, 200], [320, 400], [1280, 100]]) {
  test(`test coins keyboard and destination at ${width}px and ${text}% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const calls: string[] = [];
    await page.route("**/faucet-api/**", async route => {
      const path = new URL(route.request().url()).pathname;
      calls.push(path);
      await route.fulfill({ json: path.endsWith("/register")
        ? { success: true, created: true, address: route.request().postDataJSON().address }
        : { success: true, amount: "7", asset: "USDC" } });
    });
    await page.goto(`/e2e/layout/index.html?testCoins&text=${text}`);
    const main = page.getByRole("main");
    const network = main.getByRole("combobox").first();
    const coin = main.getByRole("combobox").last();
    const address = main.getByRole("textbox");
    const action = main.getByRole("button");
    await page.evaluate(() => {
      const scroll = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (options) {
        if (typeof options === "object" && options?.behavior === "smooth") this.setAttribute("data-animated", "yes");
        scroll.call(this, options);
      };
    });
    await action.focus();
    await page.keyboard.press("Enter");
    await expect(coin).toBeFocused();
    await coin.selectOption("USDC");
    await action.press("Enter");
    await expect(address).toBeFocused();
    await expect.soft(main.locator("[data-animated]")).toHaveCount(0, { timeout: 400 });
    await address.fill("0x" + "a".repeat(40));
    await expect.soft(address).toHaveAccessibleDescription(/Sepolia/i, { timeout: 500 });
    await expect(action).toBeDisabled();
    expect(calls).toHaveLength(0);
    await address.fill("esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5");
    await page.keyboard.press("Tab");
    await expect(action).toBeFocused();
    await page.keyboard.press("Enter");
    const next = main.getByRole("link", { name: FAUCET.addToTrade });
    await expect(next).toBeVisible();
    await expect.soft(action).toBeFocused({ timeout: 500 });
    await page.keyboard.press("Tab");
    await expect.soft(next).toBeFocused({ timeout: 500 });
    expect(calls).toEqual(["/faucet-api/api/register", "/faucet-api/api/drip"]);
    for (const control of [network, coin, address, action, next]) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect.soft(box.width).toBeGreaterThanOrEqual(44);
      expect.soft(box.height).toBeGreaterThanOrEqual(44);
      expect.soft(box.x).toBeGreaterThanOrEqual(0);
      expect.soft(box.x + box.width).toBeLessThanOrEqual(width + 1);
    }
    expect.soft(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}

test("Sepolia success actions remain reachable with large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/faucet-api/**", route => route.fulfill({ json: {
    success: true, token: "USDC", amount: "1", explorerUrl: "https://example.org/transfer",
  } }));
  await page.goto("/e2e/layout/index.html?testCoins&text=200");
  const main = page.getByRole("main");
  await main.getByRole("combobox").first().selectOption("sepolia");
  await main.getByRole("combobox").last().selectOption("USDC");
  await main.getByRole("textbox").fill("0x" + "a".repeat(40));
  await main.getByRole("button").press("Enter");
  await expect(main.getByRole("status")).toContainText("1 USDC");
  const links = main.getByRole("link");
  await expect(links).toHaveCount(2);
  for (const action of await links.all()) {
    await page.keyboard.press("Tab");
    await expect(action).toBeFocused();
    const box = (await action.boundingBox())!;
    expect.soft(box.height).toBeGreaterThanOrEqual(44);
    expect.soft(box.width).toBeGreaterThanOrEqual(44);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(321);
  }
  expect.soft(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

for (const same of [true, false]) {
  test(`local faucet recipient matches the requested account: ${same}`, async ({ page }) => {
    const address = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
    const recipient = same ? "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY"
      : "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
    await page.route("**/faucet-api/**", route => route.fulfill({ json:
      route.request().url().endsWith("/register") ? { success: true, address }
        : { success: true, address: recipient, asset: "USDC", amount: "7" },
    }));
    await page.goto("/e2e/layout/index.html?testCoins");
    const main = page.getByRole("main");
    await main.getByRole("combobox").last().selectOption("USDC");
    await main.getByRole("textbox").fill(address);
    await main.getByRole("button").click();
    const next = main.getByRole("link", { name: FAUCET.addToTrade });
    if (same) await expect(next).toBeVisible();
    else {
      await expect(main.getByRole("alert")).toHaveText(FAUCET.unknown);
      await expect(next).toHaveCount(0);
    }
  });
}
