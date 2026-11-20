import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { useWithdraw } from "./useWithdraw";

/*
 * Send to wallet's button says "Confirm in wallet" (sprint 2). That is true only
 * because the request is signed by the WALLET (walletKey with the main
 * address's signer), never by this device's trading key. This test pins it.
 */

const mock = vi.hoisted(() => ({
  withdraw: vi.fn(),
  walletKey: vi.fn(),
  getSigner: vi.fn(),
  trader: { main: "5Main", proxy: "5Device" },
}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Device" }, getSigner: mock.getSigner }),
}));
vi.mock("./venueQueries", () => ({ useTrader: () => mock.trader, refreshFunds: () => Promise.resolve() }));
vi.mock("../utils/orderbookService/venue/service", () => ({
  walletKey: mock.walletKey,
  venueService: () => ({ account: () => ({ withdraw: mock.withdraw }) }),
}));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => {
  client = new QueryClient();
  mock.getSigner.mockReset().mockReturnValue("wallet-signer");
  mock.walletKey.mockReset().mockReturnValue({ address: "5Main", sign: vi.fn() });
  mock.withdraw.mockReset().mockResolvedValue({ logged: true, rejected: false, seq: 7 });
});

it("signs a send to the wallet with the wallet's key, not this device's", async () => {
  const { result } = renderHook(() => useWithdraw(), { wrapper });
  let outcome: unknown;
  await act(async () => {
    outcome = await result.current.mutateAsync({ asset: "1", amount: "2" });
  });
  expect(mock.getSigner).toHaveBeenCalledWith("5Main");
  expect(mock.walletKey).toHaveBeenCalledWith("5Main", "wallet-signer");
  // The key handed to the venue is the wallet key, and the device address is never used to sign.
  expect(mock.withdraw).toHaveBeenCalledWith({ asset: "1", amount: "2" }, mock.walletKey.mock.results[0].value, expect.any(Object));
  expect(mock.getSigner).not.toHaveBeenCalledWith("5Device");
  expect(outcome).toEqual({ state: "requested", seq: 7 });
});
