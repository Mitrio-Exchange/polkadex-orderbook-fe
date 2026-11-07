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

  it("preserves the exact public transaction identity without saving extra fields", () => {
    const store = storeFor("chain-a", 1, main);
    const transaction = { hash: `0x${"ab".repeat(32)}`, callHex: "0x0102", step: "add" as const, beforeBlock: "1000" };
    store.write({ version: 2, proxy, approval, transaction: { ...transaction, ignored: "not persisted" } } as never);
    expect(store.read()).toMatchObject({ version: 2, transaction });
    expect(localStorage.getItem(localStorage.key(0)!)!).not.toContain("ignored");
  });

  it.each([null, {}, { hash: "bad" }, { hash: `0x${"ab".repeat(32)}`, callHex: "0x0102", step: "add", beforeBlock: "1", history: {} }])(
    "refuses a corrupt transaction instead of downgrading it to an unsent attempt", (transaction) => {
      const store = storeFor("chain-a", 1, main);
      store.write({ version: 2, proxy, approval });
      localStorage.setItem(localStorage.key(0)!, JSON.stringify({ version: 2, proxy, approval, transaction }));
      expect(() => store.read()).toThrow();
    });

  it("refuses silently dropped writes before a caller can send", () => {
    const storage = { ...localStorage, setItem: () => {} } as Storage;
    expect(() => pendingDeviceStore("chain-a", 1, main, storage).write({ proxy, approval })).toThrow();
  });
});
