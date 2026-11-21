/**
 * The Send to wallet choices (`/wallet/withdraw`).
 *
 * It said the only way out was a bridge to another chain (review 2026-11-18,
 * 2.2 stuck point 9), which is wrong for someone who wants coins back in the
 * same wallet. The one-screen flow is sprint 8 (story A6); these are the words
 * for the choices that exist today.
 */
import { TERMS } from "./terms";
import { COLLECT } from "./collect";

export const SEND_TO_WALLET = {
  title: TERMS.sendToWallet,
  subtitle: "Move coins you are not trading back to your wallet.",
  connect: "Connect your wallet to send coins to it",
  order: "Coins go to your wallet first. From there you can move them to another network.",
  toWallet: "To your wallet",
  toWalletDetail: (chain: string) => `Your coins stay on ${chain}, in this wallet.`,
  send: TERMS.sendToWallet,
  otherNetwork: "Then, if you want, another network",
  otherNetworkDetail: "Move coins from your wallet to a coin on another network.",
  choose: "Choose network",
  /* The same sentences the send form shows (COLLECT.afterSend, COLLECT.fallback). */
  collect: COLLECT.afterSend,
  collectFallback: COLLECT.fallback,
} as const;
