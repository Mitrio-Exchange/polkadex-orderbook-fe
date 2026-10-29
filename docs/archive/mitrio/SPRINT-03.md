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

## Re-ordered for the weekend (2026-08-08)

Tejas answers Monday, so nothing in the next two days may depend on a chain-side
answer. That rules out less than it sounds like.

**Blocked until Monday - do not start:**

- E12-S3 proxy / trading-account management. The whole design rests on D-1 and
  D-2: can register-proxy and the gas seed go in one `utility.batchAll`, and is
  registration fee-less? Building against a guess means rebuilding.
- E12-S16 the auto-swap. **Now a LAUNCH GATE, not a nice-to-have** - there is no
  faucet on mainnet, so without it a first-time user is in a closed loop: needs
  PDEX to receive tokens, cannot get PDEX without receiving tokens, and has no
  third way in. Neutralised for honesty (the panel states the deadlock instead
  of pointing at a faucet) but that is not a fix. Blocked on D-7 - see the
  backlog for the three possible mechanisms, one of which would remove the
  problem rather than route around it.
- E5 bridge registry. Needs route parameters per chain.

**Not blocked, and enough to fill the weekend:**

1. E12-S2 unlock - finish the modal and wire it into cancel and withdraw. Pure
   frontend against a keyring that is already in the browser.
2. E12-S4 account export and import. Keyring and file handling; no chain call.
3. E13-S4 component tests for the remaining screens. The last three bugs were
   all invisible to logic tests.
4. E11-S7 Markets has no failure state - it spins forever. Markets is the front
   door now.
5. E12-S9 limit orders. `useCreateOrder` already takes an order type; MM only
   ever sends MARKET.
6. E1-S4 the loop and its kill-test. Needs the testnet backend, which does not
   need Tejas.

**Three questions worth sending him tonight** so Monday starts with answers
rather than a conversation: D-1 and D-2 above, **D-7 (the gas deadlock - can the
destination fee be paid in the bridged asset, or can delivery seed the
existential PDEX?)**, and whether the `MaxConsumers` reference is per-asset - that last one caps how many assets MM can list, which is a
product constraint rather than a runtime detail.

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


## 2026-08-08, evening

Worked from two screenshots rather than the plan, because both showed the app
telling a user something untrue.

**Done:**

- **E11-S7**, which was carried debt and turned out to be a missing `.catch()`
  in the provider every market list depends on. Markets now has an honest
  failure state; so does everything else downstream of it.
- **E13-S6** ticker figures no longer render an unknown as `0`, or paint it red.
- **E13-S7** six account-scoped lists no longer spin forever for a signed-out
  visitor.
- **E13-S8** the em dash sweep and its guard.

**Found and recorded, not fixed:** the non-native fee-token plumbing is
connected end to end and commented out at the point of signing, in all six write
paths. This weakens the evidence behind Q1 to Tejas, so Q1 has been rewritten to
say what we actually found rather than what the flag implied. See
`INHERITED-DEBT.md`.

**Still open from the weekend list:** E12-S2 wiring the unlock modal into cancel
and withdraw, E12-S4 export/import, E12-S9 limit orders, E13-S4 the remaining
component tests, and E1-S4 the loop itself. The kill-test now has a unit-level
version in `provider.test.tsx`, but it has still never met a real dead host.


## E12-S2 closed, 2026-08-09

The unlock gate is wired into both writes that can meet a locked trading key.

**What it is not:** a check for "is something locked". Polkadex signs either by
browser extension or by local keypair, and only the second can be locked.
`signingRoute` mirrors the data layer's own test
(`tradeAddress is empty || mainAddress === tradeAddress`) so an extension user
is never shown a password box for a key their write does not touch. The same
asymmetry appears within one screen: `useWithdraw` throws the lock error,
`useDeposit` does not, so on /deposit only the withdraw branch is gated.

**What it does that matters:** it resumes. The held action runs after a
successful unlock, with the arguments captured at click time. Without that, a
user unlocks, watches the modal close, and reasonably believes the withdrawal or
the cancel went through.

Dismissing discards the held write.

**Two defects found while doing it, both in my own test scaffolding rather than
in the code:**

1. A negative assertion on a CSS class that never matched anything, so it could
   not fail. Now rule 12.
2. A shared fixture that left the button disabled, producing eight failures in
   four different shapes, none of them about the gate. Now rule 13.

Both were in tests written to prove work already claimed as done.

**Still open on the weekend list:** E12-S4 export/import, E12-S9 limit orders,
E13-S4 the remaining screen tests, E1-S4 the loop against a real dead host.


## Close-out, 2026-08-09

**Closed this sprint:** E12-S1 (single cancel), E12-S2 (unlock, both writes plus
both order forms), E11-S7 (Markets and the orderbook service had no failure
state at all - it was a missing `.catch`), E13-S1/S2/S3/S5/S6/S7/S8, and
E14-S6..S9 from live use.

**Partial, with what remains named in the backlog:** E12-S1 cancel-all,
E12-S3 remove and the max-3 rule, E12-S4 export and JSON import, E13-S4 the
remaining six screens.

**Not started and still unblocked:** E12-S9 limit orders, E1-S4 the loop against
a real dead host. The kill-test now exists at unit level in `provider.test.tsx`
but has never met an unreachable backend.

**Still blocked on Tejas (Monday):** E12-S3's chain-side design (D-1, D-2),
E12-S16 the auto-swap (D-7), E5 the bridge registry.

**Still needs Ajeesh:** Reown allowlist and the Google key referrer list
(AD-12); the Sentry environment-vs-project decision, which E14-S3 now has
evidence for; unpushed commits on `main`.

### What this sprint actually taught

Every defect Ajeesh found in live use was invisible to a green suite, and two of
the defects I introduced were IN THE TESTS - a negative assertion on a CSS class
that never matched anything, and a shared fixture that left the button disabled
so eight tests exercised nothing. Rules 12 and 13 exist because of them.

The pattern underneath most of this sprint is one thing: **the app reporting
something it does not know.** A spinner for a list that will never load, `0` for
a price nobody measured, "No markets found" for a failed read, an account listed
as available when its key is in another browser, and a test passing on a query
that could never match. Same error, five surfaces.
