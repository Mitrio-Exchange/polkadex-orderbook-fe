import { describe, expect, it } from "vitest";
import type { Transaction } from "@orderbook/core/utils/orderbookService/types";
import { addText, onTheWay } from "./onTheWay";

const usdt = { id: "local:7", ticker: "USDT", name: "USDT", decimal: 6 };
const pdex = { id: "native", ticker: "PDEX", name: "PDEX", decimal: 12 };
const row = (status: string, amountText?: string, asset = usdt) => ({ status, amountText, asset, amount: 0 }) as unknown as Transaction;

describe("coins that left one side and have not reached the other", () => {
  it("adds up deposits that the exchange has not added yet, coin by coin and exactly", () => {
    const rows = [row("PENDING: the venue has not applied it yet", "0.1"), row("PENDING: the venue has not applied it yet", "9007199254740993.000002"),
      row("CONFIRMED", "50"), row("PENDING: the venue has not applied it yet", "2", pdex)];
    expect(onTheWay(rows, "deposit")).toEqual(new Map([["local:7", "9007199254740993.100002"], ["native", "2"]]));
  });
  it("counts a send until it is collected, and none whose end is known or unknown", () => {
    const rows = ["PENDING: waiting for the next snapshot", "WAITING: for the slow lane", "READY: slow lane", "DISPUTED: held"].map(s => row(s, "1"))
      .concat(["CLAIMED", "EXPIRED: claims closed", "REVOKED: x", "FAILED", "NEW WORD"].map(s => row(s, "100")));
    expect(onTheWay(rows, "withdrawal")).toEqual(new Map([["local:7", "4"]]));
  });
  it.each([undefined, "1e5", "0.0000001"])("claims nothing for a coin when one of its amounts cannot be read (%s)", bad => {
    expect(onTheWay([row("PENDING: x", "5"), row("PENDING: x", bad), row("PENDING: x", "2", pdex)], "deposit")).toEqual(new Map([["local:7", null], ["native", "2"]]));
  });
  it("adds two exact amounts, and nothing to an unknown one", () => {
    expect(addText("12.3", "0.000001")).toBe("12.300001");
    expect(addText(null, "1")).toBeNull(); expect(addText("1", null)).toBeNull();
  });
});
