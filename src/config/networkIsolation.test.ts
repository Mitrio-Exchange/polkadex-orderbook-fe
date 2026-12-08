import { afterEach, expect, it, vi } from "vitest";
import { encodeAddress } from "@polkadot/util-crypto";
import { getLastUsedAccount, setLastUsedAccount } from "@/core/providers/user/profile/localstore";
import { saveSkipAdvancedReview, skipAdvancedReview } from "@/lib/trade/orderReviewPreference";
import { desktopNav, mobileNav } from "@/lib/routes/nav";
import { faucetEnabled } from "@/lib/faucet/api";

const profile = vi.hoisted(() => ({ network: "testnet", genesisHash: "0x" + "a".repeat(64), venueId: "1" }));
vi.mock("./activeNetwork", () => ({ activeNetwork: profile }));
const wallet = encodeAddress(new Uint8Array(32).fill(7));
const tuple = {mainAddress: wallet, tradeAddress: wallet};
afterEach(() => { localStorage.clear(); profile.network = "testnet"; profile.genesisHash = "0x" + "a".repeat(64); profile.venueId = "1"; });

it("does not restore an unbound account or bypass review using a legacy preference", () => {
  localStorage.setItem("PROFILE/ACTIVE_ACCOUNT", JSON.stringify(tuple));
  localStorage.setItem("orderbook.skip-advanced-review.v1", "true");
  expect(getLastUsedAccount()).toBeNull();
  expect(skipAdvancedReview()).toBe(false);
});
it.each(["genesisHash", "venueId"] as const)("isolates account and review preference by %s", key => {
  setLastUsedAccount(tuple);
  saveSkipAdvancedReview(true);
  const previous = profile[key];
  profile[key] = key === "genesisHash" ? "0x" + "b".repeat(64) : "2";
  expect(getLastUsedAccount()).toBeNull();
  expect(skipAdvancedReview()).toBe(false);
  profile[key] = previous;
  expect(getLastUsedAccount()).toEqual(tuple);
  expect(skipAdvancedReview()).toBe(true);
});
it("mainnet removes Test tokens on both navs and disables faucet requests", () => {
  profile.network = "mainnet";
  expect(faucetEnabled()).toBe(false);
  for (const items of [mobileNav(), desktopNav()]) {
    expect(items.some(item => item.to === "/faucet" || item.label === "Test tokens")).toBe(false);
  }
});

it("separates the history database by venue on the same genesis", async () => {
  const { openIndexedDbStorage } = await import("@/lib/indexer/idbStore");
  const open = vi.fn(() => { throw new Error("storage disabled in fixture"); });
  const factory = {open} as unknown as IDBFactory;
  await openIndexedDbStorage(factory);
  profile.venueId = "2";
  await openIndexedDbStorage(factory);
  expect(open.mock.calls[0]).not.toEqual(open.mock.calls[1]);
});
