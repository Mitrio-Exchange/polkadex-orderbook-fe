import { encodeAddress } from "@polkadot/util-crypto";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useImportProxyAccount, type ImportFromFile } from "./useImportProxyAccount";

const wallet = vi.hoisted(() => ({ import: vi.fn(), select: vi.fn() }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet }) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ onUserSelectTradingAddress: wallet.select }) }));

const input: ImportFromFile = {
  file: { address: "fixture", encoded: "fixture", encoding: { content: [], type: [], version: "3" },
    meta: { name: "fixture", whenCreated: 0 } },
  password: "",
};
function setup(onSuccess: () => void, linkedAddresses: string[] = ["restored"]) {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useImportProxyAccount({ onSuccess, linkedAddresses }), { wrapper }).result;
}

it("signals completion without sending a second restore message to the page", async () => {
  const completed = vi.fn();
  const result = setup(completed);
  wallet.import.mockReturnValueOnce({ address: "restored" });
  await act(() => result.current.mutateAsync(input));
  expect(wallet.import).toHaveBeenCalledWith(input.file, input.password);
  expect(wallet.select).toHaveBeenCalledWith({ tradeAddress: "restored", isNew: true });
  expect(completed.mock.calls).toEqual([[]]);
});

it("returns the wallet error to the form without logging its private details", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const completed = vi.fn();
  try {
    const result = setup(completed);
    const error = new Error("unexpected wallet detail");
    wallet.import.mockImplementationOnce(() => { throw error; });
    await act(async () => { await expect(result.current.mutateAsync(input)).rejects.toBe(error); });
    expect(completed).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalledWith("Error", error);
  } finally {
    log.mockRestore();
  }
});

it.each([{ known: [] }, { known: ["another-key"] }])("completes local restore without selecting an unconfirmed key ($known)", async ({ known }) => {
  wallet.select.mockClear();
  const completed = vi.fn();
  const result = setup(completed, known);
  wallet.import.mockReturnValueOnce({ address: "restored" });
  await act(() => result.current.mutateAsync(input));
  expect(wallet.import).toHaveBeenCalledWith(input.file, input.password);
  expect(wallet.select).not.toHaveBeenCalled();
  expect(completed).toHaveBeenCalledOnce();
});

it("keeps selection for the same confirmed key in a different address format", async () => {
  wallet.select.mockClear();
  const key = new Uint8Array(32).fill(1);
  const restored = encodeAddress(key, 88);
  const result = setup(vi.fn(), [encodeAddress(key, 42)]);
  wallet.import.mockReturnValueOnce({ address: restored });
  await act(() => result.current.mutateAsync(input));
  expect(wallet.select).toHaveBeenCalledWith({ tradeAddress: restored, isNew: true });
});
