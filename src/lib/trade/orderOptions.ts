// A limit order's options as the venue takes them (api.md section 5.1): a time in force, post-only
// and an expiry in Unix milliseconds. Import-free apart from the copy, so it is tested alone.
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";

export type Tif = "gtc" | "ioc" | "fok";
export const TIFS: Tif[] = ["gtc", "ioc", "fok"];
export type Expiry = keyof typeof O.expiries;
export const EXPIRIES = Object.keys(O.expiries) as Expiry[];
const AFTER_MS: Record<Exclude<Expiry, "never">, number> = {
  "10m": 10 * 60_000, "1h": 3_600_000, "1d": 86_400_000, "7d": 7 * 86_400_000,
};
export type OrderOptions = { tif: Tif; postOnly: boolean; expiry: Expiry };
export const DEFAULT_OPTIONS: OrderOptions = { tif: "gtc", postOnly: false, expiry: "never" };

// Only a good until cancelled order can rest, so only it may be post only or carry an expiry.
export const settleOptions = (o: Partial<OrderOptions>): OrderOptions => {
  const tif = o.tif ?? "gtc";
  return tif === "gtc"
    ? { tif, postOnly: o.postOnly ?? false, expiry: o.expiry ?? "never" }
    : { tif, postOnly: false, expiry: "never" };
};

/** The expiry a request carries, counted from when it is sent; null is none. */
export const expiryAt = (expiry: Expiry, now: number): number | null =>
  expiry === "never" ? null : now + AFTER_MS[expiry];

/** The options as the order service takes them, the expiry fixed at the moment of sending. */
export const requestOptions = (o: Partial<OrderOptions>, now: number) => {
  const { tif, postOnly, expiry } = settleOptions(o);
  return { tif, postOnly, expiresAtMs: expiryAt(expiry, now) };
};

export type OrderResult = keyof typeof O.result;
type Reported = Exclude<OrderResult, "restingPart">;

/** What the order did, from the write's own reply: a resting order that already traded some is part done. */
export const orderResult = (s: { outcome: Reported; base: string }): OrderResult =>
  s.outcome === "resting" && /[1-9]/.test(s.base) ? "restingPart" : s.outcome;

/** What the order did, in the Advanced form's words. */
export const orderResultText = (result: OrderResult): string => O.result[result];
