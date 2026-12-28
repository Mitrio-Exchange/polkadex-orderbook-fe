import { describe, expect, it } from "vitest";
import { recordClaim, recordLink } from "./transferRecord";

const network = { genesisHash: "0x" + "11".repeat(32), venueId: 0, pallet: "VenueSettlement" };
const account = "0x" + "ab".repeat(32);
const claim = { account, asset: "local:7", amount: "30000000" };
const read = (text: string) => recordClaim(new URLSearchParams(text));
const text = `wallet=${account}&coin=local:7&units=30000000`;

describe("what a link says about a record", () => {
  it("carries the wallet, coin and amount of a deposit, and reads them back", () => {
    const link = recordLink(network, "deposit", { blockNumber: "4790", id: "4790-0", ...claim, account: account.toUpperCase().replace("0X", "0x") })!;
    expect(link.split("?")[0]).toMatch(/deposit\/4790\/4790-0$/);
    expect(read(link.split("?")[1])).toEqual(claim);
  });
  it("adds nothing to a send, which its own reference finds, or to a deposit with a missing part", () => {
    expect(recordLink(network, "withdrawal", { blockNumber: "4790", id: "3-0", ...claim })).not.toContain("?");
    expect(recordLink(network, "deposit", { blockNumber: "4790", id: "4790-0", account, asset: "native" })).not.toContain("?");
  });
  it("says nothing for a link without them, and refuses one it cannot read in full", () => {
    expect(read("")).toBeUndefined(); expect(read("other=1")).toBeUndefined();
    expect(read(text)).toEqual(claim); expect(read(text.replaceAll("ab", "AB"))).toEqual(claim); expect(read(text.replace("local:7", "native"))).toEqual({ ...claim, asset: "native" });
    for (const bad of [text.replace(/&units.*/, ""), text + "&units=1", text.replace("local:7", "local:x"), text.replace("local:7", "Coin"),
      text.replace("30000000", "-1"), text.replace("30000000", "1.5"), text.replace("30000000", "9".repeat(60)), text.replace(account, "0x12")]) {
      expect(read(bad), bad).toBeNull();
    }
  });
});
