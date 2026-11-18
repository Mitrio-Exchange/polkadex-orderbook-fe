// A limit order's options as the venue takes them (api.md section 5.1): a time in force and
// post-only. Import-free apart from the copy, so it is tested alone.
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";

export type Tif = "gtc" | "ioc" | "fok";
export const TIFS: Tif[] = ["gtc", "ioc", "fok"];
export type OrderOptions = { tif: Tif; postOnly: boolean };
export const DEFAULT_OPTIONS: OrderOptions = { tif: "gtc", postOnly: false };

// Only a good-till-cancelled order can rest, so only it may be post-only.
export const settleOptions = (o: Partial<OrderOptions>): OrderOptions => {
  const tif = o.tif ?? "gtc";
  return tif === "gtc" ? { tif, postOnly: o.postOnly ?? false } : { tif, postOnly: false };
};

/** What the order did, from the write's own reply, in the Pro form's words. */
export const orderResultText = (outcome: keyof typeof O.result): string => O.result[outcome];
