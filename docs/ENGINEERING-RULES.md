# MM engineering rules

Ten rules. Each one exists because its absence produced a real, diagnosed
production defect in OFE. They are not style preferences and they are not
open for relitigation in a PR; if one is wrong, change it here first with the
reasoning, and log it in DECISIONS.md.

Where a rule can be mechanically enforced it is, because a rule that depends
on reviewer memory is a rule with a half-life.

---

## 1. Own the data layer, and pay for it deliberately

`src/core`, `src/format` and `src/lib/hyperbridge` were vendored from OFE and
were forbidden to edit. **That rule is retired as of the 2026-08-07 fork**
(FORK.md). They are ordinary MM source now: edit, delete, rewrite.

*What replaces it:* upstream is no longer a safety net. While OFE remains the
live testnet lab, a backend-contract change may still be discovered there
first, and nothing carries it here automatically. Run
`scripts/check-upstream.sh` at the start of a sprint during the overlap, read
what moved, and apply it deliberately. Do not bulk-copy - that is the coupling
we just removed.

*The durable protection is behavioural, not textual:* the trading loop and its
kill-test catch a broken contract by what the app does, and they keep working
after OFE is gone.

*And:* forking did not remove the debt, only the prohibition on fixing it. See
`docs/INHERITED-DEBT.md`.

## 2. Never render a raw number

Every displayed quantity goes through `@orderbook/format`'s `formatDisplay`.

*Why:* `String(1e-8) === "1e-8"`. JavaScript switches to exponential notation
below 1e-6, so a small balance renders as scientific notation in an order
form. Users read that as a broken app, and they are not wrong.

## 3. A failed read is never an empty state

Use the `loading | failed | empty | ready` resolution, and check **failure
before emptiness**.

*Why:* with `initialData: []`, a failed query and an empty result are the same
value. OFE showed "no open orders" to a user who had two, because the read had
failed. Emptiness is a claim about the world; only make it when you know.

## 4. Never `JSON.parse` an engine reply

`interpretUserActionResponse` owns reply interpretation.

*Why:* the Rust backend returns an opaque string (a hex id) where the retired
Lambda returned `{is_success, body}`. `JSON.parse("0x...")` throws
"Unexpected non-whitespace character after JSON at position 1", which surfaced
to users as a failed order that had in fact succeeded.

## 5. Never fake success, never swallow an error

A write path reports what actually happened. No optimistic success toast, no
bare `catch {}`.

*Why:* users placed orders, saw green notifications, and had nothing in their
order list. The notification was lying, and it cost a day of debugging in the
wrong place.

## 6. No environment assumptions in code

Endpoints, chain ids, state-machine ids and contract addresses live in the env
layer and the bridge registry. Never in a component, never as a default in a
helper.

*Why:* MM is built against the Aksum Network testnet and launches on mainnet, and
the mainnet runtime upgrade is outside our control. The cutover must be a
config change, not surgery.

*Enforced by:* hardcoded-network scan in the build (E0-S4).

## 7. Credentials never enter tracked files

Keyed RPC URLs and API keys live only in the deploy host's untracked env file.
Tracked defaults stay keyless. Free endpoints come first in failover lists.

*Why:* `NEXT_PUBLIC_`-style values are in the browser bundle and are public by
nature; the protection is provider-side restriction, not secrecy. But a key in
git history is a rotation, and the `.gitignore` in this repo listed `.env`
only, which did not match the timestamped `.env.bak.*` backup sitting beside
it. That file was one `git add -A` from history.

*Enforced by:* credential scan in the build, distinguishing tracked (rotate)
from untracked-unignored (move or ignore, no rotation).

## 8. The product name is never typed into a component

Import from `src/config/brand.ts`.

*Why:* the name has been DexiFi and Mitrio and is still provisional.
Note that the settlement chain is a fact rather than a brand, and
lives separately in `CHAIN` so a rebrand cannot rename a blockchain.

*Enforced by:* `scripts/check-brand.sh`.

## 9. Tests accompany every functionality touched, new or existing

Extract decision logic into import-free `.ts` modules and keep components
thin. Assert invariants, not just examples.

*Why:* the modules that caught real defects are all pure and import-free,
which is exactly why they were testable at all. A rule about coverage would be
gameable; a rule about shape is not.

*Corollary, added 2026-08-07 after three bugs reached a human:* pure-module
tests do not catch RENDERING defects. A dead nav link, a panel that unmounts the
app, and a connect button that disappeared when a card was dismissed were all
invisible to 219 passing assertions, because every one of them tested logic and
none of them rendered anything. Components that carry a rule now get a component
test - `@testing-library/react`, asserting what a user can see and do.

*Third corollary, and the sharpest one:* **a test that only ever supplies the
shape you expected proves nothing about the shape you get.** `cancellable.ts`
had 33 passing assertions and the feature never worked once, because an order's
`market` field is the market OBJECT and every test fed the function a string.
When a value crosses a boundary you do not own, one test must use the REAL
shape - copied from a payload or an error message, not invented.

*Second corollary:* runtime tests do not catch type-level regressions. When a generic
signature carries a contract, add a compile-time guard to the suite. A broken
constraint once left 76 tests green while `tsc` had four errors.

## 10. An uncaught render error must never blank the app

Wrap any panel that can fail in an `ErrorBoundary`.

*Why:* clicking "Pro" produced a black page. React unmounts the entire tree on
an uncaught render error, so one broken panel takes the header, the nav and
every other panel with it - leaving the user nothing to act on and nothing
useful to report. A boundary turns that into a contained failure with the
message visible, which is the same principle as rule 3: a failure must appear as
a failure, not as an absence.

## 11. Prove the harness before trusting the result

Before believing a clean run, plant a failure and confirm it is caught.

