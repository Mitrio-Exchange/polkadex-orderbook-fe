# Rebranding

The product has had four names. Every rename so far cost a sweep through the
code; this build is arranged so the next one is a handful of single-file edits,
each checked by a guard.

| To change | Edit | Checked by |
|---|---|---|
| Product name, short name, domain, wallet prompt name, tagline | `src/config/brand.ts` (`BRAND`) | `scripts/check-brand.sh`: the name may appear nowhere else in `src` |
| Chain name | `src/config/brand.ts` (`CHAIN.name`) | `brand.test.ts` |
| The venue's native token symbol and decimals | `VENUE_NATIVE_SYMBOL`, `VENUE_NATIVE_DECIMALS` in the deployment's env (per chain, so per deployment). `CHAIN.nativeSymbol` is only for copy outside the venue: the bridge and the faucet | `src/venue/config.test.ts` |
| Colours (both themes, red-up) | the tokens at the top of `src/index.css` | `scripts/check-brand-assets.sh` reads the accent from there |
| Logo | `src/components/layout/Logo.tsx`, then redraw `public/favicon.svg`, `brand/icon-source.svg`, `brand/og.svg` and re-export the PNGs (`brand/README.md`) | `scripts/check-brand-assets.sh`: every image must carry the mark's paths, the accent and the name |
| Words for concepts ("Add funds", "Send to wallet", "price guard") | `src/copy/terms.ts` | the copy tests |
| Any sentence | the copy deck in `src/copy/` (one file per area, for example `simpleTrade.ts`) | `src/copy/copy.test.ts`: word and syllable caps, jargon and promise checks |
| Old names that must never come back | `PATTERN` in `scripts/check-brand.sh` and `RETIRED` in `scripts/check-brand-assets.sh` | those guards |

Steps for a rename:

1. Add the old name to both retired lists first.
2. Change `BRAND` (and `CHAIN` if the chain changed).
3. Change the colour tokens; keep the contrast ratios in their comments true.
4. Redraw the logo and the three derived images; re-export the PNGs.
5. Run `yarn guards` and `yarn test`. Fix what they name.
6. Update the deploy host in `deploy/nginx.conf.example`.

Outside the code, a rename also touches: the legal entity text in
`src/config/legal.ts`, `BRAND.tagline` (it says "cross-chain"; drop that if the
bridge is off), the Sentry project name, and the WalletConnect (Reown) project's
allowed domains.

What does not change in a rename: the venue's identifiers (market ids, asset
ids, the pallet name), which are protocol values read from the chain and the
gateway, never typed in screens.
