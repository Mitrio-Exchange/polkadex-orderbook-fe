import type { BridgeTokenConfig } from "@/config/bridge";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { readBridgeTerms } from "./terms";

/** Stop unless the send follows the rules as they are now, and the fee is the one the person saw. */
export async function checkAgreedTerms(token: BridgeTokenConfig, inbound: boolean, amount: bigint, shownFee: bigint): Promise<void> {
  const { fee, least, most } = await readBridgeTerms(token, inbound);
  if (fee !== shownFee || amount < least || (most !== null && amount > most)) throw new BridgeStopped("changed");
}
