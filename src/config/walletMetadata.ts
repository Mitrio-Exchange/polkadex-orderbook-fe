import { BRAND } from "./brand";

/**
 * The two values the EVM wallet stack is configured with, decided here so they
 * can be tested without constructing the whole wagmi config.
 *
 * BOTH WERE WRONG IN EVERY BUILD UNTIL 2026-09-29.
 *
 * 1. The project id. wagmi.ts read `VITE_WALLETCONNECT_PROJECT_ID`. The env
 *    allowlist declares `PROJECT_ID` and injects it as `VITE_PROJECT_ID`, and
 *    `.env` uses bare names, so the name the code asked for never existed. The
 *    bundle said `projectId=""`, and "empty disables bridge execution" is the
 *    documented behaviour - so the bridge sat in preview mode on every deploy
 *    while `.env` carried a valid 32-character id. Config that nothing reads,
 *    again (the maintenance switch was the same defect a week earlier).
 *
 * 2. The metadata URL. It came from `APP_URL`, which OFE's env file sets to
 *    OFE's own testnet host, so this app told every wallet it was a different
 *    site. WalletConnect's verification compares that URL with the page it is
 *    actually running on; a mismatch is what makes a wallet warn that a dapp may
 *    be impersonating another. Learnings 9.6: in the browser, ask the browser.
 *
 * Import-free apart from the brand config.
 */

/**
 * The origin to declare to wallets: the page's own.
 *
 * Falls back to the brand domain only when there is no usable origin at all,
 * which in this SPA means a test or a server context - never a real page.
 */
export const walletMetadataUrl = (origin: string | null | undefined): string =>
  origin && /^https?:\/\/[^/]+$/.test(origin) ? origin : `https://${BRAND.domain}`;

/** The WalletConnect / Reown project id, or "" when there is none. */
export const bridgeProjectId = (value: string | null | undefined): string =>
  (value ?? "").trim();
