# Parity with OFE

**Re-measured 2026-08-07**, after the fork. The previous version of this file
was written 2026-08-06 against a codebase that has since changed substantially;
this one is measured, not remembered.

Method: OFE's route and component surface audited in full
(`apps/hestia/src/app/**`, `src/components/**`); MM's measured by grep for the
same capabilities in `src/pages` and `src/components`. **`src/core` having a
hook does not count** - MM vendored OFE's whole data layer, so nearly every
capability exists in `src/core` and is simply not reachable by a user. Parity is
about what a person can DO.

## The headline

MM can place an order. **MM cannot cancel one.** That is not a missing feature,
it is a trap: the app lets a user create an obligation it gives them no way to
retract. Everything else on this list is less urgent than that.

## Blocking - a trader cannot really use MM without these

| Capability | OFE | MM | Notes |
|---|---|---|---|
| Cancel order (single) | `useCancelOrder`, Open Orders tab | **absent from the app** | Hook is in `src/core`, no caller. |
| Cancel all orders | `useCancelAllOrders` | **absent** | Same. |
| Chart | `GraphV2` + UDF datafeed gateway | **placeholder text** | `Trade.tsx` renders "Connect the TradingView datafeed". |
| Trading-account unlock (passcode) | `unlockAccount.tsx`, gates cancel/withdraw/export | **absent from the app** | Core has 9 files of it. A locked account will fail writes with no way to unlock. |
| Faucet | `/faucet`, gated by `ENABLE_FAUCET` | **absent** | MM is developed against testnet. Without it there is no way to get test funds in-app. |
| Proxy/trading-account management | add, remove, max-3 enforcement | **absent** | How a user acquires a trading account at all. |
| Account export / import | JSON + mnemonic, GDrive backup | **absent** | Custody escape hatch. Non-negotiable for self-custody. |

## Significant - present in OFE, missing in MM

| Capability | OFE | MM |
|---|---|---|
| Notifications centre | `NotificationsModal`, grouped, unread badge | absent (26 core files unused) |
| CSV export | per-tab on `/history` | absent |
| Funding to trading transfer | `/transfer/[id]`, 3 modes | route exists, `useAssetTransfer` has no caller |
| Ready-to-claim withdrawals | `/transfer` tab | absent |
| Order-book click-to-fill | `orderbookFill.tsx` | absent |
| Move-and-trade auto top-up | `useMoveAndTrade` | absent |
| Market/limit order types | Limit + Market tabs | Market only, in Simple mode |
| Favourites | star toggle, persisted, footer ticker | read-only star in Markets list |
| Rewards / LMP | `/rewards`, `/rewards/[id]` with claim | route exists, `useClaimReward` has no caller |
| Legal pages | 5 routes | absent |
| Maintenance mode | `/maintenance` + proxy redirect | absent |
| Geoblock page | `/accessDenied` | absent |

## Deliberately NOT at parity

| Capability | Decision |
|---|---|
| Marketing landing page | Dropped. AD-15 - `/` goes to the product. |
| `/cexOnRamp` | Skip. OFE gates it off on testnet as a "dead end"; it is mainnet-only and third-party. |
| Stop-limit orders | Skip. OFE ships it as a permanently `disabled` tab - a stub, not a feature. |
| Portfolio fiat valuation | Skip for now. OFE renders "unavailable" because no price source is wired; copying a stub is not parity. |
| `NEXT_PUBLIC_NATIVE_CHART` toggle | Skip. Deleted in OFE; there is one chart. |
| Hyperbridge iframe embed | Skip. Orphaned in OFE and pointed at a dead host (NXDOMAIN). |
| Product tour | MM is AHEAD. OFE uses driver.js on a localStorage flag; MM's is state-derived and tested. |
| Error states on lists | MM is AHEAD. Six lists distinguish failed from empty; OFE's do not, everywhere. |

## Where MM is ahead

Worth stating so parity is not read as "make MM like OFE in every respect":

- **Failed reads never render as empty** (six lists, `listState.ts`).
- **The walk-through is derived from chain state**, not a localStorage flag.
- **Config cannot silently be empty** - the app complains, loudly, naming keys.
- **Four build guards**, each proven by planting a violation.
- **No `process.env` in the data layer**, so config changes need a restart, not a
  rebuild.

## What parity actually costs

Seven blocking items and twelve significant ones. This is not one sprint. The
sequencing that matters:

1. **Cancel first.** It is the only item on the list where the current state is
   worse than having no feature at all.
2. **Then the account lifecycle** - proxy management, unlock, export. Without
   these a user cannot get a trading account or recover it, which makes
   everything downstream untestable by anyone but us.
3. **Then the faucet**, because it unblocks every other test on testnet.
4. **Then the chart**, which is large and visible but blocks nobody.

The rest is real but can follow the UX work rather than precede it.


## Re-measured 2026-08-09

Only the rows this session moved. Method unchanged: a hook existing in
`src/core` is not parity, a user being able to do the thing is.

| capability | OFE | MM before | MM now |
|---|---|---|---|
| Detect a wallet extension | yes | **no** | yes |
| Create a trading account | yes | **no** | yes, subject to PDEX for the fee |
| Unlock a locked trading account | yes | no | yes |
| Cancel a single order | yes | yes | yes |
| Cancel all orders | yes | no | no |
| Import a trading account by mnemonic | yes | yes | yes |
| Export a trading account | yes | no | no |
| Remove a trading account | yes | no | no |
| Honest failure state on a dead backend | no | no | yes |
| Refuse an account whose key is elsewhere | **no** | no | yes |

Two rows are worth noting because they are not parity items at all.

"Detect a wallet extension" and "Create a trading account" both read **no** for
MM before today - not as missing features, but as features that were present,
wired, and could not work. Nothing in the parity method catches that: both would
have been ticked by anyone reading the code. They were caught by Ajeesh opening
the app.

The last row is the first place MM is ahead of OFE rather than catching up. OFE
lists and accepts trading accounts it cannot sign with; that is where this bug
was reported from.
