import { describe, expect, it } from "vitest";
import { makeWalletDraftFile, readWalletDraftFile } from "./walletDraftFile";

const venue = { genesisHash: "0x" + "12".repeat(32), venueId: 2, pallet: "Orderbook" };
const market = {
  id: "native-local:7",
  baseAsset: { id: "native", decimal: 12 },
  quoteAsset: { id: "local:7", decimal: 6 },
};
const amount = "9007199254740993.000001";
const buy = { side: "buy", typed: amount } as const;
const saved = () => makeWalletDraftFile(venue, market, buy)!;

describe("an unsigned Simple draft for a wallet browser", () => {
  it("exports only the venue, pair, spending units, side and exact amount", () => {
    const connectedVenue = { ...venue, mainAddress: "not-for-export" };
    const signedInput = { ...buy, signature: "not-for-export" };
    const file = makeWalletDraftFile(connectedVenue, market, signedInput);
    expect(file).toEqual({
      format: "orderbook-simple-draft-v1", ...venue, marketId: market.id,
      baseId: "native", quoteId: "local:7", payId: "local:7", payDecimals: 6, side: "buy", amount,
    });
    expect(readWalletDraftFile(JSON.stringify(file), venue, market)).toEqual({ kind: "ready", draft: buy });
  });

  it("retains the base coin and its precision for a sell with local decimal separators", () => {
    const file = makeWalletDraftFile(venue, market, { side: "sell", typed: "0,000000000007" });
    expect(file).toMatchObject({ payId: "native", payDecimals: 12, amount: "0.000000000007" });
    expect(readWalletDraftFile(JSON.stringify(file), venue, market))
      .toEqual({ kind: "ready", draft: { side: "sell", typed: "0.000000000007" } });
  });

  it.each([
    ["genesisHash", "0x" + "ab".repeat(32)], ["pallet", "AnotherPallet"], ["venueId", 3],
  ])("refuses a draft from a different %s", (key, value) => {
    expect(readWalletDraftFile(JSON.stringify({ ...saved(), [key]: value }), venue, market).kind).toBe("wrongVenue");
  });
  it.each([
    ["marketId", "new-market"], ["baseId", "local:9"], ["quoteId", "local:9"],
    ["payId", "native"], ["payDecimals", 8],
  ])("refuses to reinterpret a different %s", (key, value) => {
    expect(readWalletDraftFile(JSON.stringify({ ...saved(), [key]: value }), venue, market).kind).toBe("wrongMarket");
  });
  it.each(["", "0", "-3", "Infinity", "1e3", "0.0000001", "9".repeat(39), "5".repeat(101)])(
    "refuses an amount that cannot be carried in the spending coin (%s)", typed => {
      expect(makeWalletDraftFile(venue, market, { ...buy, typed })).toBeNull();
      expect(readWalletDraftFile(JSON.stringify({ ...saved(), amount: typed }), venue, market).kind).toBe("invalid");
    }
  );
  it.each([{ side: "exchange" }, { format: "another-file" }, { amount: 1.25 }])(
    "rejects an unsupported file field (%j)", change => {
      expect(readWalletDraftFile(JSON.stringify({ ...saved(), ...change }), venue, market).kind).toBe("invalid");
    }
  );
  it.each(["null", "{broken", " ".repeat(4097)])("rejects an unreadable file", text => {
    expect(readWalletDraftFile(text, venue, market).kind).toBe("invalid");
  });
});
