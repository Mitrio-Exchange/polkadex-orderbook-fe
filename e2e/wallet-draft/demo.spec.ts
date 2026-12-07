import { expect, test } from "@playwright/test";

test("practises with separate coins and checks a lost reply without a real wallet", async ({ page }) => {
  const sockets: string[] = [];
  const external: string[] = [];
  let walletRequests = 0;
  page.on("websocket", socket => sockets.push(socket.url()));
  page.on("request", request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== "127.0.0.1") external.push(request.url());
  });
  await page.exposeFunction("demoWalletRequested", () => { walletRequests++; });
  await page.addInitScript(() => {
    const called = () => (window as unknown as { demoWalletRequested(): void }).demoWalletRequested();
    Object.assign(window, { injectedWeb3: { fixture: { enable: called } }, ethereum: { request: called } });
    localStorage.setItem("live.fixture", "untouched");
  });
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Practice market" })).toBeVisible();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("textbox", { name: "Amount in USDT" }).fill("20");
  await button("Review").click();
  await button("Confirm in demo wallet").click();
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
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(["live.fixture"]);
});
