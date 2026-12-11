import { describe, expect, it, vi } from "vitest";
import { CONNECT_WALLET } from "./connectWallet";
import { ORDER_OPTIONS } from "./orderOptions";
import { PRICE_DRAFT } from "./priceDraft";
import { PRICED_ORDER } from "./pricedOrder";
import { TERMS } from "./terms";

vi.mock("./terms", async importOriginal => {
  const original = await importOriginal<typeof import("./terms")>();
  return {
    ...original,
    TERMS: {
      ...original.TERMS,
      simple: "Quick",
      advanced: "Expert",
      simpleView: "Quick view",
      advancedView: "Expert workspace",
    },
  };
});

describe("market instructions after renaming the trading views", () => {
  it.each([
    ["wallet browser instructions", CONNECT_WALLET.mobileNote, TERMS.simple],
    ["review setting", ORDER_OPTIONS.skipReview, TERMS.advanced],
    ["review setting scope", ORDER_OPTIONS.skipHelp, TERMS.advancedView],
    ["mandatory review", ORDER_OPTIONS.skipHelp, TERMS.simple],
    ["draft introduction", PRICE_DRAFT.intro, TERMS.advanced],
    ["draft source", PRICE_DRAFT.source, TERMS.simple],
    ["draft replacement", PRICE_DRAFT.replace, TERMS.advanced],
    ["draft edits", PRICE_DRAFT.edits, TERMS.advanced],
    ["handoff button", PRICE_DRAFT.apply, TERMS.advanced],
    ["return button", PRICE_DRAFT.back, TERMS.simple],
    ["priced-order handoff", PRICED_ORDER.advanced, TERMS.advanced],
    ["priced-order replacement", PRICED_ORDER.replace, TERMS.advanced],
  ])("%s uses the current view name", (_case, text, name) => {
    expect(text).toContain(name);
  });

  it("names the handoff button when its wording changes independently of the view name", async () => {
    const label = "Open my draft";
    vi.resetModules();
    vi.doMock("./priceDraft", () => ({ PRICE_DRAFT: { ...PRICE_DRAFT, apply: label } }));
    try {
      const { PRICED_ORDER: messages } = await import("./pricedOrder");
      expect(messages.advanced).toContain(label);
      expect(messages.replace).toContain(label);
    } finally {
      vi.doUnmock("./priceDraft");
      vi.resetModules();
    }
  });
});
