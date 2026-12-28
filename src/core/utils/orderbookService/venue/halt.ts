import type { ApiPromise } from "@polkadot/api";
import type { Codec } from "@polkadot/types/types";
import { palletKey } from "./palletKey";

export const HALT_TIMEOUT_MS = 1_500;
export const HALT_KEEP_MS = 10_000;
export const HALT_OLD_MS = 30_000;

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

/** One answer for a short time, so a slow network does not hold up each order. While a new read runs,
 *  the answer before it stands, unless that one is old (a page that slept). */
export const haltReader = (ready: () => Promise<ApiPromise>, pallet: string) => {
  let started: number | null = null;
  let running: Promise<boolean | null> | null = null;
  let last: { at: number; value: boolean | null } | null = null;
  return (): Promise<boolean | null> => {
    const now = Date.now();
    if (!running && (started === null || now < started || now - started >= HALT_KEEP_MS)) {
      started = now;
      running = readHalted(ready, pallet).then((value) => { last = { at: now, value }; running = null; return value; });
    }
    if (running && (!last || now < last.at || now - last.at >= HALT_OLD_MS)) return running;
    return Promise.resolve(last!.value);
  };
};
