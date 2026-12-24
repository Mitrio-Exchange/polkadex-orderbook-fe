/**
 * Unlocking this device's trading key (components/account/UnlockModal.tsx,
 * lib/account/lockState.ts).
 *
 * The prompt said "Your trading key is encrypted on this device" while the
 * default key is stored with an empty password (review 2026-11-18, 3.2 S2). It
 * now says only what is true: the key is in this browser, it can trade within
 * the device's limits, and it cannot send funds out (PRODUCT.md D7).
 */
import { TERMS } from "./terms";

export const UNLOCK = {
  title: `Unlock ${TERMS.thisDevice.toLowerCase()}`,
  connect: "Connect a wallet to do this.",
  read: `Unlock ${TERMS.thisDevice.toLowerCase()} to see your orders and balances.`,
  readPurpose: "see your orders and balances",
  write: `Unlock ${TERMS.thisDevice.toLowerCase()} to use its key.`,
  wrongWallet: "This key belongs to a different wallet. Choose the wallet you used to set it up.",
  stored: "This device's key is kept in this browser.",
  limits: "It can trade within this device's limits. It cannot send funds out.",
  prompt: (purpose: string) => `Enter its password to ${purpose}.`,
  password: "Password",
  placeholder: "This device's password",
  notNow: "Not now",
  unlock: "Unlock",
  /* Also shown to a connected user, so it must not say "connect" (review of sprint 2). */
  noDevice: `${TERMS.thisDevice} is not set up to trade yet. Set it up first.`,
  locked: `${TERMS.thisDevice} is locked. Enter its password to go on.`,
  nothingToUnlock: `${TERMS.thisDevice} has no key to unlock.`,
  wrongPassword: "That password did not work. Try again.",
} as const;
