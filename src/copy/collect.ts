/**
 * Coins sent out of the exchange to the user's wallet, and collecting them by
 * hand when the network has not (components/wallet/ReadyToClaim.tsx,
 * lib/wallet/claims.ts, the withdraws provider).
 *
 * docs/UX.md 6.1 says never "claim" or "withdrawal" in Simple; 3.3 calls the
 * step collecting. Counts arrive as text so every variant is checked.
 *
 * THE NETWORK SENDS A READY SEND. The venue's verifiers pay a leaf on their own
 * while a lane is open, unsigned and with no fee (src/venue/README.md, ruling
 * 74; UX.md 3.3), and the #39 harness saw it on the testnet: in its
 * 80-withdraw spec (run 8, 18 Nov) a send went from pending to collected in
 * about 85 seconds with nothing asked of the user. So a ready send says the
 * network is sending it, and collecting by hand stays as the fallback, with its
 * fee. A send that is not ready says only that (wait), and a held one says why
 * (held): verifiers pay only while a lane is open, and a held send may be
 * revoked. The time a larger send waits is said only when the network shows both the
 * block it opens at and how long a block takes (lib/chain/blockWait.ts).
 */
import { TERMS, inSentence } from "./terms";

const collect = inSentence(TERMS.collect);

const manualCollection = `If they do not arrive, you can ${collect} them yourself.`;

export const COLLECT = {
  /* Not "on their way": the network has not started to send them. */
  notReadyOne: `Your coins are not ready yet. You do not need to ${collect} them yourself.`,
  notReadyMany: (count: string) => `Coins from ${count} sends are not ready yet. You do not need to ${collect} them yourself.`,
  wait: "When they are ready, the network sends them to your wallet. There is nothing to do.",
  /* `time` comes from the network's own values (copy/wait.ts). A dispute can make it longer. */
  waitTime: (time: string) => `Larger sends wait for an extra check. The wait is ${time}, or longer if a safety check starts.`,
  /*
    A dispute holds the coins (venue ruling 82, or a dispute on their own
    record). No time and no outcome is said: the dispute ends when governance
    decides, and it can end with the record revoked (review of sprint 10).
  */
  held: `A safety check is under way. You cannot ${collect} these coins for now. This page will say what happens next.`,
  /* Some sends are held and some only not ready yet: the held line would be untrue of the rest. */
  someHeld: "Some of them are in a safety check.",
  /* Only a ready send: the network pays it while its lane is open (ruling 74). */
  readyOne: "The network is sending your coins to your wallet.",
  /* Counted in sends, so a count is never read as an amount of coins. */
  readyMany: (count: string) => `The network is sending coins from ${count} sends to your wallet.`,
  feeOne: (coin: string) => `${manualCollection} ${TERMS.confirmInWallet} once. It costs a ${coin} network fee.`,
  feeMany: (count: string, coin: string) =>
    `${manualCollection} You confirm in your wallet ${count} times, once for each send. Each costs a ${coin} network fee.`,
  /* The fee coin is not known: say so in words, never print an empty name. */
  feeOneCoinUnknown: `${manualCollection} ${TERMS.confirmInWallet} once. It costs a network fee.`,
  feeManyCoinUnknown: (count: string) =>
    `${manualCollection} You confirm in your wallet ${count} times, once for each send. Each costs a network fee.`,
  /** Said before sending, on the Send to wallet page and after a send is received. */
  afterSend: "The network sends your coins to your wallet. You do not need to do anything.",
  /** Said beside afterSend: collecting by hand is the fallback, and it has a fee. */
  fallback: `If they do not arrive, ${collect} them in ${TERMS.history}. That costs a network fee.`,
  /* The button on a ready send: the network is sending it, so collecting is the user's choice. */
  collectYourself: `${TERMS.collect} them yourself`,
  estimatedFee: (amount: string, coin: string) => `Estimated fee: ${amount} ${coin}`,
  feeShort: (amount: string, coin: string) => `You need ${amount} ${coin} more in your wallet for the fee.`,
  readingFee: "Checking the fee for this wallet...",
  quoteFailed: "We could not check the fee. Try again.",
  quoteChanged: "The send or its fee changed. Check the fee again.",
  retryFee: "Check fee again",
  afterReview: `Check the send in ${TERMS.history} first.`,
  uncertain: `We could not confirm the call. Check ${TERMS.history} before you try again.`,
  checkedCall: `The network confirmed the call. Check ${TERMS.history} for the coins.`,
  partial: `Some calls went through. Check ${TERMS.history} before you try again.`,
  collecting: "Collecting...",
  connectToCollect: `Connect to ${collect}`,
  needsWallet: `You only need your wallet if you ${collect} the coins yourself.`,
  /* The toast from the withdraws provider while collecting. */
  failed: `We could not ${collect} these coins. Check your wallet, then try again.`,
} as const;
