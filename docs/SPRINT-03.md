# Sprint 3

**Opened 2026-08-07.** Sprint 2 closed the same day; its close is at the bottom
of `SPRINT-02.md`.

## Goal

> A trader can complete a full round trip in MM - place an order, see it, cancel
> it - and can get an account and funds without leaving the app.

Sprint 2 made the codebase trustworthy. Sprint 3 makes the product usable by
someone who is not us.

## Why this and not the UX work

The parity re-measurement (`docs/PARITY-MATRIX.md`, 2026-08-07) found one thing
that outranks everything else on the roadmap:

> **MM can place an order. MM cannot cancel one.**

That is not a missing feature, it is a trap - the app lets a person create an
obligation and gives them no way to retract it. Every UX improvement built on
top of that inherits it.

Three more sit just behind it, and they share a shape: without them a user
cannot get a trading account, unlock it, or recover it, which means nobody
outside the team can exercise anything else we build.

## Scope, in dependency order

### 1. E12-S1 Cancel - single and all

`useCancelOrder` and `useCancelAllOrders` exist in `src/core` with no caller.
Wire them into both open-orders surfaces (the trading panel and `/activity`).

*Done when:* an order placed in MM can be cancelled from either screen, the row
reflects it, and a failed cancel says so rather than silently leaving the row.

### 2. E12-S2 Unlock

The passcode gate. In OFE it guards cancel, withdraw and export; MM has none, so
a locked trading account fails writes with no explanation.

*Sequenced second on purpose:* it gates item 1, and shipping cancel without it
means the first locked account produces an unexplained failure.

### 3. E12-S3 / E12-S4 Account lifecycle

Proxy account add/remove with the max-3 rule, and export/import by JSON and
mnemonic. Together these are how a person gets a trading account and how they
get their keys back out. On a self-custodial exchange the second is not
optional.

### 4. E12-S5 Faucet

Unblocks every other test on testnet. Small, and it multiplies everyone else's
ability to try things.

### 5. E1-S4 The loop, and its kill-test

Carried from Sprint 2 unstarted. With cancel in place the loop is finally a
round trip rather than a one-way street: connect, fund, place, see, cancel.

**The kill-test is still the acceptance criterion that matters** - point
`GRAPHQL_URL` at a dead host and confirm all six lists say "Could not load"
rather than their empty text. Six lists now claim to handle this and none has
met a dead backend.

## Out of scope

The chart (E12-S6) - large, visible, and blocks nobody. Notifications, CSV
export, favourites, rewards claim, legal pages. The Sprint 2 VPS deploy, unless
the loop needs a deployed environment to exercise.

## Carried debt, deliberately not scheduled

- **E11-S7** Markets has no failure state - it spins forever rather than
  claiming emptiness. Milder than the rule-3 violations, and Markets is now the
  front door, so it should be fixed on contact.
- **E10-S7** Nine `@ts-ignore` comments. On contact, never in bulk.

## Needs Ajeesh

Unchanged from Sprint 2 and still blocking a working deployment:

1. Register MM's origin on the Reown allowlist and the Google key's referrer
   list (AD-12).
2. Decide the Sentry split - project or environment.

## Risks

**Cancel touches money.** It is the first write MM will ship that removes a
user's live obligation, and the failure mode of getting it wrong is an order the
user believes is cancelled and is not. The verbatim-engine-error discipline
matters more here than anywhere.

**The account lifecycle is larger than it looks.** Proxy registration is the
step the design bundle batches into a single signature; MM has none of it, and
the chain-side questions (D-1, D-2) have never been answered.
