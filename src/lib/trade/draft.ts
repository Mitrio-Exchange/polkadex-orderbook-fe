export type SimpleDraft = { side: "buy" | "sell"; typed: string };
export type AdvancedDraft = { side: "Bid" | "Ask"; amount: string; price: string; type: "LIMIT" | "MARKET" };
