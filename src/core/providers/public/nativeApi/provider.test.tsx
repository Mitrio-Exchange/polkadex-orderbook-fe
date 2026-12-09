import { act, render, screen } from "@testing-library/react";
import { useContext } from "react";
import { expect, it, vi } from "vitest";
import { Context } from "./context";
import { NativeApiProvider } from "./provider";

const {api, listeners, identity} = vi.hoisted(() => {
  const listeners = new Map<string, () => void>();
  const identity = {genesisHash: "0x" + "66".repeat(32), pallet: "VenueSettlement", venueId: 5};
  const api = {
    isReady: Promise.resolve(), isConnected: false, genesisHash: {toHex: () => identity.genesisHash},
    consts: {venueSettlement: {venueId: 5}}, on: (event: string, fn: () => void) => listeners.set(event, fn),
    off: vi.fn(),
  };
  return {api, listeners, identity};
});
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({venueService: () => ({connection: () => api})}));
vi.mock("@/config/venue", () => ({venueConfig: {ok: true, config: identity}}));
function Status() {
  const state = useContext(Context);
  return <output>{String(state.connected)} {state.api ? "with API" : "without API"}</output>;
}
it("withdraws the previously ready RPC from consumers when a reconnected venue no longer matches", async () => {
  render(<NativeApiProvider><Status /></NativeApiProvider>);
  act(() => listeners.get("ready")!());
  expect(screen.getByRole("status")).toHaveTextContent("true with API");
  api.consts.venueSettlement.venueId = 6;
  await act(async () => listeners.get("connected")!());
  expect(screen.getByRole("status")).toHaveTextContent("false without API");
});

it("removes the signing API immediately on disconnect, including while readiness is pending",async()=>{
  api.consts.venueSettlement.venueId=identity.venueId;
  render(<NativeApiProvider><Status /></NativeApiProvider>);
  act(()=>listeners.get("ready")!());
  expect(screen.getByRole("status")).toHaveTextContent("true with API");
  await act(async()=>{listeners.get("connected")!(); listeners.get("disconnected")!();});
  expect(screen.getByRole("status")).toHaveTextContent("false without API");
});
