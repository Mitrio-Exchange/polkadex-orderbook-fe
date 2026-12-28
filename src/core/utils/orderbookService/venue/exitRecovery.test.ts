// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { hexToU8a } from "@polkadot/util";
import { prepareExit, quoteExit, submitExit, readExitGate } from "./exitRecovery";
import { exitConfigOf } from "@/config/exit";
import { EXIT_STATUS } from "@/copy/exitStatus";
import vector from "@/venue/fixtures/exit-proof-vectors.json";

const main = vector.exits[0].account;
const hash = "0x" + "12".repeat(32);
const head = "0x" + "34".repeat(32);
const cfg = { rpcUrl: "wss://node.example", genesisHash: hash, venueId: 4, pallet: "Settlement" };
const bytes = hexToU8a(vector.ledger_scale);
const source = () => Promise.resolve(bytes);
const fixture = vi.hoisted(() => ({ connect: vi.fn(), signer: vi.fn() }));
vi.mock("./recoveryNodeConnection", () => ({ connectRecoveryNode: fixture.connect, RECOVERY_NODE_TIMEOUT: 15_000 }));
vi.mock("./exitSigner", () => ({ exitSigner: fixture.signer }));
const json = (x: unknown) => ({toJSON: () => x, toString: () => String(x)});
let paid: unknown, root: string, disputes: number, fee: string;
const sign = vi.fn(), send = vi.fn(), tx = vi.fn(), close = vi.fn();
const record = () => ({ kind:"Operator",status:"Accepted",slowLaneOpensAt:6,
  summary:{snapshotId:7,balanceRoot:root,lastIngressNonce:9} });
const query = {
  highestLive: async () => json(7), snapshots: async () => json(record()), halted: async () => json(true),
  haltedSince: async () => json(1), openDisputes: async () => json(disputes),
  venueEndpoints: async () => json({archiveUrl:"https://archive.example"}),
  allowlist: Object.assign(vi.fn(),{entries: async () => [[{args:[{type:"Native"}]},{}],[{args:[{type:"Local",value:7}]},{}]]}),
  depositLog: async ([who,asset]: [string,object]) => (vector.exits.find(v => v.account===who)?.deposit_logs ?? [])
    .find(v => v.asset === ("Native" in asset ? "native":"local:7"))?.entries ?? [],
  exited: async () => json(paid),
};
const at = { query:{settlement:query,system:{number:async () => json(12)}},consts:{settlement:{venueId:4,exitDelay:3}} };
const api = { isReady:Promise.resolve(), genesisHash:{toHex:()=>hash}, rpc:{chain:{getFinalizedHead:vi.fn(async()=>({toHex:()=>head}))}},
  at:vi.fn(async()=>at), tx:{settlement:{exit:tx}} };
const stop = () => new AbortController().signal;
const prepare = (owner=main, file: typeof source | undefined=source) => prepareExit(cfg, owner, file, stop());
const signed = { hash:{toHex:()=>hash},send };
beforeEach(() => {
  vi.clearAllMocks(); root=vector.balance_root; paid=null; disputes=0; fee="30";
  fixture.connect.mockReturnValue({ready:Promise.resolve(api),disconnect:close.mockResolvedValue(undefined)});
  fixture.signer.mockResolvedValue({signPayload:vi.fn()});
  sign.mockResolvedValue(signed);
  tx.mockImplementation(()=>({paymentInfo:async()=>({partialFee:json(fee)}),signAsync:sign}));
});

