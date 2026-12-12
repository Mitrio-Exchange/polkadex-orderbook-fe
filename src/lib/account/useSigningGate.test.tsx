import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useSigningGate } from "./useSigningGate";

const state = vi.hoisted(() => ({ main: "wallet-a", key: "key-a", pair: { isLocked: false } as { isLocked: boolean } | undefined }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: state.main, tradeAddress: state.key } }) }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: { getPair: () => {
  // ui-keyring throws for an absent key; it does not return undefined.
  if (!state.pair) throw new Error("Unable to retrieve keypair 'key-a'");
  return state.pair;
} } }) }));
beforeEach(() => { state.main = "wallet-a"; state.key = "key-a"; state.pair = { isLocked: false }; });

it("exposes a specific local problem before the user tries to trade", async () => {
  const view = renderHook(() => useSigningGate()); const action = vi.fn();
  expect(view.result.current.issue).toBeNull();
  state.pair = undefined; view.rerender(); expect(view.result.current.issue).toBe("missingKey");
  await act(async () => { await view.result.current.run(action); }); expect(action).not.toHaveBeenCalled();
  state.key = ""; view.rerender(); expect(view.result.current.issue).toBe("chooseKey");
  state.main = ""; view.rerender(); expect(view.result.current.issue).toBe("connect");
  state.main = "wallet-a"; state.key = "key-a"; state.pair = { isLocked: false }; view.rerender();
  expect(view.result.current.issue).toBeNull();
  await act(async () => { await view.result.current.run(action); }); expect(action).toHaveBeenCalledOnce();
});
it("keeps unlock and an absent key distinct, and resumes the same unlocked key only once", async () => {
  state.pair!.isLocked = true; const view = renderHook(() => useSigningGate()); const action = vi.fn();
  expect(view.result.current.issue).toBeNull();
  await act(async () => { await view.result.current.run(action); });
  expect(view.result.current.unlockFor).toBe("key-a"); expect(action).not.toHaveBeenCalled();
  state.pair!.isLocked = false;
  await act(async () => { await view.result.current.onUnlocked(); await view.result.current.onUnlocked(); });
  expect(action).toHaveBeenCalledOnce(); expect(view.result.current.unlockFor).toBeNull();
});
it.each(["wallet", "key", "pair", "missing", "unmount"])("discards held writes after a %s change", async change => {
  state.pair!.isLocked = true; const view = renderHook(() => useSigningGate()); const action = vi.fn();
  await act(async () => { await view.result.current.run(action); });
  const late = view.result.current.onUnlocked;
  if (change === "wallet") state.main = "wallet-b";
  if (change === "key") state.key = "key-b";
  if (change === "pair") state.pair = { isLocked: false };
  if (change === "missing") state.pair = undefined;
  if (change === "unmount") view.unmount(); else view.rerender();
  await act(async () => { await late(); }); expect(action).not.toHaveBeenCalled();
});
it("dismisses an unlock without placing or retaining an action", async () => {
  state.pair!.isLocked = true; const view = renderHook(() => useSigningGate()); const action = vi.fn();
  await act(async () => { await view.result.current.run(action); });
  act(() => view.result.current.onDismiss());
  await act(async () => { await view.result.current.onUnlocked(); }); expect(action).not.toHaveBeenCalled();
});
it("an old unlock callback cannot approve or dismiss a new held action", async () => {
  state.pair!.isLocked = true; const view = renderHook(() => useSigningGate()); const first = vi.fn(), next = vi.fn();
  await act(async () => { await view.result.current.run(first); });
  const oldUnlock = view.result.current.onUnlocked, oldDismiss = view.result.current.onDismiss;
  state.main = "wallet-b"; state.key = "key-b"; state.pair = { isLocked: true }; view.rerender();
  expect(view.result.current.unlockFor).toBeNull();
  await act(async () => { await view.result.current.run(next); });
  expect(view.result.current.unlockFor).toBe("key-b"); state.pair.isLocked = false;
  await act(async () => { await oldUnlock(); oldDismiss(); });
  expect(first).not.toHaveBeenCalled(); expect(next).not.toHaveBeenCalled();
  expect(view.result.current.unlockFor).toBe("key-b");
  await act(async () => { await view.result.current.onUnlocked(); }); expect(next).toHaveBeenCalledOnce();
});
it("does not replace an already held action on a repeated click", async () => {
  state.pair!.isLocked = true; const view = renderHook(() => useSigningGate()); const first = vi.fn(), second = vi.fn();
  await act(async () => { await view.result.current.run(first); await view.result.current.run(second); });
  state.pair.isLocked = false;
  await act(async () => { await view.result.current.onUnlocked(); });
  expect(first).toHaveBeenCalledOnce(); expect(second).not.toHaveBeenCalled();
});

it("guides a connected wallet to choose a device key without starting a write", async () => {
  state.key = "";
  const view = renderHook(() => useSigningGate());
  const action = vi.fn();
  await act(async () => { await view.result.current.run(action); });
  expect(view.result.current.blocked).toMatch(/choose.*key/i);
  expect(view.result.current.blocked).not.toMatch(/reconnect|approve|trading account/i);
  expect(view.result.current.unlockFor).toBeNull();
  expect(action).not.toHaveBeenCalled();
  state.main = "";
  view.rerender();
  expect(view.result.current.blocked).toBeNull();
  await act(async () => { await view.result.current.run(action); });
  expect(view.result.current.blocked).toMatch(/connect a wallet/i);
  expect(action).not.toHaveBeenCalled();
});

it.each([true, false])("retires the missing key remedy on restore without retrying a write, locked: %s", async isLocked => {
  state.pair = undefined;
  const view = renderHook(() => useSigningGate());
  const action = vi.fn();
  await act(async () => { await view.result.current.run(action); });
  expect(view.result.current.blocked).toBeTruthy();
  state.pair = { isLocked };
  view.rerender();
  expect(view.result.current.issue).toBeNull();
  expect(view.result.current.blocked).toBeNull();
  expect(view.result.current.unlockFor).toBeNull();
  state.pair = undefined;
  view.rerender();
  expect(view.result.current.issue).toBe("missingKey");
  expect(view.result.current.blocked).toBeNull();
  expect(action).not.toHaveBeenCalled();
});

it("does not revive a prior refusal after switching wallets and back", async () => {
  state.key = "";
  const view = renderHook(() => useSigningGate());
  const action = vi.fn();
  await act(async () => { await view.result.current.run(action); });
  expect(view.result.current.blocked).toBeTruthy();
  state.main = "wallet-b";
  view.rerender();
  state.main = "wallet-a";
  view.rerender();
  expect(view.result.current.issue).toBe("chooseKey");
  expect(view.result.current.blocked).toBeNull();
  expect(action).not.toHaveBeenCalled();
});
