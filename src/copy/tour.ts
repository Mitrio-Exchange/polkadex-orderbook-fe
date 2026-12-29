/**
 * The first-run walk-through (src/lib/onboarding/tour.ts decides which step shows).
 *
 * Plain words for a ten-year-old (docs/UX.md 6), and only true ones: Funds still
 * shows what is in your wallet apart from what is ready to trade, so the walk-through
 * never says there is one place for your money (review 2026-11-18, C12).
 */
import { TERMS } from "./terms";

export const TOUR = {
  cannotSave: "This browser could not save your choice. The guide may show again next time.",
  step: (step: number | string, total: number | string) => `Step ${step} of ${total}`,
  close: "Close this guide",
  show: "Show guide",
  cannotSaveReopen: "This browser could not save your choice. You can open the guide again next time.",
  connectTitle: "Connect your wallet to start",
  beforeSetup: "Choose a wallet to set up this device. Check each request in your wallet before you agree.",
  /** The runtime batches the two setup steps: one confirmation. */
  once: "Confirm once in your wallet to set up this device.",
  /** The runtime does not batch them: two confirmations the first time. */
  twice: "The first time, confirm twice in your wallet to set up this device.",
  afterSetup: "After that, trades here do not ask your wallet.",
  fundTitle: `${TERMS.addFunds} to trade with`,
  fundBody: "Move coins from your wallet, or bring them from another network. Then they are ready to trade.",
  tradeTitle: "Make your first trade",
  /** True once this device is set up, so only this step says the wallet stays shut. */
  tradeBody: "Pick a coin, type an amount and confirm. This device does it, so your wallet stays shut.",
  goToMarkets: "Go to markets",
  lookAround: "Look around first",
} as const;
