import { expect, test } from "@playwright/test";

test("practises with separate coins and checks a lost reply without a real wallet", async ({ page }) => {
  const sockets: string[] = [];
  const external: string[] = [];
  let walletRequests = 0;
  page.on("websocket", socket => sockets.push(socket.url()));
  page.on("request", request => {
    // The app stylesheet can load fonts. Wallet or venue traffic would be
    // a data request, a script, a document navigation or a socket.
    if (["fetch", "xhr", "script", "document"].includes(request.resourceType()) &&
        /^https?:/.test(request.url()) && new URL(request.url()).hostname !== "127.0.0.1") {
      external.push(request.url());
    }
  });
  await page.exposeFunction("demoWalletRequested", () => { walletRequests++; });
  await page.addInitScript(() => {
    const called = () => (window as unknown as { demoWalletRequested(): void }).demoWalletRequested();
    Object.assign(window, { injectedWeb3: { fixture: { enable: called } }, ethereum: { request: called } });
    localStorage.setItem("live.fixture", "untouched");
  });
  await page.route("https://fonts.**/*", route => route.abort());
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Practice market" })).toBeVisible();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("textbox", { name: "Amount in USDT" }).fill("20");
  await button("Review").click();
  await button("Use demo wallet").click();
  await button("Buy").click();
  await page.getByText("Practice settings", { exact: true }).click();
  await page.getByLabel("Practice result").selectOption("lost");
  await page.getByRole("textbox", { name: "Amount in USDT" }).fill("12");
  await button("Review").click();
  await button("Place practice trade").click();
  await expect(page.getByRole("status")).toContainText("reply");
  await page.reload();
  await button("Check demo history").click();
  await expect(page.getByRole("status")).toContainText("6 PDEX");
  await expect(page.getByText("Demo mode", { exact: true })).toBeVisible();
  expect(walletRequests).toBe(0);
  expect(sockets).toEqual([]);
  expect(external).toEqual([]);
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ "live.fixture": "untouched" });
});

test("enters practice from Markets and completes all four money tasks on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/markets");
  await page.getByRole("link", { name: "Try demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const run = async (action: string, amount: string, transfer: boolean) => {
    await button(action).click();
    await page.getByRole("textbox", { name: /Amount in/ }).fill(amount);
    await button("Review").click();
    await expect(page.getByText("Demo mode", { exact: true })).toBeVisible();
    await button(transfer ? "Use demo wallet" : "Place practice trade").click();
  };
  await run("Add funds", "20", true);
  await run("Buy", "12", false);
  await run("Sell", "2", false);
  await run("Send to wallet", "1", true);
  await expect(page.getByRole("row", { name: /^PDEX/ }).getByRole("cell")).toHaveText(["3", "0", "21", "24"]);
  await expect(page.getByRole("row", { name: /^USDT/ }).getByRole("cell")).toHaveText(["12", "0", "80", "92"]);
  await page.getByRole("link", { name: "Leave demo" }).click();
  await expect(page.getByRole("heading", { name: "Markets", exact: true })).toBeVisible();
});
