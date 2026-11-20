/**
 * Coins sent out of the exchange that the user must still collect: the claim
 * step (components/wallet/ReadyToClaim.tsx, lib/wallet/claims.ts, the
 * withdraws provider).
 *
 * docs/UX.md 6.1 says never "claim" or "withdrawal" in Simple; 3.3 calls the
 * step collecting. Counts arrive as text so every variant is checked.
 *
 * "MAY", NOT "ALWAYS". The venue's verifiers pay a leaf on their own while a
 * lane is open, unsigned and with no fee (src/venue/README.md, ruling 74; UX.md
 * 3.3), but this app does not read that state yet (src/venue/claims.ts is
 * wired in sprint 8) and nothing here has seen it happen live. A send the
 * verifiers do not pay shows Collect here, and collecting by hand costs a
 * network fee. So the sentence before sending says the user may need to.
 */
import { TERMS, inSentence } from "./terms";

const collect = inSentence(TERMS.collect);

export const COLLECT = {
  /* Not "on their way": a collect step, its fee and a possible return remain. */
  notReadyOne: `Your coins are not ready to ${collect} yet.`,
  notReadyMany: (count: string) => `Coins from ${count} sends are not ready to ${collect} yet.`,
  wait: `When they are ready, you can ${collect} them here. Then they go to your wallet.`,
  /*
    A dispute holds the coins (venue ruling 82, or a dispute on their own
    record). No time and no outcome is said: the dispute ends when governance
    decides, and it can end with the record revoked (review of sprint 10).
  */
  held: `A safety check is under way. You cannot ${collect} these coins for now. This page will say what happens next.`,
  /* Some sends are held and some only not ready yet: the held line would be untrue of the rest. */
  someHeld: "Some of them are in a safety check.",
  readyOne: `Your coins are ready to ${collect}.`,
  /* Counted in sends, so a count is never read as an amount of coins. */
  readyMany: (count: string) => `Coins from ${count} sends are ready to ${collect}.`,
  feeOne: (coin: string) => `${TERMS.confirmInWallet} once to ${collect} them. It costs a small ${coin} network fee.`,
  feeMany: (count: string, coin: string) =>
    `You confirm in your wallet ${count} times, once for each send. Each costs a small ${coin} network fee.`,
  /* The fee coin is not known: say so in words, never print an empty name. */
  feeOneCoinUnknown: `${TERMS.confirmInWallet} once to ${collect} them. It costs a small network fee.`,
  feeManyCoinUnknown: (count: string) =>
    `You confirm in your wallet ${count} times, once for each send. Each costs a small network fee.`,
  /** Said before sending and on the Send to wallet page: the step that follows. */
  afterSend: `You may need to ${collect} your coins in ${TERMS.history} later. That costs a small network fee.`,
  collect: TERMS.collect,
  collecting: "Collecting...",
  connectToCollect: `Connect to ${collect}`,
  needsWallet: `You confirm in your wallet to ${collect} these coins.`,
  /* Toasts from the withdraws provider while collecting. */
  started: `Collecting your coins. ${TERMS.confirmInWallet}, then wait a few minutes.`,
  collected: "Your coins are now in your wallet.",
  noWallet: `Connect your wallet to ${collect} these coins.`,
  nothingReady: `Nothing here is ready to ${collect} now. Its status says why.`,
  failed: `We could not ${collect} these coins. Check your wallet, then try again.`,
} as const;
