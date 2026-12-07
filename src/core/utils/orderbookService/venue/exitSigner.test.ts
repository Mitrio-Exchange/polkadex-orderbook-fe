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
