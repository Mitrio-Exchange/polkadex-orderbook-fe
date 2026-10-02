# Sprint 4

**Opened and closed 2026-10-02.**

## Goal

> What MFE sends and reads matches what the backend actually sends and
> verifies, and nothing live can silently stop.

Sprint 3 made the round trip possible. Sprint 4 checked it against the other
side of every wire: the engine's Rust structs, the server's signature checks,
and the libraries' real behaviour rather than their types. Most fixes were
already made in OFE after MFE forked on 2026-08-07; several were not, and four
were MFE's alone.

## Delivered

Each item has tests that fail against the previous code (proved by planting
the old version back), and the full suite, typecheck and guards passed at every
commit.

| Commit | What a user would have hit |
|---|---|
| `31a1b5a` | Live order events read by the wrong field names: new orders never appeared in Open Orders live, and no fill or cancel notice ever fired. |
| `f605d0e` | Enkrypt could not place, cancel or withdraw at all (`type is not bytes`). `getSigner` typed, not `any`. |
| `b5c5609` | Every trading-to-funding transfer failed at the server's parse: the amount was sent as a number into a `String` field, hidden by an `as never` cast. |
| `73634c2` | One balance, trade or transaction event for an asset unknown at startup ended that live stream for the session. |
| `6ff7347` | After about 30 seconds offline (a laptop sleep), every live stream died until reload. Now retries forever with a capped backoff and refetches snapshots on reconnect. |
| `01a0e63` | Instant fills announced nothing; partial-fill check compared strings ("10" > "9" is false); notices fired from inside a pure updater; every notice twice; filled size reported as the placed size. |
| `c6c00cb` | A trading account whose key is in another browser crashed the Trade page instead of explaining. The keyring throws where its type says `undefined`. |
| `cbbada2` | `ETHUSDT` opened `WETH/USDT`; a stale or mistyped link opened a different, tradeable market. The not-found screen was unreachable. |
| `3e308a0` | One market's failed ticker blanked every market's price; unknown 24h change shown as 0.00%, or +Infinity%. |
| `354badb` | Corrupt localStorage for the remembered account stopped the app rendering. |

UX learnings added or extended: 1.4 (MM case), 5.13, 7.2b (rules 5 and 6),
7.2d (MM addendum), 7.2e, 7.9.

## Found in self-review

Removing the first-market fallback (`cbbada2`) also removed what had been
quietly rescuing every link to a pair the network does not list. Onboarding's
last step navigated to a hard-coded `/trading/PDEXUSDT` rather than the
configured landing pair; it now uses `LANDING_PAGE` like the nav and the `/`
redirect. The consequence to know before a demo: **`LANDING_PAGE` must name a
pair that testnet actually lists.** If it does not, the app now says "We could
not find the market" on its landing page, where before it silently showed
whichever market came first.

## Checked and not a defect

- **Balance, trade and transaction event shapes** match the engine's structs
  (`AssetId` serialises as `{"asset": "..."}`). Only the Order event was wrong.
- **Deposits not polling.** The live transaction stream writes the same query
  keys, and the reconnect refetch covers gaps.

## Not done, carried forward

1. **Nothing on screen says "reconnecting".** Streams now recover, but during
   an outage the screen still looks like a quiet market (learnings 7.2e,
   rule 1). P1.
2. **Book sequence numbers are ignored.** A single diff dropped while the
   socket stays up is not detected; only reconnects trigger a refetch. Gap
   detection on `BookUpdateEvent.i` would close it. P2.
3. **Markets list shows `0` for an unpriced market's last price and volume**
   (`useMarkets`, `?? 0`, by an explicit comment). Same 1.4 class as the
   ticker fix. P2.
4. **The remembered trading account is not checked against the accounts this
   browser holds.** No longer harmful (the gate explains a key held
   elsewhere), but the selection should not default to an account that cannot
   sign here. P3.
5. **OFE's optional fill chime** was not ported; it is a feature, not a fix.
6. **None of this has run against testnet.** The sandbox cannot reach the
   testnet hosts. The demo walkthrough on the Mac is the first live check,
   and the Enkrypt, withdraw and order-event fixes are the ones to watch.
