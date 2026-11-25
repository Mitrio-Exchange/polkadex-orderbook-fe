// The steps a person takes on the screens, by the words the screens show (src/copy and the pages).
import { expect, type Page } from "@playwright/test";

export const LANDING = "/trading/UnitVQ";
const exact = (name: string) => ({ name, exact: true });

// Connect Wallet, the test wallet, then the funding account by its name in the wallet.
export const connect = async (page: Page, account: string) => {
  await page.getByRole("button", exact("Connect Wallet")).first().click();
  await page.getByRole("button", { name: /Polkadot\.js/ }).click();
  await page.getByRole("button", { name: new RegExp(account) }).click();
  await expect(page.getByText("Select a trading account or create a new one.")).toBeVisible({ timeout: 30_000 });
};

// The device setup: limits as offered, who pays, then the wallet's signatures; done when it says so.
export const setUpDevice = async (page: Page, payer: "direct" | "sponsored") => {
  await page.getByRole("button", exact("Set up or check this device")).click();
  await expect(page.getByRole("heading", exact("Set up this device"))).toBeVisible({ timeout: 30_000 });
  await page.getByLabel(payer === "direct" ? "Pay from my wallet" : "Ask a sponsor to pay").check();
  await page.getByRole("button", exact("Review device access")).click();
  await page.getByRole("button", exact("Confirm in my wallet")).click({ timeout: 60_000 });
};

// The trading step's one usable key for this funding account: a bordered entry, not the step's
// back button, which carries the same words.
export const pickTradingAccount = async (page: Page) => {
  await page.locator("button.border:enabled", { hasText: "Trading account" }).first().click();
};
// What the order form says while no trading key of this browser is chosen.
export const NO_KEY = "Choose a trading account first.";

export const pro = async (page: Page, path = LANDING) => {
  await page.goto(path);
  const button = page.getByRole("button", exact("Pro"));
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
};

// A limit order's options as the Pro form offers them: the option values of its selects.
export type Options = { tif?: "gtc" | "ioc" | "fok"; postOnly?: boolean; expiry?: "never" | "10m" | "1h" | "1d" | "7d" };
export type Order = { side: "buy" | "sell"; type: "limit" | "market"; price?: string; amount: string; options?: Options };
// The Pro form: side, type, price for a limit, its options, amount, then its Buy or Sell button.
export const placeOrder = async (page: Page, o: Order) => {
  await page.getByRole("button", exact(o.side === "buy" ? "Buy" : "Sell")).click();
  await page.getByRole("button", exact(o.type === "limit" ? "Limit" : "Market")).click();
  if (o.type === "limit") await page.getByLabel(/^Price \(/).fill(o.price ?? "");
  if (o.options?.tif) await page.getByRole("combobox", { name: "Time in force" }).selectOption(o.options.tif);
  if (o.options?.postOnly !== undefined) await page.getByRole("checkbox", { name: "Maker only" }).setChecked(o.options.postOnly);
  if (o.options?.expiry) await page.getByRole("combobox", { name: "Expires" }).selectOption(o.options.expiry);
  await page.getByLabel(/^Amount \(/).fill(o.amount);
  await page.getByRole("button", { name: new RegExp(`^${o.side === "buy" ? "Buy" : "Sell"} \\S+$`) }).click();
};

export const openOrderRows = (page: Page) => page.locator("div.grid.grid-cols-6").filter({ has: page.getByRole("button", exact("Cancel")) });
export const toast = (page: Page, text: string | RegExp) => page.locator("[data-sonner-toast]").filter({ hasText: text });

// The transfer result's verdicts (src/copy/transferProgress.ts): any one ends the wait.
export const RESULT = /network confirmed this transfer|network refused this transfer|could not confirm what happened|trading node received your request|trading node refused/;
// A coin's row of the wallet page's asset table, as text.
export const assetRow = async (page: Page, ticker: string) => {
  const row = page.locator("div.grid").filter({ has: page.getByText(ticker, { exact: true }) }).last();
  return (await row.innerText()).replace(/\s+/g, " ");
};
// An Activity tab once its list has answered: its rows (with their export) or its empty sentence.
export const activity = async (page: Page, tab: "open" | "orders" | "trades" | "deposits" | "withdrawals") => {
  await page.goto(`/wallet/activity?tab=${tab}`);
  await expect(page.getByText(/Export CSV|^Action$|^No |could not|Could not/).first()).toBeVisible({ timeout: 30_000 });
};

