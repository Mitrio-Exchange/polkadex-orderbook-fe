// A browser context per user: the test wallet injected, what the page logs and every failed request
// recorded, and the browser's storage kept between specs so a trading key made by the app in one
// spec is the same key in the next.
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Browser, BrowserContext, Page, TestInfo } from "@playwright/test";

import { ENV, type Role } from "./env";
import { installWallet, type Wallet } from "./wallet";

export type Diagnostic = { kind: "console" | "pageerror" | "requestfailed" | "http"; text: string; url?: string; at: number };
export type App = { context: BrowserContext; page: Page; wallet: Wallet; diag: Diagnostic[] };

const state = (name: string) => resolve(ENV.runDir, "state", `${name}.json`);
export const hasStorage = (name: string) => existsSync(state(name));
export const saveStorage = async (app: App, name: string) => {
  mkdirSync(resolve(ENV.runDir, "state"), { recursive: true });
  await app.context.storageState({ path: state(name) });
};

// What the page says went wrong: console errors and warnings, uncaught errors, failed requests.
export const watch = (page: Page, diag: Diagnostic[]) => {
  const add = (kind: Diagnostic["kind"], text: string, url?: string) => diag.push({ kind, text: text.slice(0, 500), url, at: Date.now() });
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") add("console", `${m.type()}: ${m.text()}`, m.location().url); });
  page.on("pageerror", (e) => add("pageerror", e.message));
  page.on("requestfailed", (r) => add("requestfailed", `${r.method()} ${r.failure()?.errorText ?? ""}`, r.url()));
  page.on("response", (r) => { if (r.status() >= 400) add("http", `${r.request().method()} ${r.status()}`, r.url()); });
};

export const open = async (browser: Browser, o: { roles: Role[]; storage?: string; viewport?: { width: number; height: number } }): Promise<App> => {
  const context = await browser.newContext({
    baseURL: ENV.baseUrl,
    viewport: o.viewport ?? { width: 1440, height: 900 },
    storageState: o.storage && hasStorage(o.storage) ? state(o.storage) : undefined,
  });
  const wallet = await installWallet(context, o.roles);
  const diag: Diagnostic[] = [];
  const page = await context.newPage();
  watch(page, diag);
  return { context, page, wallet, diag };
};

// Attaches the diagnostics to the test and appends them to the run's log, then closes the context.
export const close = async (app: App, info: TestInfo) => {
  const lines = app.diag.map((d) => JSON.stringify({ test: info.title, ...d }));
  await info.attach("diagnostics.json", { body: JSON.stringify(app.diag, null, 2), contentType: "application/json" });
  mkdirSync(ENV.runDir, { recursive: true });
  if (lines.length) appendFileSync(resolve(ENV.runDir, "diagnostics.jsonl"), `${lines.join("\n")}\n`);
  await app.context.close();
};

// The visible text of the page, for a test's record of what a screen said.
export const said = async (page: Page, info: TestInfo, label: string) => {
  const text = await page.locator("body").innerText().catch(() => "");
  await info.attach(`${label}.txt`, { body: text, contentType: "text/plain" });
  await info.attach(`${label}.png`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  return text;
};
