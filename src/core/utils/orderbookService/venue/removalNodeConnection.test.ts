// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { ApiPromise, WsProvider } from "@polkadot/api";
import { connectRemovalNode, REMOVAL_NODE_TIMEOUT } from "./removalNodeConnection";
import { CHAIN_TYPES } from "./bareExtrinsic";

const state = vi.hoisted(() => ({ connect: vi.fn(), disconnect: vi.fn(), on: vi.fn(), ready: Promise.resolve({}) }));
vi.mock("@polkadot/api", () => ({
  WsProvider: vi.fn(function () { return { connect: state.connect }; }),
  ApiPromise: vi.fn(function () { return { isReadyOrError: state.ready, disconnect: state.disconnect, on: state.on }; }),
}));
beforeEach(() => {
  vi.clearAllMocks(); state.connect.mockReset().mockResolvedValue(undefined);
  state.disconnect.mockReset().mockResolvedValue(undefined); state.ready = Promise.resolve({});
});
it("owns a manually connected provider with no automatic retries or shared signer", async () => {
  const connection = connectRemovalNode("wss://independent.test/");
  expect(WsProvider).toHaveBeenCalledWith("wss://independent.test/", false, {}, REMOVAL_NODE_TIMEOUT);
  expect(ApiPromise).toHaveBeenCalledWith({ provider: expect.any(Object), noInitWarn: true, throwOnConnect: true, types: CHAIN_TYPES });
  expect(state.connect).toHaveBeenCalledTimes(1);
  expect(await connection.ready).toBe(await state.ready);
  await connection.disconnect(); expect(state.disconnect).toHaveBeenCalledTimes(1);
});
it("surfaces failed API readiness to the bounded reader and can still disconnect", async () => {
  state.ready = Promise.reject(new Error("metadata failed"));
  const connection = connectRemovalNode("wss://independent.test/");
  await expect(connection.ready).rejects.toThrow("metadata failed");
  await connection.disconnect(); expect(state.disconnect).toHaveBeenCalledTimes(1);
});
it("surfaces a manual connection failure without retrying", async () => {
  state.connect.mockRejectedValue(new Error("offline"));
  const connection = connectRemovalNode("wss://independent.test/");
  await expect(connection.ready).rejects.toThrow("offline"); await connection.disconnect();
  expect(state.connect).toHaveBeenCalledTimes(1); expect(state.disconnect).toHaveBeenCalledTimes(1);
});
it("keeps a synchronous connection failure closable instead of leaking its API", async () => {
  state.connect.mockImplementationOnce(() => { throw Error("connect threw"); });
  const connection = connectRemovalNode("wss://independent.test/");
  await expect(connection.ready).rejects.toThrow("connect threw");
  await connection.disconnect(); expect(state.disconnect).toHaveBeenCalledOnce();
});
