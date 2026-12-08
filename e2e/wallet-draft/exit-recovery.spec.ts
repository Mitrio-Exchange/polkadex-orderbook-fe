import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const vector = JSON.parse(readFileSync(new URL("../../src/venue/fixtures/exit-proof-vectors.json", import.meta.url), "utf8"));

test("recovers from a saved ledger with trading offline and waits for the finalized payment", async ({ page, baseURL }) => {
  const account = vector.exits[0].account;
  const external: string[] = [];
  const sockets: string[] = [];
  let prompts = 0;
  await page.route("**/*", route => {
    if (new URL(route.request().url()).origin === new URL(baseURL!).origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.routeWebSocket(/.*/, socket => { sockets.push(socket.url()); socket.close(); });
  await page.exposeFunction("recoveryPrompt", () => { prompts++; });
  await page.addInitScript(address => {
    Object.assign(window, { injectedWeb3: { fixture: { enable: async () => ({
      accounts: { get: async () => [{ address }] },
      signer: { signPayload: () => (window as unknown as {recoveryPrompt(): Promise<void>}).recoveryPrompt() },
    }) } } });
  }, account);
  await page.goto("/exit");
  await page.getByRole("textbox", { name: "Wallet address" }).fill(account, {timeout: 8000});
  await page.getByLabel("Balance file (optional)").setInputFiles({
    name: "ledger.scale", mimeType: "application/octet-stream", buffer: Buffer.from(vector.ledger_scale.slice(2), "hex"),
  });
  await page.getByRole("button", { name: "Find my coins" }).click();
  await page.getByRole("button", { name: "Review native" }).click();
  await expect(page.getByText(account, {exact: true})).toBeVisible();
  await expect(page.getByText("935070", {exact: true})).toBeVisible();
  expect(prompts).toBe(0);
  await page.getByLabel("Wallet to use").selectOption("fixture");
  await page.getByRole("button", {name:"Confirm in my wallet"}).click();
  await page.waitForFunction(() => document.documentElement.dataset.fixtureIncluded === "true");
  expect(prompts).toBe(1);
  await expect(page.getByText(/Coins paid/)).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("fixture-finalized")));
  await expect(page.getByText(/Coins paid 935070/)).toBeVisible();
  expect(external).toEqual([]);
  expect(sockets).toEqual([]);
});
