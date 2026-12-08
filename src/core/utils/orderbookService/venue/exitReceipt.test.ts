// @vitest-environment node
import { expect,it,vi } from "vitest";
import { observeExit } from "./exitReceipt";
import v from "@/venue/fixtures/exit-proof-vectors.json";
const hash="0x"+"ab".repeat(32), block="0x"+"bc".repeat(32);
const target={account:v.exits[0].account,asset:"local:7",snapshot_id:7,pallet:"Settlement"};
function record(section:string,method:string,data:unknown[]=[],idx=3){return {phase:{isApplyExtrinsic:true,asApplyExtrinsic:idx},event:{section,method,data}};}
const payout=(who=target.account,asset="7",amount="9007199254740993123456",id="7",idx=3)=>record("settlement","Exited",[who,{type:"Local",value:asset},amount,id],idx);
const success=record("system","ExtrinsicSuccess");
const result=(events:unknown[], final=true)=>({txHash:{toHex:()=>hash},txIndex:3,status:{isFinalized:final,asFinalized:{toHex:()=>block}},events});
const watch=async (...updates:unknown[])=>{
  const stop=vi.fn();const signed={hash:{toHex:()=>hash},send:vi.fn(async(fn:(r:unknown)=>void)=>{for(const r of updates)fn(r);return stop;})};
  const outcome=await observeExit(signed as never,target);
  expect(signed.send).toHaveBeenCalledTimes(1);expect(stop).toHaveBeenCalledOnce();return outcome;
};
it("reports the exact finalized payment for the signed transaction, never inclusion alone",async()=>{
  const paid=await watch(result([success,payout()],false),result([success,payout()]));
  expect(paid).toEqual({state:"paid",units:"9007199254740993123456",hash,block});
  expect(await watch(result([success,payout()],false),result([]))).toEqual({state:"unknown",hash});
});
it("rejects mismatched hashes, phases, account, asset, snapshot, amount or contradictory events",async()=>{
  for(const events of [[success],[payout()],[success,payout(v.exits[1].account)],[success,payout(undefined,"9")],
    [success,payout(undefined,undefined,"0")],[success,payout(undefined,undefined,"3","8")],
    [success,payout(undefined,undefined,"3","7",4)],[success,payout(),payout()],
    [success,payout(),record("system","ExtrinsicFailed")],[success,record("other","Exited",payout().event.data)]])
    expect(await watch(result(events))).toMatchObject({state:"unknown"});
  expect(await watch({...result([success,payout()]),txHash:{toHex:()=>block}})).toMatchObject({state:"unknown"});
  expect(await watch({...result([success,payout()]),dispatchError:{}})).toMatchObject({state:"unknown"});
  expect(await watch(result([record("system","ExtrinsicFailed")]))).toEqual({state:"failed",hash});
});

it("waits through inclusion, times out on silence and releases a late subscription", async () => {
  vi.useFakeTimers();
  try {
    const stop=vi.fn(), done=vi.fn();
    let subscribed!:(cleanup:()=>void)=>void;
    const signed={ hash:{toHex:()=>hash}, send:(fn:(r:unknown)=>void)=>{
      fn(result([success,payout()],false));
      return new Promise<()=>void>(resolve=>{subscribed=resolve;});
    }};
    const receipt=observeExit(signed as never,target).then(done);
    await vi.advanceTimersByTimeAsync(44_999);expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);await receipt;
    expect(done).toHaveBeenCalledWith({state:"unknown",hash});
    subscribed(stop);await Promise.resolve();expect(stop).toHaveBeenCalledOnce();
  } finally {vi.useRealTimers();}
});
