# UX patterns - the pick and mix

Source: `design/ux-restructuring/`, nine HTML prototypes plus 30 screenshots,
read in full 2026-08-07. Three of them are variants of the same consumer app;
one is a pro terminal; one is an account-model one-pager.

This document records **which pattern won and why**, so the choices are
arguable later rather than mysterious. Where a prototype is wrong or
self-contradictory, that is noted too - a design bundle is evidence, not
instruction.

---

## The one thing none of them has

**There is no walk-through in any of the nine files.** No coach marks, no
tooltips, no dismissible checklist, no product tour. Every piece of education is
static inline copy: a permanent caption under a button, or text inside the
connect modal.

So the walk-through Ajeesh asked for is new design, not a port. What the
prototypes *do* give is the vocabulary to write it in, and one clear warning -
see "the strip that never goes away" below.

---

## Adopted, with the source

### 1. The three-phase mental model - from `Account Flow`

**Connect → Add money → Trade.** One signature, at Connect, batching three
on-chain actions (`Generate trading key`, `Register proxy on-chain`, `Seed
existential PDEX`). Everything after is `0 signatures`.

The before/after numbers are the clearest statement of intent in the whole
bundle: **user steps 7 → 3, signatures 4+ → 1, balances shown 2 → 1.**

Adopted as the spine of the walk-through, because a tour should teach the model
the product is actually built around.

### 2. Plain-language activity, grouped by day - from `Mitra Markets App`

> "Bought 200 PDEX" · Today, 2:32 PM · -$569.40
> "Added money" · Today, 11:04 AM · +$500.00
> "Got PDEX via Hyperbridge" · Yesterday, 9:50 AM · +120 PDEX

Beats `Polkadex Orderbook`'s type-filtered table (`All / Deposits / Withdrawals
/ Swaps / Trades` with Type and Status columns). A person asks "what did I do",
not "show me records of type withdrawal".

**But take Polkadex's status vocabulary.** Mitra's rows are all hardcoded
`✓ Done`; it models no pending state at all. Bridging takes minutes, so
`Processing` has to exist or the UI will lie during exactly the wait that makes
people anxious.

### 3. "Your money" over "Account balance" - from `Mitra Markets App`

One number, personal framing, `"What you own"` rather than `"Your assets"`.

**But take Polkadex's percentage.** Mitra shows `▲ $174.20 today` with no
percent; on a small balance a dollar change means nothing without one.

### 4. "Explore trading" - from `Polkadex Orderbook`, and it is the best idea in the bundle

Polkadex's connect flow ends with **two** exits: `"Deposit funds"` and
`"Explore trading"`. Mitra's ends with `"Later"` and `"Add money"`.

A person who has just connected a wallet to an exchange they have never used is
not necessarily ready to send it money. "Explore trading" lets them look around
first. `"Later"` does the same thing while sounding like a failure.

Adopted, and the walk-through must be usable in this state - a tour that demands
a funded balance to make sense is a tour nobody finishes.

### 5. Bottom sheets and back affordances - from `Mitra Markets App Mobile`

The mobile file is more evolved than its desktop sibling in two ways worth
copying **to desktop**:

- **Bottom sheets with a drag handle** for linear flows (connect, PIN entry),
  rather than centre-anchored modals.
- **Real back navigation** on pushed screens (`‹ Add money`). On desktop those
  same screens are dead ends reachable only from a header button.

### 6. Wallet rows that say `Detected` / `Not installed` - from `Mitra Markets App`

Polkadex's wallet list shows generic subtitles ("Browser extension"). Mitra
shows live status per row. The failure this prevents is a person clicking a
wallet they do not have and getting nothing.

### 7. The optional trading PIN - from `Mitra Markets App`

> "Optional and off by default - trades normally confirm instantly. Turn it on
> and you'll enter a 5-digit PIN each time you place an order, for extra
> protection on shared devices."

Unique to the Mitra files. It is the honest answer to "pop-up-free trading is
scary": make the protection opt-in and explain what it costs.

---

## Rejected, and why

**The pro terminal's toast-only confirmation.** `Polkadex Orderbook` confirms an
order with a bottom toast reading `"Order placed - signed silently, no pop-up"`
and no summary of price, quantity or total. Fine for a trader's tenth order that
day; wrong for anyone's first. Use the swap modal's shape instead - review,
pending, success - at least until a user has traded once.

**`"Get started in one step"` above two options.** Polkadex's zero-state.
Counting is the one thing that copy had to get right.

**The device-preview toggle** in `Polkadex Orderbook` is prototype furniture.

---

## The contradictions worth knowing about

**The strip that never goes away.** Both Mitra files render this on Home:

> "New to this? You connect once, add money, and trade. No seed phrases or
> pop-ups every order - we handle that for you."

It is gated on nothing. There is no `connected` flag anywhere in those files, so
it would show to a user on their four-hundredth visit, with no way to dismiss
it. This is the strongest argument for a **dismissible, state-aware**
walk-through: permanent help is not help, it is furniture people stop seeing.

**The buttons do not work.** In both Mitra files the Buy/Sell, Get PDEX and Add
money submit buttons have no handler at all - while the caption under them
promises `"Confirmed instantly · no wallet pop-up"`. Only `Polkadex Orderbook`
has a wired end-to-end flow. When copying "the Mitra pattern", copy its language
and layout; take the interaction from Polkadex.

**"No extra tap" during Add money is unproven.** `Account Flow` marks the whole
deposit phase `"Automatic · no extra tap"`, but bridging from an EVM chain needs
a signature in the *source* wallet. No prototype reconciles this. Do not repeat
the claim in product copy until someone has watched the real flow end to end.

**No error states anywhere.** Across all nine files: no declined-signature
state, no wallet-not-installed path, no bridge failure, no back-out. Every
prototype is a happy path. That is normal for design mockups and dangerous as a
spec, and it is why rule 3 and the `ListState` work exist in this codebase.

---

## What this means for the walk-through

Design constraints, each traceable to something above:

1. **Teach the three-phase model**, because that is what the product is.
2. **Dismissible, and remembers it** - the ungated help strip is the anti-pattern.
3. **Resumable** - someone who leaves after Connect returns to step 2, not step 1.
4. **Works unfunded**, because "Explore trading" is a legitimate first choice.
5. **Reflects reality, not the mockups' optimism** - a step is complete when the
   chain says so, not when the user clicked past it.
6. **Never blocks** - no modal that must be finished before the app is usable.

Implementation: `src/lib/onboarding/tour.ts` holds the decision logic,
import-free and tested.
