// The steps a person takes on the screens, by the words the screens show (the copy decks in
// lib/words.ts, and the pages for words no deck holds).
import { expect, type Page } from "@playwright/test";

import { DEVICE_SETUP, SETUP_REVIEW, TERMS, TRANSFER_PROGRESS, anyOf } from "./words";

export const LANDING = "/trading/UnitVQ";
const exact = (name: string) => ({ name, exact: true });

// The header's connect button. connect() clicks it, so a check that it is gone looks for a button that exists.
export const connectButton = (page: Page) => page.getByRole("button", exact(TERMS.connectWallet));

// Connect wallet, the test wallet, then the funding account by its name in the wallet. What opens
// next depends on the account (sprint 4): the key chooser when a key for it is known here or
// elsewhere, else the one setup screen.
export const connect = async (page: Page, account: string) => {
  await connectButton(page).first().click();
  await page.getByRole("button", { name: /Polkadot\.js/ }).click();
  await page.getByRole("button", { name: new RegExp(account) }).click();
  const chooser = page.getByText(SETUP_REVIEW.chooseIntro);
  const setup = page.getByRole("heading", exact(SETUP_REVIEW.title));
  await expect(chooser.or(setup).first()).toBeVisible({ timeout: 30_000 });
};

// The device setup: the chooser's start button if the chooser is open, else the one setup screen
// is already there. Who pays is chosen under Change limits, then the review again and its one
// button, Confirm in wallet; done when it says so.
export const setUpDevice = async (page: Page, payer: "direct" | "sponsored") => {
  const start = page.getByRole("button", exact(DEVICE_SETUP.start));
  if (await start.isVisible()) await start.click();
  await expect(page.getByRole("heading", exact(SETUP_REVIEW.title))).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", exact(SETUP_REVIEW.changeLimits)).click({ timeout: 60_000 });
  await page.getByLabel(payer === "direct" ? DEVICE_SETUP.direct : DEVICE_SETUP.sponsored).check();
  await page.getByRole("button", exact(DEVICE_SETUP.review)).click();
  await page.getByRole("button", exact(SETUP_REVIEW.confirm)).click({ timeout: 60_000 });
};

// The trading step's one usable key for this funding account: a bordered entry, not the step's
// back button, which carries the same words.
export const pickTradingAccount = async (page: Page) => {
  await page.locator("button.border:enabled", { hasText: "Trading account" }).first().click();
};
// What the order form says while no trading key of this browser is chosen.
export const NO_KEY = "Choose a trading account first.";

export const advanced = async (page: Page, path = LANDING) => {
  await page.goto(path);
  const button = page.getByRole("button", exact(TERMS.advanced));
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
};

// A limit order's options as the Advanced form offers them: the option values of its selects.
export type Options = { tif?: "gtc" | "ioc" | "fok"; postOnly?: boolean; expiry?: "never" | "10m" | "1h" | "1d" | "7d" };
export type Order = { side: "buy" | "sell"; type: "limit" | "market"; price?: string; amount: string; options?: Options };
// The Advanced form: side, type, price for a limit, its options, amount, then its Buy or Sell button.
export const placeOrder = async (page: Page, o: Order) => {
  await page.getByRole("button", exact(o.side === "buy" ? "Buy" : "Sell")).click();
  await page.getByRole("button", exact(o.type === "limit" ? "Limit" : "Market")).click();
  if (o.type === "limit") await page.getByLabel(/^Price \(/).fill(o.price ?? "");
  if (o.options?.tif) await page.getByRole("combobox", { name: "Time in force" }).selectOption(o.options.tif);
  if (o.options?.postOnly !== undefined) await page.getByRole("checkbox", { name: "Post only" }).setChecked(o.options.postOnly);
  if (o.options?.expiry) await page.getByRole("combobox", { name: "Expires" }).selectOption(o.options.expiry);
  await page.getByLabel(/^Amount \(/).fill(o.amount);
  await page.getByRole("button", { name: new RegExp(`^${o.side === "buy" ? "Buy" : "Sell"} \\S+$`) }).click();
  await page.getByRole("dialog", { name: "Check your order" }).getByRole("button", { name: "Place order" }).click();
};

export const openOrderRows = (page: Page) => page.locator("div.grid.grid-cols-6").filter({ has: page.getByRole("button", exact("Cancel")) });
export const toast = (page: Page, text: string | RegExp) => page.locator("[data-sonner-toast]").filter({ hasText: text });

// The transfer result's verdicts: any one ends the wait.
const T = TRANSFER_PROGRESS;
export const RESULT = anyOf(T.finalized, T.failed, T.unknown, T.requested, T.refused);
// A coin's row of the wallet page's asset table, as text.
export const assetRow = async (page: Page, ticker: string) => {
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: ticker, exact: true }) });
  return (await row.innerText()).replace(/\s+/g, " ");
};
// An Activity tab once its list has answered: its rows (with their export) or its empty sentence.
export const activity = async (page: Page, tab: "open" | "orders" | "trades" | "deposits" | "withdrawals") => {
  await page.goto(`/wallet/activity?tab=${tab}`);
  await expect(page.getByText(/Export CSV|^Action$|^No |could not|Could not/).first()).toBeVisible({ timeout: 30_000 });
};
