// The values the harness runs against: the app's own env file (the one its build read), so the
// tests and the bundle can never name different chains. E2E_* settings override for a run.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

// KEY=value lines, quotes stripped, comments and blanks skipped.
const parseEnv = (text: string): Record<string, string> =>
  Object.fromEntries(text.split("\n").flatMap((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    return m ? [[m[1], m[2].replace(/^"(.*)"$/, "$1")]] : [];
  }));

const file = [".env", ".env.example"].map((name) => resolve(repo, name)).find(existsSync);
const app = file ? parseEnv(readFileSync(file, "utf8")) : {};
const pick = (name: string, fallback?: string): string => {
  const value = process.env[`E2E_${name}`] ?? app[`VENUE_${name}`] ?? fallback;
  if (value === undefined || value === "") throw new Error(`e2e: ${name} is not set in ${file ?? "any env file"} or E2E_${name}`);
  return value;
};

export const ENV = {
  baseUrl: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5191",
  gateway: pick("GATEWAY_UPSTREAM"),
  rpc: pick("RPC_URL"),
  genesis: pick("GENESIS_HASH"),
  venueId: Number(pick("ID")),
  pallet: pick("PALLET"),
  // The account that funds the test accounts on a development chain (the testnet kit's funder).
  funder: process.env.E2E_FUNDER ?? "//Alice",
  market: process.env.E2E_MARKET ?? "native_local:7",
  quoteAsset: process.env.E2E_QUOTE_ASSET ?? "7",
  runDir: process.env.E2E_RUN_DIR ?? resolve(repo, "e2e/.run"),
};

// The development paths this harness signs with; never anyone else's.
export const ACCOUNTS = {
  direct: "//Fe1",
  sponsored: "//Fe2",
  scripted: "//Fe3",
  spare: "//Fe4",
  // Set up once, by the spec that counts what a device setup sends to the node.
  fresh: "//Fe5",
} as const;
export type Role = keyof typeof ACCOUNTS;
