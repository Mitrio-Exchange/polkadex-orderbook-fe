import type { KeyringPair } from "@polkadot/keyring/types";

/**
 * The keyring pair for an address, or undefined. NEVER throws.
 *
 * `wallet.getPair` is TYPED `KeyringPair | undefined`, and every caller in this
 * app was written against that type: `if (!pair) ...`. It does not behave that
 * way. It forwards to @polkadot/ui-keyring, whose `getPair` throws
 * "Unable to retrieve keypair '<address>'" when the key is not in this
 * browser (and "Keyring not initialised" before load). So the `!pair`
 * branches never ran, and:
 *
 *   - `useSigningGate` calls it DURING RENDER, so a selected trading account
 *     whose key lives in another browser (registered on chain, visible
 *     everywhere, key in one browser only) crashed the Trade page, Transfer
 *     page and both cancel buttons instead of showing the gate's own
 *     "key is in another browser" message
 *   - the four signing hooks surfaced the raw keyring error, not their own
 *   - Export on the Trading Accounts page threw inside a click handler, so the
 *     button appeared to do nothing
 *
 * Use this instead of `wallet.getPair` everywhere; a source scan enforces it.
 */
export const pairOrUndefined = (
  wallet: { getPair(address: string): KeyringPair | undefined } | null | undefined,
  address: string | null | undefined
): KeyringPair | undefined => {
  if (!wallet || !address) return undefined;
  try {
    return wallet.getPair(address) ?? undefined;
  } catch {
    return undefined;
  }
};
