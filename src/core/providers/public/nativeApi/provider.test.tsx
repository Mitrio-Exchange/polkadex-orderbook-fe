import { act, fireEvent, render, screen } from "@testing-library/react";
import { useContext, useEffect } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Context } from "./context";
import { NativeApiProvider } from "./provider";

const {api, listeners, identity, connection} = vi.hoisted(() => {
  const listeners = new Map<string, () => void>();
  const identity = {genesisHash: "0x" + "66".repeat(32), pallet: "VenueSettlement", venueId: 5};
  const api = {
    runtimeVersion: { specName: "venue", specVersion: 7, transactionVersion: 2 },
    isReady: Promise.resolve(), isConnected: false, genesisHash: {toHex: () => identity.genesisHash},
    consts: {venueSettlement: {venueId: 5}}, on: (event: string, fn: () => void) => listeners.set(event, fn),
    off: vi.fn((event: string, fn: () => void) => { if (listeners.get(event) === fn) listeners.delete(event); }),
  };
  return {api, listeners, identity, connection: vi.fn(() => api)};
});
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({venueService: () => ({connection})}));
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

beforeEach(() => {
  api.runtimeVersion = { specName: "venue", specVersion: 7, transactionVersion: 2 };
  api.consts.venueSettlement.venueId = identity.venueId;
  listeners.clear();
  connection.mockReturnValue({ ...api });
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  ["spec version", { specVersion: 8 }, "decorated"],
  ["transaction version", { transactionVersion: 3 }, "connected"],
  ["runtime name", { specName: "next-venue" }, "ready"],
] as const)("requires an explicit reload when the verified %s changes", async (_label, change, event) => {
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  const { unmount } = render(<NativeApiProvider><Status /></NativeApiProvider>);
  act(() => listeners.get("ready")!());
  await act(async () => listeners.get("decorated")?.());
  expect(screen.getByRole("status")).toHaveTextContent("true with API");
  Object.assign(api.runtimeVersion, change);
  await act(async () => listeners.get(event)?.());
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole("alert")).toHaveTextContent(/network.*changed/i);
  expect(screen.getByText(/check history/i)).toBeVisible();
  act(() => listeners.get("disconnected")!());
  await act(async () => listeners.get("connected")!());
  expect(screen.queryByRole("status")).toBeNull();
  expect(reload).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /reload/i }));
  expect(reload).toHaveBeenCalledOnce();
  unmount();
  expect(api.off).toHaveBeenCalledWith("decorated", expect.any(Function));
  render(<NativeApiProvider><Status /></NativeApiProvider>);
  act(() => listeners.get("ready")?.());
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole("alert")).toBeVisible();
});

it("takes the first verified version as the baseline after startup metadata arrives", () => {
  render(<NativeApiProvider><Status /></NativeApiProvider>);
  act(() => listeners.get("decorated")?.());
  expect(screen.getByRole("status")).toHaveTextContent("false without API");
  api.runtimeVersion.specVersion++;
  act(() => listeners.get("ready")!());
  expect(screen.getByRole("status")).toHaveTextContent("true with API");
});

it("does not remount live actions if an already verified API upgraded while the page was away", async () => {
  const first = render(<NativeApiProvider><Status /></NativeApiProvider>);
  act(() => listeners.get("ready")!());
  first.unmount();
  const cached = connection();
  cached.isConnected = true;
  cached.runtimeVersion.specVersion++;
  const mounted = vi.fn();
  function Action() { useEffect(() => { mounted(); }, []); return <button>Trade</button>; }
  render(<NativeApiProvider><Action /></NativeApiProvider>);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(mounted).not.toHaveBeenCalled();
});
