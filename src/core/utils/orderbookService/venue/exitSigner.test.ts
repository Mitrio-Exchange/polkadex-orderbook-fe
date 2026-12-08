// @vitest-environment node
import { expect,it,vi } from "vitest";
import { exitSigner } from "./exitSigner";
import v from "@/venue/fixtures/exit-proof-vectors.json";
it("asks only the chosen wallet and checks ownership before accepting its signer",async()=>{
  const signer={signPayload:vi.fn()}, get=vi.fn().mockResolvedValue([{address:v.exits[0].account}]);
  const chosen=vi.fn().mockResolvedValue({accounts:{get},signer}),other=vi.fn();
  vi.stubGlobal("window", {injectedWeb3:{chosen:{enable:chosen}, other:{enable:other}}});
  try {
    expect(await exitSigner("chosen",v.exits[0].account)).toBe(signer);
    get.mockResolvedValue([]);await expect(exitSigner("chosen",v.exits[0].account)).rejects.toThrow();
    await expect(exitSigner("unknown",v.exits[0].account)).rejects.toThrow();
    expect(other).not.toHaveBeenCalled();
  }finally{vi.unstubAllGlobals();}
});

it("finds the selected chain account in a wallet that also lists other address types",async()=>{
  const signer={signPayload:vi.fn()};
  const accounts={get:async()=>[{address:"0x"+"22".repeat(20)}, {address:v.exits[0].account}]};
  vi.stubGlobal("window",{injectedWeb3:{mixed:{enable:async()=>({accounts,signer})}}});
  try {expect(await exitSigner("mixed",v.exits[0].account)).toBe(signer);}finally{vi.unstubAllGlobals();}
});