it("uses one finalized head for the gate, ledger, deposit logs and paid markers", async () => {
  expect(await readExitGate(cfg,stop())).toEqual({state:"open",snapshotId:7});
  api.rpc.chain.getFinalizedHead.mockClear(); api.at.mockClear();
  const plans=await prepare();
  expect(plans.map(p=>[p.args,p.units])).toEqual(vector.exits[0].arguments.map((a,i)=>[a, i?"2500000":"935070"]));
  expect(api.rpc.chain.getFinalizedHead).toHaveBeenCalledTimes(1);
  for(const [block] of api.at.mock.calls) expect(block).toBe(head);
  expect(close).toHaveBeenCalledTimes(2); expect(fixture.signer).not.toHaveBeenCalled();
});
it("names the coin and the fee's coin when the network does, and still pays when it does not", async () => {
  expect((await prepare()).map(p => p.coin)).toEqual([null, null]);
  const text = (v: unknown) => ({ toString: () => String(v), toUtf8: () => String(v) });
  let name = "USDT";
  const node = { ...api, rpc: { ...api.rpc, system: { properties: async () => ({
    tokenSymbol: { isSome: true, unwrap: () => [text("PDEX")] }, tokenDecimals: { isSome: true, unwrap: () => [text(12)] } }) } },
    at: vi.fn(async () => ({ ...at, query: { ...query && at.query, assets: { metadata: async () => ({ symbol: text(name), decimals: text(6) }) } } })) };
  fixture.connect.mockReturnValue({ ready: Promise.resolve(node), disconnect: close });
  const plans = await prepare();
  expect(plans.map(p => p.coin)).toEqual([{ symbol: "PDEX", decimals: 12 }, { symbol: "USDT", decimals: 6 }]);
  expect(await quoteExit(cfg, plans[1], stop())).toMatchObject({ fee: "30", feeCoin: { symbol: "PDEX", decimals: 12 } });
  expect(tx.mock.calls.at(-1)?.[2]).toEqual({ Local: "7" });
  name = "pdex";
  expect((await prepare()).map(p => p.coin)).toEqual([{ symbol: "PDEX", decimals: 12 }, null]);
});
it("does not let a slow coin name use up the time of the payment check", async () => {
  vi.useFakeTimers();
  try {
    const slow = { ...api, rpc: { ...api.rpc, system: { properties: () => new Promise(() => undefined) } } };
    const [plan] = await prepare();
    fixture.connect.mockReturnValue({ ready: Promise.resolve(slow), disconnect: close });
    tx.mockImplementation(() => ({ paymentInfo: () => new Promise(done => { setTimeout(() => done({ partialFee: json(fee) }), 13_000); }), signAsync: sign }));
    const quote = quoteExit(cfg, plan, stop());
    await vi.advanceTimersByTimeAsync(13_000);
    expect(await quote).toMatchObject({ fee: "30", feeCoin: null });
  } finally { vi.useRealTimers(); }
});
it("gives the reason without a time when the block time is slow", async () => {
  vi.useFakeTimers(); at.consts.settlement.exitDelay = 20;
  Object.assign(at.query, { timestamp: { now: () => new Promise(() => undefined) } });
  try {
    const gate = readExitGate(cfg, stop());
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await gate).toMatchObject({ state: "closed", reason: EXIT_STATUS.reason.ExitTooSoon });
  } finally { vi.useRealTimers(); at.consts.settlement.exitDelay = 3; delete (at.query as { timestamp?: unknown }).timestamp; }
});
it("says about how long until the exit opens, only when the network shows the block time", async () => {
  at.consts.settlement.exitDelay = 20;
  try {
    expect(await readExitGate(cfg, stop())).not.toHaveProperty("opensInMs");
    Object.assign(at.consts, { babe: { expectedBlockTime: json(12_000) } });
    expect(await readExitGate(cfg, stop())).toMatchObject({ state: "closed", opensAt: 21n, opensInMs: 108_000 });
    disputes = 1;
    expect(await readExitGate(cfg, stop())).not.toHaveProperty("opensInMs");
  } finally { at.consts.settlement.exitDelay = 3; delete (at.consts as { babe?: unknown }).babe; }
});
it("honors independent leaf and deposit payments, including deposit-only exits", async () => {
  paid={leaf:7,deposits:null};
  expect((await prepare()).map(p=>[p.args.asset,p.units])).toEqual([["native","70"]]);
  paid={leaf:null,deposits:7};
  expect((await prepare()).map(p=>p.units)).toEqual(["935000","2500000"]);
  paid={leaf:7,deposits:7};expect(await prepare()).toEqual([]);
  paid=null;
  const deposit=(await prepare(vector.exits[1].account)).find(p=>p.args.asset==="local:7")!;
  expect(deposit.units).toBe("500");
  await quoteExit(cfg,deposit,stop()); expect(tx).toHaveBeenLastCalledWith(7,deposit.args.account,{Local:"7"},null);
});
it("refuses bad archive bytes, unsafe ingress numbers and malformed paid records", async () => {
  root=hash; await expect(prepare()).rejects.toThrow();
  root=vector.balance_root; await expect(prepare(main,async()=>new Uint8Array([255]))).rejects.toThrow();
  for (const marker of ["bad", "18446744073709551616"]) {
    paid={leaf:marker,deposits:null};await expect(prepare()).rejects.toThrow();
  }
  paid=null;const logs=vi.spyOn(query,"depositLog").mockResolvedValue([[Number.MAX_SAFE_INTEGER+1,"1"]] as never);
  try {await expect(prepare()).rejects.toThrow();} finally {logs.mockRestore();}
});
it("uses the named archive with no credentials and accepts a verified local copy when it is offline", async () => {
  const fetcher=vi.spyOn(globalThis,"fetch").mockResolvedValue(new Response(Buffer.from(bytes)));
  try {
    expect(await prepareExit(cfg,main,undefined,stop())).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledWith("https://archive.example/snapshots/7/ledger.scale",expect.objectContaining({credentials:"omit",redirect:"error"}));
    fetcher.mockRejectedValue(new Error("offline"));await expect(prepareExit(cfg,main,undefined,stop())).rejects.toThrow();
    expect(await prepare()).toHaveLength(2); expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {fetcher.mockRestore();}
});
it("checks the network, venue and dispute gate before reading the archive or asking a wallet", async () => {
  const local=vi.fn(source);
  for(const bad of [{...cfg,genesisHash:head},{...cfg,venueId:7}])
    await expect(prepareExit(bad,main,local,stop())).rejects.toThrow();
  disputes=1;expect(await readExitGate(cfg,stop())).toMatchObject({state:"closed",reason:EXIT_STATUS.reason.DisputePending});
  await expect(prepareExit(cfg,main,local,stop())).rejects.toThrow();
  expect(local).not.toHaveBeenCalled();expect(fixture.signer).not.toHaveBeenCalled();
});
it("quotes the precise beneficiary, asset, proof and fee without wallet access",async()=>{
  const p=(await prepare())[1];const quote=await quoteExit(cfg,p,stop());
  expect(quote.fee).toBe("30"); const a=p.args;
  expect(tx).toHaveBeenCalledWith(7,main,{Local:"7"},{leaf:{...a.leaf,asset:{Local:"7"}},proof:a.proof,index:a.index,count:a.count});
  expect(sign).not.toHaveBeenCalled();expect(fixture.signer).not.toHaveBeenCalled();
});
it("rechecks the base, owed amount and approved fee, including after signing",async()=>{
  const p=(await prepare())[0];const q=await quoteExit(cfg,p,stop());
  root=head;await expect(submitExit(cfg,q,"wallet",stop())).rejects.toThrow();root=vector.balance_root;
  paid={leaf:7,deposits:null};await expect(submitExit(cfg,q,"wallet",stop())).rejects.toThrow();paid=null;
  fee="31";await expect(submitExit(cfg,q,"wallet",stop())).rejects.toThrow();fee="30";
  expect(sign).not.toHaveBeenCalled();
  sign.mockImplementationOnce(async()=>{disputes=1;return signed;});
  await expect(submitExit(cfg,q,"wallet",stop())).rejects.toThrow();
  expect(sign).toHaveBeenCalledWith(main,expect.objectContaining({signer:expect.anything()}));expect(send).not.toHaveBeenCalled();
});
it("sends a checked call only once and keeps a lost reply unknown",async()=>{
  send.mockRejectedValue(new Error("socket gone"));
  const q=await quoteExit(cfg,(await prepare())[0],stop());
  expect(await submitExit(cfg,q,"wallet",stop())).toEqual({state:"unknown",hash});
  expect(send).toHaveBeenCalledTimes(1);expect(fixture.signer).toHaveBeenCalledWith("wallet",main);
});
it("needs only public chain settings and rejects incomplete or ambiguous identities",()=>{
  const vars={rpcUrl:cfg.rpcUrl,genesisHash:hash,venueId:"0",pallet:"VenueSettlement"};
  expect(exitConfigOf(vars)).toMatchObject({venueId:0,genesisHash:hash});
  for(const patch of [{venueId:""},{venueId:"4294967296"},{genesisHash:"0x12"},{pallet:""},{rpcUrl:"ftp://gateway.example"}])
    expect(exitConfigOf({...vars,...patch})).toBeNull();
});

it("uses hosted settlement RPC aliases and refuses an ambiguous identity", () => {
  const vars = {rpcUrl:"/chain",genesisHash:hash,venueId:"4",pallet:"Settlement"};
  expect(exitConfigOf(vars, "https://site.example")?.rpcUrl).toBe("wss://site.example/chain");
  expect(exitConfigOf({...vars,rpcUrl:"https://node.example/rpc"})?.rpcUrl).toBe("wss://node.example/rpc");
  for (const patch of [{venueId:"04"},{rpcUrl:"//other.example"},{rpcUrl:"wss://user@node.example"}])
    expect(exitConfigOf({...vars,...patch}, "https://site.example")).toBeNull();
});
it("propagates finalized refusal and read failures distinctly during lookup and review", async () => {
  const p=(await prepare())[0];
  disputes=1;
  await expect(quoteExit(cfg,p,stop())).rejects.toMatchObject({status:{state:"closed",reason:EXIT_STATUS.reason.DisputePending}});
  disputes=0;
  api.rpc.chain.getFinalizedHead.mockRejectedValueOnce(Error("offline"));
  await expect(prepare()).rejects.toMatchObject({status:{state:"unavailable",reason:EXIT_STATUS.unreadable}});
});
