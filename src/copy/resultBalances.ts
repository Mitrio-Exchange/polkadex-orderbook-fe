import { TERMS } from "./terms";

export const RESULT_BALANCES = {
  title: "Your trading funds",
  detail: "At the last check. This does not include coins in your wallet.",
  free: TERMS.readyToTrade,
  reserved: TERMS.inWaitingTrades,
  loading: "Checking your trading funds...",
  failed: "We could not read your funds. Your trade result has not changed.",
  behind: "Your funds are still updating. Check again in a moment.",
  locked: "Unlock this device to check your funds.",
  changed: "This result is for another wallet or key.",
  retry: "Check funds again",
  unlock: "Unlock to check funds",
  purpose: "check your funds",
} as const;
