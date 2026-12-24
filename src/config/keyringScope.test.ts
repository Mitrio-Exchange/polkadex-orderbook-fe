import { beforeEach, expect, it, vi } from "vitest";
import { BrowserStore } from "@polkadot/ui-keyring/stores/Browser";
import type { KeyringJson } from "@polkadot/ui-keyring/types";
import { networkKeyringStore } from "./keyringScope";

vi.mock("@aksumite/react-providers", () => ({LocalAccountsContext: {}}));

const legacy = {genesisHash: "0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7", venueId: "0"};
const main = {genesisHash: "0x" + "a".repeat(64), venueId: "0"};
const entry = {address: "encrypted-fixture"} as KeyringJson;
beforeEach(() => localStorage.clear());
it("keeps existing private-testnet keys accessible only at their original venue", () => {
  const base = new BrowserStore();
  base.set("account:old", entry);
  for (const [scope, visible] of [[legacy, true], [main, false], [{...legacy, venueId: "2"}, false]] as const) {
    const found: string[] = [];
    networkKeyringStore(base, scope).all(key => found.push(key));
    expect(found.includes("account:old")).toBe(visible);
  }
});
it("opens, enumerates and deletes only the chosen venue's encrypted keys", () => {
  const base = new BrowserStore();
  const one = networkKeyringStore(base, main);
  const two = networkKeyringStore(base, {...main, venueId: "1"});
  one.set("account:new", entry);
  two.remove("account:new");
  two.get("account:new", value => expect(value).toBeUndefined());
  one.get("account:new", value => expect(value).toEqual(entry));
  const found: string[] = [];
  one.all(key => found.push(key));
  expect(found).toEqual(["account:new"]);
  one.remove("account:new");
  one.get("account:new", value => expect(value).toBeUndefined());
});

it("initializes the browser wallet with the selected genesis, address prefix and no development accounts", async () => {
  const { NetworkWallet } = await import("@/providers/NetworkAccounts");
  const wallet = new NetworkWallet({...main, network: "testnet", ss58: 88});
  const init = vi.spyOn(wallet._keyring, "loadAll").mockImplementation(() => {});
  await Promise.all([wallet.init(), wallet.init()]);
  expect(wallet.isReady()).toBe(true);
  expect(init).toHaveBeenCalledTimes(1);
  expect(init).toHaveBeenCalledWith(expect.objectContaining({genesisHash: main.genesisHash, ss58Format: 88, isDevelopment: false, store: expect.any(Object)}));
});

it("removes the keyring library's built-in signers from a mainnet wallet", async () => {
  const { NetworkWallet } = await import("@/providers/NetworkAccounts");
  const wallet = new NetworkWallet({...main, network: "mainnet", ss58: 88});
  await wallet.init();
  expect(wallet._keyring.keyring.getPairs().filter(pair => pair.meta.isTesting)).toHaveLength(0);
});

it("listens once for a lock changed in another tab, over this venue's keys", async () => {
  const listen = vi.spyOn(window, "addEventListener");
  const { NetworkWallet } = await import("@/providers/NetworkAccounts");
  const wallet = new NetworkWallet({...main, network: "testnet", ss58: 88});
  vi.spyOn(wallet._keyring, "loadAll").mockImplementation(() => {});
  await Promise.all([wallet.init(), wallet.init()]);
  expect(listen.mock.calls.filter(([name]) => name === "storage")).toHaveLength(1);
  listen.mockRestore();
});
