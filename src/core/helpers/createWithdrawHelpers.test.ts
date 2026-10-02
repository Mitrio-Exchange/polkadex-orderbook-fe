import { describe, it, expect, vi, afterEach } from "vitest";
import type { ApiPromise } from "@polkadot/api";

import { createWithdrawSigningPayload } from "./createWithdrawHelpers";

/*
 * The backend parses the posted payload into
 *   WithdrawPayloadCallByUser { asset_id, amount: String, timestamp: i64,
 *                               destination_network }
 * with plain serde, then verifies the extension signature over
 * serde_json::to_string of that parse. So the JSON this produces must have
 * amount as a STRING and keys in struct order, or the withdrawal is rejected.
 */
const api = {} as ApiPromise; // neither branch touches it
const NOW = 1_759_400_000_000;

afterEach(() => vi.useRealTimers());

const freeze = () => vi.useFakeTimers({ toFake: ["Date"], now: NOW });

describe("createWithdrawSigningPayload", () => {
  it("extension branch: the exact string serde_json would produce", () => {
    freeze();
    const p = createWithdrawSigningPayload({ asset: "PDEX", amount: "0.00000001" }, api, true);
    expect(JSON.stringify(p)).toBe(
      `{"asset_id":{"asset":"PDEX"},"amount":"0.00000001","timestamp":${NOW},"destination_network":null}`
    );
  });

  it("trading-key branch: amount is a JSON string too", () => {
    /*
      THE DEFECT. This object is also what gets POSTED (useWithdraw spreads it
      into the mutation payload), and serde rejects a number for a String field
      before any signature check. MFE passed a number on both branches.
    */
    freeze();
    const p = createWithdrawSigningPayload({ asset: "PDEX", amount: "2.5" }, api, false);
    const posted = JSON.stringify({ ...p, asset_id: { asset: "PDEX" } });
    expect(posted).toContain(`"amount":"2.5"`);
    expect(Object.keys(JSON.parse(posted))).toEqual([
      "asset_id",
      "amount",
      "timestamp",
      "destination_network",
    ]);
  });

  it("passes the amount through byte for byte", () => {
    for (const amount of ["1", "1.50", "0.000000000001", "12345678901234567.123456789012"]) {
      const p = createWithdrawSigningPayload({ asset: "1", amount }, api, true);
      expect(p.amount).toBe(amount);
    }
  });
});
