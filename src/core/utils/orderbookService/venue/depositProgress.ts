import type { VenueRest } from "@/venue/rest";
import { parseHealth } from "@/venue/wire";
import { transferDeadline } from "./transferDeadline";

// This is the configured node's report, not an independently verified credit
// receipt: public health does not bind its nonce to a wallet, pallet or genesis.
export async function readDepositProgress(rest: Pick<VenueRest, "health">, nonce: string, signal?: AbortSignal): Promise<"waiting" | "applied"> {
  if (!/^[1-9][0-9]{0,19}$/.test(nonce) || BigInt(nonce) >= (1n << 64n)) throw new Error("Invalid transfer reference");
  const health = parseHealth(await transferDeadline(stop => rest.health(stop), 5_000, signal), "deposit progress");
  return BigInt(health.last_ingress_nonce) >= BigInt(nonce) ? "applied" : "waiting";
}