*Why:* a `tsc` preflight once passed because the output was piped through
`head -5`. A verification you have not verified is a comfort, not a check.

---

## Two conventions

**No em dashes or en dashes anywhere**, in prose or code. Plain hyphens.

**Commit messages explain why, not what.** The diff already says what.


## Rule 12. A negative assertion needs a positive counterpart

**Added 2026-08-08, after a test lied.**

This assertion was the entire point of a test about a spinner that would not go
away:

```ts
expect(document.querySelector(".animate-spin")).toBeNull();
```

`.animate-spin` is a Tailwind class this app has never used - the Spinner
renders `.spinner`. The query matched nothing, so the assertion passed whether
or not a spinner was on screen. It was green from the moment it was written and
could not have gone red for any change to the code it claimed to guard.

Two sibling assertions in the same file used the same selector positively, and
those failed immediately. **The failures were the lucky half.** A test that
fails tells you something; a vacuous one that passes removes the pressure to
look.

### What to do instead

1. **Prove the probe.** Before asserting a thing is absent, render the case
   where it is present and assert the same query FINDS it. If the query has
   never returned a hit, its emptiness is not evidence.
2. **Query by role or accessible name, not by CSS class.** A class is a styling
   decision that changes without anyone thinking about tests, and it fails
   silently when it does. A role fails loudly. This is also why `Spinner` now
   carries `role="status"` - which it should have had regardless, because a
   spinning div announces nothing to a screen reader.
3. **Never assert on a selector you have not seen match.** If you are guessing
   at markup, go and read it.

### The pattern this belongs to

Rule 3 is about the UI reporting an unknown as a value. This is the same error
one level up: a TEST reporting an unknown as a pass. Both come from a check
that never had the information it claimed to be checking.


## Rule 13. Prove the fixture before you build on it

**Added 2026-08-09, after eight tests failed for one reason.**

Eight new cases for the unlock gate failed at once, in four different-looking
ways: a spy not called, a label not found, a role not found, text not found.
None of them were about the gate. Every one clicked a button that was disabled,
because the fixture they shared said

```ts
market: MARKET_OBJECT     // wrong
```

when `cancelEligibility` needs a splittable string. `MARKET_OBJECT` is exactly
the shape another test IN THE SAME FILE uses to assert that the button is
disabled - so the new tests reproduced the bug the file was written to catch,
and then asserted new behaviour on top of it.

### The rule

When several tests share a fixture, add one test that asserts the fixture is in
the state they all assume:

```ts
it("the fixture is actually cancellable", () => {
  render(<CancelOrderButton order={OPEN_ORDER} />);
  expect(screen.getByRole("button", { name: /cancel/i })).toBeEnabled();
});
```

It costs three lines and converts a confusing spray of failures into one that
names the cause. A shared fixture is a shared assumption, and an unasserted
assumption is the thing that fails.

### Related

Rule 12 says a negative assertion needs a positive counterpart. This is the same
idea pointed at inputs rather than outputs: before trusting what a test tells
you about behaviour, check that it set up the situation it claims to be testing.


## Rule 14. User-facing copy has one home, and tests import it

**Added 2026-08-15, after the same test broke twice for the same reason.**

The blocked-signing message was asserted verbatim in three files. Improving the
wording in one broke the others, so a copy change - which is not a behaviour
change - failed the suite and looked like a regression.

The first attempt at fixing this was worse than useless. I replaced the long
literal with a shorter fragment of the same sentence and described it as
"asserting the meaning". It was the same coupling with fewer characters, and the
next rewording broke it immediately.

### The rule

Copy lives in one exported constant or function. Tests that need the exact text
**import it**:

```ts
expect(alert).toBe(keyElsewhereMessage());
```

Then a rewording is consistent everywhere by construction, and the only tests
that can fail are ones about behaviour.

### What each test should own

- The module that OWNS the copy asserts its properties: that it names the
  remedy, that it does not say "reconnect", that it does not leak an internal
  term. Those are claims about the sentence and belong beside it.
- Every other test asserts that the right copy was USED, by importing it, or
  asserts the shape rather than the text.

### The tell

If a test fails when you improve wording and nothing about behaviour changed,
the test is coupled to something it does not own. A shorter regex is not a fix
for that; a single source is.

---

## Rule 15. Commit a failing test before implementing a behaviour change

Use test-first development for all behaviour changes, including UI and tooling.
Review depth depends on the assigned MONEY, NORMAL or LIGHT level. See [HANDOVER section 7](HANDOVER.md#7-testing-and-review-match-risk)
and the [targeted browser checks](../e2e/README.md).

**What happened.** When `scripts/check-tdd.sh` was written (2026-11-25), it was
run over the pull requests already merged. PR #41 changed the number display
in `src/pages/Trade.tsx`, and no test that reaches `Trade.tsx` changed with it.
The code may well be right, but nothing in the repository shows that it is,
and nothing will fail if a later change breaks it. The same PR moved code out
of `src/features/simpleTrade/messages.ts` into a module with its own new test,
which was fine and only needed saying. PR #44 changed `src/lib/trade/draft.ts`
with no test within two imports of it.

**The rule.** Write the test for a behaviour first, run it, and see it fail for
the right reason. Then write the code that makes it pass, then break the code
on purpose and see the test catch it. Record the failing run and the probes in
the pull request. `check-tdd` fails a MONEY branch whose changed module has no
test line added that reaches it within two imports; a move or rename that needs no
new test says so in a commit: `TDD-exempt: <file> - <reason>`. So does a
layout-only change that an e2e spec measures, naming the spec (HANDOVER 7.1).
A display change like #41's is not layout: it changes what a number says.

**The tell.** A MONEY pull request whose description cannot paste a failing run, or
whose probe list says "n/a" for code it changed, was not test-driven.
