import { describe, expect, it } from "vitest";

import { afterConnectPath, originMarket } from "./afterConnect";
import { TRADE, WALLET } from "@/lib/routes/wallet";

describe("where connecting ends", () => {
  it("keeps someone on the page they started from", () => {
    for (const path of [TRADE.trading("DOTUSDT"), TRADE.markets, "/swap", WALLET.deposit, WALLET.root, WALLET.accounts]) {
      expect(afterConnectPath(path, "PDEXUSDT")).toBeNull();
    }
  });

  it("takes someone with no page of their own to the landing market", () => {
    // Positive twin of the nulls above: the same function does navigate.
    expect(afterConnectPath("/", "PDEXUSDT")).toBe(TRADE.trading("PDEXUSDT"));
    expect(afterConnectPath("/trading", "PDEXUSDT")).toBe(TRADE.trading("PDEXUSDT"));
  });
});

/*
  Sprint 4 (story A3): the device is set up for the coin of the market the user
  came from, so setup must know which market that was.
*/
describe("the market someone came from", () => {
  it("is the market in the trade page's address", () => {
    expect(originMarket(TRADE.trading("DOTUSDT"), "PDEXUSDT")).toBe("DOTUSDT");
    expect(originMarket(TRADE.trading("local%3A2-local%3A7"), "PDEXUSDT")).toBe("local:2-local:7");
  });

  it("uses the market when the trade path has mixed case or a trailing slash", () => {
    expect(originMarket("/Trading/native-local%3A7/", "")).toBe("native-local:7");
  });

  it("is the landing market from any page that names no market", () => {
    for (const path of ["/", "/trading", "/trading/", WALLET.root, TRADE.markets]) {
      expect(originMarket(path, "PDEXUSDT")).toBe("PDEXUSDT");
    }
  });
});
