// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { pendingDeviceStore } from "./pendingDevice";
const values = new Map<string, string>();
const localStorage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => values.set(k, v),
  removeItem: (k: string) => values.delete(k), key: (i: number) => [...values.keys()][i] } as Storage;
const storeFor = (chain: string, venue: number, main: string) => pendingDeviceStore(chain, venue, main, localStorage);
beforeEach(() => values.clear());

const main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const proxy = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const approval = { mode: "direct" as const, scope: { markets: ["native_local:7"], max_order_notional: "100", daily_notional: "500", expires_at: 9000 } };

describe("resuming an uncertain device setup", () => {
  it("saves only public permissions and resumes as a status check", () => {
    storeFor("chain-a", 1, main).write({ proxy, approval });
    const restored = storeFor("chain-a", 1, main).read();
    expect(restored).toEqual({ proxy, approval: { ...approval, checkOnly: true } });
    expect(Object.keys(JSON.parse(localStorage.getItem(localStorage.key(0)!)!))).toEqual(["proxy", "approval"]);
    expect(storeFor("chain-b", 1, main).read()).toBeNull();
    expect(storeFor("chain-a", 2, main).read()).toBeNull();
    expect(storeFor("chain-a", 1, proxy).read()).toBeNull();
    storeFor("chain-a", 1, main).clear();
    expect(storeFor("chain-a", 1, main).read()).toBeNull();
  });

  it("does not treat corrupt saved state as permission to send a new setup", () => {
    const store = storeFor("chain-a", 1, main);
    store.write({ proxy, approval });
    localStorage.setItem(localStorage.key(0)!, "broken");
    expect(() => store.read()).toThrow();
  });
});
