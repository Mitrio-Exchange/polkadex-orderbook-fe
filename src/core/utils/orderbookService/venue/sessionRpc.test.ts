// @vitest-environment node
import type {ApiPromise} from "@polkadot/api";
import {afterEach, expect, it, vi} from "vitest";
import {selectSessionRpc} from "./sessionRpc";

const identity = {genesisHash:"0x"+"aa".repeat(32),venueId:4,pallet:"Settlement"};
const primary="wss://primary.invalid", backup="wss://backup.invalid";
function node(genesis=identity.genesisHash,venue=4,syncing=false) {
  return {ready:Promise.resolve({genesisHash:{toHex:()=>genesis},consts:{settlement:{venueId:venue}},rpc:{system:{health:async()=>({isSyncing:{isTrue:syncing}})},chain:{getFinalizedHead:async()=>({toHex:()=>"0x"+"22".repeat(32)})}}} as unknown as ApiPromise),
    disconnect:vi.fn().mockResolvedValue(undefined)};
}
afterEach(()=>vi.useRealTimers());
it("keeps a healthy primary and never opens the secondary",async()=>{
  const first=node(),connect=vi.fn(()=>first);
  expect(await selectSessionRpc(primary,backup,identity,connect)).toBe(primary);
  expect(connect.mock.calls).toEqual([[primary]]);
  expect(first.disconnect).toHaveBeenCalledOnce();
});
it("bounds a silent primary and validates the secondary before selecting it",async()=>{
  vi.useFakeTimers();
  const first={...node(),ready:new Promise<ApiPromise>(()=>{})},second=node();
  const connect=vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
  const selected=selectSessionRpc(primary,backup,identity,connect);
  await vi.advanceTimersByTimeAsync(8_000);
  expect(await selected).toBe(backup);
  expect(connect.mock.calls).toEqual([[primary],[backup]]);
  expect(first.disconnect).toHaveBeenCalledOnce();
  expect(second.disconnect).toHaveBeenCalledOnce();
});
it("refuses both mismatched nodes and never retries or calls a write",async()=>{
  const first=node("wrong"),second=node(identity.genesisHash,99);
  const connect=vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
  expect(await selectSessionRpc(primary,backup,identity,connect)).toBeNull();
  expect(connect).toHaveBeenCalledTimes(2);
  expect(second.disconnect).toHaveBeenCalledOnce();
});

it("moves past a matching node that is still syncing",async()=>{
  const connect=vi.fn().mockReturnValueOnce(node(identity.genesisHash,4,true)).mockReturnValueOnce(node());
  expect(await selectSessionRpc(primary,backup,identity,connect)).toBe(backup);
});
