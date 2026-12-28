import type { ApiPromise } from "@polkadot/api";
import type { Codec } from "@polkadot/types/types";
import { palletKey } from "./palletKey";

export const HALT_TIMEOUT_MS = 1_500;
export const HALT_KEEP_MS = 10_000;

/**
 * Whether the network has recorded that the exchange stopped. The exchange's own health check has no
 * field for it. null claims neither state: a failed, slow or unreadable read, or a runtime without
 * the flag. It never rejects, and a caller that must know treats null as unknown.
 */
export const readHalted = async (ready: () => Promise<ApiPromise>, pallet: string): Promise<boolean | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = async (): Promise<boolean | null> => {
    const api = await ready();
    const flag = (api.query as unknown as Record<string, { halted?: () => Promise<Codec> } | undefined>)[palletKey(pallet)]?.halted;
    const value = flag ? (await flag()).toJSON() : null;
    return typeof value === "boolean" ? value : null;
  };
  try {
    return await Promise.race([read(), new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), HALT_TIMEOUT_MS); })]);
  } catch {
    return null;
  } finally { clearTimeout(timer); }
};

/** One answer for a short time, so a slow network does not hold up each order. */
export const haltReader = (ready: () => Promise<ApiPromise>, pallet: string) => {
  let last: { at: number; value: Promise<boolean | null> } | null = null;
  return (): Promise<boolean | null> => {
    const now = Date.now();
    if (!last || now < last.at || now - last.at >= HALT_KEEP_MS) last = { at: now, value: readHalted(ready, pallet) };
    return last.value;
  };
};
