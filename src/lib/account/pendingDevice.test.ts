// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { MAX_SCOPE_MARKETS } from "./deviceScope";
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
  it.each(["direct", "sponsored"] as const)("restores all reviewed %s markets in order for checks only", mode => {
    const store = storeFor("chain-a", 1, main);
    const markets = ["native_local:7", "local:2_local:7"];
    const reviewed = { mode, scope: { ...approval.scope, markets } };
    store.write({ version: 2, proxy, approval: reviewed });
    expect(store.read()).toEqual({ version: 2, proxy, approval: { ...reviewed, checkOnly: true } });
  });

  it("keeps every market at the device limit", () => {
    const store = storeFor("chain-a", 1, main);
    const markets = Array.from({ length: MAX_SCOPE_MARKETS }, (_, i) => "local:" + (100 + i) + "_local:7");
    store.write({ version: 2, proxy, approval: { ...approval, scope: { ...approval.scope, markets } } });
    expect(store.read()?.approval.scope.markets).toEqual(markets);
  });

  it.each([
    { markets: [] },
    { markets: [123] },
    { markets: ["bad_local:7"] },
    { max_order_notional: 100 },
    { max_order_notional: 9007199254740992 },
    { daily_notional: 9007199254740992 },
    { max_order_notional: null },
    { max_order_notional: "0" },
    { daily_notional: "99" },
    { daily_notional: null },
    { expires_at: null },
    { expires_at: 0 },
    { markets: ["native_local:7", "native_local:7"] },
    { markets: ["native_local:7", "local:2_local:8"] },
    { markets: Array.from({ length: MAX_SCOPE_MARKETS + 1 }, (_, i) => "local:" + (100 + i) + "_local:7") },
  ])("keeps invalid saved scope blocked with checked guidance for %j", scope => {
    const store = storeFor("chain-a", 1, main);
    const raw = JSON.stringify({ version: 2, proxy, approval: { ...approval, scope: { ...approval.scope, ...scope } } });
    store.write({ proxy, approval });
    const key = localStorage.key(0)!;
    localStorage.setItem(key, raw);
    expect(() => store.read()).toThrow(expect.objectContaining({ reason: "setup_unreadable", message: T.savedUnreadable }));
    expect(localStorage.getItem(key)).toBe(raw);
  });

  it.each(["", "broken"])("keeps even an empty or broken record blocked (%j)", raw => {
    const store = storeFor("chain-a", 1, main);
    store.write({ proxy, approval });
    localStorage.setItem(localStorage.key(0)!, raw);
    expect(() => store.read()).toThrow(expect.objectContaining({ reason: "setup_unreadable" }));
  });

  it("handles a browser that denies access to storage itself", () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    try {
      Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
      expect(() => pendingDeviceStore("chain-a", 1, main).read())
        .toThrow(expect.objectContaining({ reason: "setup_unreadable" }));
    } finally {
      if (previous) Object.defineProperty(globalThis, "localStorage", previous);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  it("distinguishes denied storage from an absent record", () => {
    const blocked = { ...localStorage, getItem: () => { throw new Error("private detail"); } } as Storage;
    expect(() => pendingDeviceStore("chain-a", 1, main, blocked).read())
      .toThrow(expect.objectContaining({ reason: "setup_unreadable", message: T.savedUnreadable }));
  });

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
