import { describe, expect, it } from "vitest";

import { afterConnectPath } from "./afterConnect";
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
