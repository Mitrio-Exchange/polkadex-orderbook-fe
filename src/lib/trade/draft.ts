import type { OrderOptions } from "./orderOptions";

export type SimpleDraft = { side: "buy" | "sell"; typed: string };
// A limit order's options are optional here: a draft without them is good until cancelled.
export type AdvancedDraft = { side: "Bid" | "Ask"; amount: string; price: string; type: "LIMIT" | "MARKET" } & Partial<OrderOptions>;
