/**
 * What History says for each deposit and withdrawal, by the plain kind
 * `lib/wallet/transferStatus.ts` reads from its status (story R1, sprint 10).
 *
 * The venue service's status ("DISPUTED: the slow lane waits for a dispute on
 * an earlier snapshot") is never shown: lanes, blocks and snapshots are not a
 * beginner's words. No sentence says when: a block number is not a time, and the
 * collect panel says about how long when the network shows it.
 */
import type { TransferStatusKind } from "@/lib/wallet/transferStatus";

import { COLLECT } from "./collect";
import { TERMS, inSentence } from "./terms";

const collect = inSentence(TERMS.collect);

// Stored by previous releases. Match this exact text when reading the old notice.
export const LEGACY_FAILED_NOTICE = "This did not go through.";
export const LEGACY_COLLECTED_NOTICE = "Your coins are in your wallet.";
export const LEGACY_EXPIRED_NOTICES: readonly string[] = [
  "This send was undone. The coins are back in Ready to trade.",
  "Time to collect has run out. We do not know if the coins are back in your funds.",
];

export const TRANSFER_STATUS: Record<TransferStatusKind, string> = {
  collected: "A collection was seen. The wallet payment still needs a check.",
  /* The network pays a ready send (ruling 74); collecting it by hand stays on the panel above. */
  ready: "On the way to your wallet. Nothing to do.",
  notReady: "Not ready yet. The network sends it when it is ready.",
  requested: "The exchange has your request. The network sends your coins when they are ready.",
  /* The same sentence the collect panel shows for a held send. */
  held: COLLECT.held,
  /*
    Governance revoked the send's record and a recovery record holds it. What
    that means for the user is not confirmed (V10), so no outcome is said.
  */
  revoked: `A safety check stopped this send. You cannot ${collect} it for now. This page will say what happens next.`,
  /* Coins nobody collected are credited back (#426). Not proof that this one is back already. */
  expired: `Time to ${collect} has run out. The coins go back to your balance on the exchange. Check ${TERMS.funds}.`,
  added: `Your coins are ${inSentence(TERMS.readyToTrade)}.`,
  adding: "The network has it. The exchange has not added it yet.",
  failed: `${LEGACY_FAILED_NOTICE} Check your balance in ${TERMS.funds}.`,
  /* An unknown status is said in words, never printed as it arrived. */
  unknown: "We do not know where this stands yet.",
};
