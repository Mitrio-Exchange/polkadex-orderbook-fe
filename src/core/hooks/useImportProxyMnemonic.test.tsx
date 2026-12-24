import { KeyWalletMismatch, KeyCheckUnavailable } from "@/lib/account/importedKey";
import { isLockedOut, setLockedOut } from "@/lib/account/lockedOut";
import { encodeAddress } from "@polkadot/util-crypto";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useImportProxyAccountMnemonic } from "./useImportProxyMnemonic";

const wallet = vi.hoisted(() => ({
  addFromMnemonic: vi.fn(), remove: vi.fn(), select: vi.fn(), owner: vi.fn(), completed: vi.fn(),
}));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ isReady: true, wallet }) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ onUserSelectTradingAddress: wallet.select }) }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ fundingAccount: wallet.owner }) }));
vi.mock("../helpers/getAddressFromMnemonic", () => ({ getAddressFromMnemonic: () => "key" }));

const bytes = new Uint8Array(32).fill(1);
const input = { main: encodeAddress(bytes, 42), mnemonic: "fixture", name: "fixture", password: "" };

function setup() {
  vi.clearAllMocks();
  wallet.addFromMnemonic.mockReturnValue({ pair: { address: "key" } });
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useImportProxyAccountMnemonic({ onSuccess: wallet.completed }), { wrapper }).result;
}

it.each([null, "other"])("leaves existing keys alone for an unlinked or different wallet (%s)", async owner => {
  const result = setup();
  wallet.owner.mockResolvedValueOnce(owner);
  await act(async () => { await expect(result.current.mutateAsync(input)).rejects.toThrow(KeyWalletMismatch); });
  expect(wallet.remove).not.toHaveBeenCalled();
  expect(wallet.addFromMnemonic).not.toHaveBeenCalled();
  expect(wallet.select).not.toHaveBeenCalled();
  expect(wallet.completed).not.toHaveBeenCalled();
});

it("checks ownership before writing even when the read fails", async () => {
  const result = setup();
  wallet.owner.mockRejectedValueOnce(new Error("offline"));
  await act(async () => { await expect(result.current.mutateAsync(input)).rejects.toThrow(KeyCheckUnavailable); });
  expect(wallet.addFromMnemonic).not.toHaveBeenCalled();
  expect(wallet.remove).not.toHaveBeenCalled();
  expect(wallet.completed).not.toHaveBeenCalled();
});

it("accepts another encoding of the chosen wallet and leaves success wording to the form", async () => {
  const result = setup();
  // The key was here with a lock, and the page was waiting for it. It has no lock now.
  setLockedOut(true);
  wallet.owner.mockResolvedValueOnce(encodeAddress(bytes, 88));
  await act(() => result.current.mutateAsync(input));
  expect(wallet.owner).toHaveBeenCalledWith("key");
  expect(wallet.addFromMnemonic).toHaveBeenCalledWith(input.mnemonic, input.name, input.password);
  expect(wallet.select).toHaveBeenCalledWith({ tradeAddress: "key", isNew: true });
  expect(wallet.completed.mock.calls).toEqual([[]]);
  expect(isLockedOut()).toBe(false);
});

it("keeps a selection failure distinct from a failed ownership check", async () => {
  const result = setup();
  wallet.owner.mockResolvedValueOnce(input.main);
  const failure = new Error("selection failed");
  wallet.select.mockRejectedValueOnce(failure);
  await act(async () => { await expect(result.current.mutateAsync(input)).rejects.toBe(failure); });
  expect(wallet.addFromMnemonic).toHaveBeenCalledOnce();
  expect(wallet.remove).not.toHaveBeenCalled();
  expect(wallet.completed).not.toHaveBeenCalled();
});
