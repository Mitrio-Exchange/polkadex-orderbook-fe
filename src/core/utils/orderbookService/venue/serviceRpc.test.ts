// @vitest-environment node
import {afterEach,expect,it,vi} from "vitest";
const {select,connection}=vi.hoisted(()=>({select:vi.fn(),connection:vi.fn()}));
vi.mock("@/config/venue",()=>({venueConfig:{ok:true,config:{rpcUrl:"wss://primary.invalid",gatewayUrl:"https://gateway.invalid",
  genesisHash:"0x"+"33".repeat(32),venueId:4,pallet:"Settlement",nativeAssetId:"native",nativeSymbol:"Unit",nativeDecimals:12}}}));
vi.mock("./sessionRpc",()=>({selectSessionRpc:select}));
vi.mock("./chain",async original=>({...await original<typeof import("./chain")>(),chainConnection:connection}));
afterEach(()=>{vi.resetModules();vi.clearAllMocks();vi.unstubAllEnvs();});
for (const selected of ["wss://backup.invalid",null]) {
  it("starts a fresh venue session on the selected endpoint " + String(selected),async()=>{
    vi.stubEnv("VITE_VENUE_FALLBACK_RPC_URL","wss://backup.invalid");
    select.mockResolvedValue(selected);
    const {venueConfig}=await import("@/config/venue");
    if (!venueConfig.ok) throw Error("test config");
    const {prepareVenueRpc,venueService}=await import("./service");
    await Promise.all([prepareVenueRpc(),prepareVenueRpc()]);
    if (!selected) {
      expect(venueService).toThrow(/verified/i);
      expect(connection).not.toHaveBeenCalled();
      return;
    }
    const service=venueService();
    service.connection();
    expect(connection).toHaveBeenCalledWith(selected ?? venueConfig.config.rpcUrl);
    await prepareVenueRpc();
    expect(venueService()).toBe(service);
    expect(select).toHaveBeenCalledTimes(1);
  });
}
