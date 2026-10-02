# UX learnings from the Polkadex testnet, for Mitra Markets

Written 2026-08-11, from work on `Orderbook-Frontend` (OFE) during the testnet
period. Source repo: `~/Projects/Polkadex/Orderbook-Frontend`.

## Coverage

Entries cover OFE work up to **2026-08-14**. The document had a gap between 11
and 14 August that was backfilled on the 14th; sections 1.7, 1.8, 3.5, 3.6, 4.5,
5.6 to 5.10, 7.3 (rewritten), 8.4, 9.5 and 9.6 all date from that backfill.

When adding: state the rule, then the case that produced it, then the reference.
Prefer the generalisable rule over the specific bug - "centre-anchored floating
UI is safe only while the centre stays empty" travels to a new codebase, "we
moved the Ybug launcher" does not. Verify any file path before writing it.

## How to use this document

Every item below is a real reported defect with a root cause, not a style
opinion. Each one is stated as a **rule** with the **case** that produced it, so
the rule can be applied to Mitra Markets before a user finds the same problem.

The reference implementations named in each item are worth reading directly. Most
were deliberately extracted into import-free modules with tests precisely so they
could be reused, and most carry a long header comment explaining the reasoning.

A note on what this document is not. It is not a parity checklist and it is not a
design system. It is the accumulated list of ways a competent trading UI still
managed to mislead people.

---

## 1. Language and messaging

The single largest category. Almost every reported "bug" in this period turned
out to be the interface saying something true but unhelpful, or something that
looked precise and was not.

### 1.1 Never show a user a word that only makes sense inside your codebase

**Case.** The order form's balance line was labelled `Spendable`. A tester asked
what the difference was between spendable and tradable, and whether some of his
money was stuck. Nothing was wrong: `Spendable` was the internal name for the
combined figure. The word was doing no work for the reader.

**Rule.** Labels are written for someone who has never read the schema. The
replacement was `available to trade`, with a sub-line saying
`X ready now + Y from funding, moved automatically` - which answers the question
the label had provoked.

**Reference.** `apps/hestia/src/components/trading/PlaceOrder/balance.tsx`

### 1.2 An error message must describe what the user should do, not what the code saw

**Case.** A missing trading key surfaced as a keyring stack trace. Fixed to be a
sentence.

**Rule.** If the message names a class, a method or a library, it is not finished.

**Reference.** commit `bdf5f369`, "a missing trading key is a sentence, not a
keyring stack trace"

### 1.3 "Wrong kind of thing" and "wrong shape of the right thing" are different errors

**Case.** A tester with 0.148 ETH typed `.12` into the bridge and got
**"Must be a number"**. `.12` is a number. The regex `/^\d+(\.\d+)?$/` demanded a
digit before the decimal point. He reported it twice, eleven minutes apart,
because there was nothing about his input to fix.

**Rule.** A validation message that misdescribes the problem sends the user
looking for a mistake they did not make. That is worse than a generic refusal.

See section 2.1 for the input-handling half of this.

### 1.4 Say what is known instead of a placeholder

**Case.** Balance rows showed `--` in situations where the value was actually
known, and the portfolio total printed a hardcoded `$0.00` on a network with no
price source.

**Rule.** Three states, never two: a value, "we do not know yet", and "there is
no such thing here". `$0.00` is a claim about wealth. `--` is a claim about
nothing. Neither is honest when the truth is "this network has no prices".

**Reference.** commits `64188b86`, `a9fa7dd9`, `89d93906`

**MM case (2026-10-02).** The display layer rendered an unknown 24h change as
a hyphen, correctly, and never got the chance: the DATA layer had already
turned every unknowable change into `0` (and a zero open into `Infinity`,
which slipped past an `isNaN` guard). A rule enforced only at the display edge
is defeated by any layer above it that "helpfully" fills the gap. Unknown has
to travel as `null` from the place it is discovered.

### 1.5 Distinguish "zero" from "could not read"

**Case.** Tickers printed `0` for markets that had never traded and for markets
whose data failed to load.

**Rule.** Collapsing an absent value into a numeric zero is the most common way a
financial UI lies. It reads as a fact.

**Reference.** commit `89d93906`, "tell 'no trades' apart from 'could not read',
and stop printing 0"

### 1.6 Answer the question the screen provokes, in the place it is provoked

**Case.** The bridge showed a fee without saying which currency it was in, how
much, or which account would pay it. Users asked in chat every time.

**Rule.** If a number reliably produces the same question, the answer belongs
next to the number, not in documentation.

**Reference.** `apps/hestia/src/components/bridge/feeVerdict.ts` and its tests

---

### 1.7 Repair the malformed object at its source, not at every place that reads it

**Case.** `TypeError: undefined is not an object (evaluating 's.baseAsset.ticker')`.
The websocket mapper did `market: market || ({} as MarketBase)`. That cast is a
lie told to the compiler: the object has no `baseAsset` and no `quoteAsset`, so
every read one level deep throws.

The first fix guarded the renderers for `type`, `status` and `market.name`.
Sentry then regrouped the _same_ crash under the same issue id, one property
along, because the object was still malformed. There were 22 unguarded
`market.baseAsset.ticker` reads across three tables.

**Rule.** When a malformed value reaches many call sites, fix the value. Guarding
call sites is whack-a-mole and the regrouped issue id proves it: the bug never
left, it just moved. Build a structurally complete placeholder with real nested
objects, and assert in a test that **no path is undefined at any depth**.

Two details worth copying. Show a dash rather than an invented ticker, because a
plausible wrong pair beside a real quantity on a trading screen is worse than an
obvious gap. And set placeholder decimals to `0`, not `12`: if anything ever
multiplies by it you get a visibly unscaled number instead of a plausible
`10^12` error.

**Reference.** `packages/core/src/helpers/placeholderMarket.ts`

---

### 1.8 A default that names a specific instance will rot

**Case.** `SubscriptionProvider`'s market fallback was `"DOTUSDT"`, a pair that
does not exist on this deployment. Every route without an `:id` param therefore
subscribed to a nonexistent market, silently. Separately, the landing market has
drifted from `WETHUSDT` to `PDEXUSDT` without the constant being reviewed.

**Rule.** A hardcoded default that names one instance - a market, a chain, an
asset - is correct only until the list changes, and nothing tells you when it
stops being correct. Either derive the default from live data (first available
market) or validate it at boot and fail loudly. A subscription to a market that
does not exist produces no error, just an empty screen.

---

## 2. Input handling

### 2.1 Accept every form a person could reasonably type

**Case.** As in 1.3. The fix accepts `.12` and also `12.`, which is what a
half-typed `12.5` looks like mid-keystroke - rejecting it flashes an error while
someone is still typing, which reads as though the field is broken.

Deliberately still rejected: signed amounts, scientific notation, thousands
separators, whitespace, non-ASCII digits.

**Rule.** Decide the accept set from how people type, not from what is easiest to
regex. Then write the rejects down as tests so a later "simplification" cannot
quietly narrow it.

**Reference.** `packages/core/src/validations/amountFormat.ts` plus
`amountFormat.test.ts`. Import it rather than reimplementing.

### 2.2 One validator, imported everywhere

**Case.** The same broken regex had been copy-pasted into **seven** places:
bridge, deposit, withdraw, limit price, limit amount, limit total, market amount.
All seven were wrong. The reporter happened to hit the bridge.

**Rule.** A duplicated rule is seven bugs waiting to be found one at a time. When
fixing anything in a validator, grep for the pattern before assuming the instance
in front of you is the only one.

### 2.3 Do not turn unparseable input into zero

**Case.** Callers did `Number(value || 0)`, so `"abc"` became `0`, failed the
minimum check, and reported "Minimum amount: X" for input that was never a number.

**Rule.** Return NaN and let the comparisons fail. "Not a number" and "too small"
are different answers and the user needs to know which one they got.

**Reference.** `amountValue()` in `amountFormat.ts`. Note: as of this writing it
is exported and tested but not yet wired into the yup schemas in OFE. Mitra
should wire it from the start.

---

## 3. Layout and viewport

### 3.1 Resolution is not viewport size

**Case, and the most instructive one here.** A tester reported the order history
was invisible on a **1920x1200** display and that he had to zoom to 90% to see
the page. 1920x1200 sounds generous.

Windows was at **150% scale**, which is the default at that panel size and is
labelled "(Recommended)". So the browser saw **1280 x 800 CSS pixels**, and after
the taskbar and Chrome's toolbars, roughly **660 usable pixels of height**.

**Rule.** Design and test against CSS pixels, not the spec sheet. Divide the
advertised resolution by the OS scale factor. The common Windows laptop is a
1280x800 viewport, not a 1920x1200 one. Test the trading page at 1280x720 and
1280x800 with browser chrome present.

### 3.2 Breakpoints must be mutually exclusive, and that is the property to test

**Case.** The same report. The breakpoints were four independent comparisons:

```
mobileView  = width <= 954
desktopView = width >= 1280
tabletView  = width >= 954 && width <= 1280
```

At exactly 1280 both `desktopView` and `tabletView` were true, so **both branches
rendered**: `PlaceOrder` mounted twice, and the tablet-only `min-h-[710px]`
landed on a desktop layout inside a parent that is `h-[100dvh] overflow-hidden`.
A 710px floor in about 600px of space, clipped rather than scrolled. The order
history was cut off with no scrollbar and no hint anything was missing.

The 90% zoom "fix" was an accident that proves the diagnosis: it widened the
viewport past 1280, so the overlap disappeared.

**Rule.** Derive layout modes from one function, exclusive by construction. Test
the invariant "exactly one mode is active" swept across every width, not the
individual booleans - each boolean here was defensible alone, and that is exactly
why nobody spotted it.

Also note the boundary convention: assign each boundary to the mode above it, and
use strict inequality on one side. Both of the old overlaps sat precisely on a
boundary, which a coarse-stepped sweep would have missed.

**Reference.** `apps/hestia/src/components/trading/breakpoints.ts` plus
`breakpoints.test.ts`. Port this file more or less directly.

### 3.3 A pixel minimum inside an overflow-hidden parent clips, it does not scroll

**Rule.** Any `min-h-[Npx]` needs a paired question: what happens when the
viewport cannot supply N? If the answer is "the parent clips it", the minimum has
to be conditional on the room existing. OFE now gates the tablet floor on
measured height (`tabletStackHasRoom`), so a short viewport shrinks and scrolls
internally instead of hiding content.

### 3.4 Persisted layouts hide fixes

**Case.** Resizable panel layouts persist in localStorage by `autoSaveId`. A
returning user keeps their saved split and never sees a corrected `defaultSize`,
so a fix ships and nobody who has used the app can tell.

**Rule.** Version the `autoSaveId` and bump it whenever the defaults change. Give
each panel group its own id - in OFE they had all shared one, which is its own
class of confusion.

---

### 3.5 A floating overlay occupies an edge, and you have already spoken for most of them

**Case.** The Ybug "Report an Issue" launcher was configured `top-middle`. On
desktop the centre of the header is empty space, so it looked fine. On an iPhone
the header collapses to a 32px logo and a wide "Connect Polkadex wallet" button,
whose left edge crosses the horizontal centre below about 600px. The launcher is
a fixed overlay with a very high z-index and the header is `z-10`, so it did not
sit beside the button, it sat **on top of it and swallowed the tap**. A new user
on a phone could not connect a wallet at all.

**Rule.** Centre-anchored floating UI is safe only while the centre stays empty,
and on a narrow viewport nothing stays empty. Treat the question as "which edge",
then write down which edges your own chrome already claims and derive the answer
rather than picking one. Ours: top is the sticky header, bottom is the full-width
action bars on nearly every page (so **both** bottom corners, not just the left),
and the left gutter belongs to the iOS back-swipe gesture. That leaves one.

Test it. A future change that puts the widget back on a contested edge should
fail a test rather than reach a phone.

**Reference.** `apps/hestia/src/components/ui/YbugProvider/launcherPosition.ts`

---

### 3.6 Hiding something at a breakpoint can leave a band where it is unreachable

**Case.** Five legal links fit the footer at wide widths and overflowed once the
market ticker, connection status and Help were also in the bar. The first fix
hid them below `xl`. That left **640 to 1280px with no visible legal links at
all**, reachable only through the hamburger, which is not where anyone looks for
a privacy policy.

**Rule.** "Hide it on small screens" quietly assumes the small screen has another
route to the same thing. Check that assumption at every band, not just at the two
extremes. The fix here was two renderings of the **same array**, inline above
`xl` and a dropdown below, so the content is present at every width and there is
one source of truth for what the links are.

---

## 4. Notifications and feedback

### 4.1 An error handler that can crash is the worst possible bug

**Case.** `ORDERBOOK-TESTNET-4`. The toast layer did
`toast.error(title.toString(), ...)`. An order failed carrying no title, so
`title` was `undefined` and `.toString()` threw. 31 events from one user in eight
minutes: he retried, and every retry failed identically.

Three compounding consequences:

1. No toast appeared, so the order looked like it had done nothing.
2. The real failure - whatever the exchange actually rejected - was destroyed. It
   never reached the screen or Sentry.
3. Sentry reported the toast's own TypeError, which points at the notification
   layer and says nothing about the order.

The one code path whose entire job is explaining a failure was destroying the
explanation.

**Rule.** Coerce defensively at every notification entry point, and never throw
from one. But a silent guard is not enough: it would fix the crash and keep
consequence 2. Report that the title was missing **while** showing a usable
fallback, so a titleless error becomes a reported bug instead of a generic toast.

**Reference.** `apps/hestia/src/components/ui/toastTitle.ts` plus its 14 tests.
Handles undefined, null, Error, string, number, boolean, bigint and object; keeps
`0` and `false` which a truthiness check drops; rejects NaN; digs `message`,
`reason`, `error`, `title` out of objects; survives circular references; never
renders `[object Object]`.

### 4.2 Confirm the thing that happened, not the thing you have a variable for

**Case.** Two separate reports of orders appearing to vanish.

The first: fill notices were gated on the order already being present in Open
Orders. An order that fills **instantly** never gets there. One CLOSED update
arrived, matched nothing, said nothing - and the order was absent from Open Orders
too, so every signal on screen said it had disappeared.

**Rule.** Build the notification from the event payload, which carries side, type,
quantity and market. Use prior state only to distinguish a fresh partial fill from
a repeat of one already announced, never to decide whether the fill happened.

Also: closed having filled nothing is not a fill. Saying "Filled" there would be
worse than silence.

**Reference.** `packages/core/src/providers/user/subscription/orderUpdateNotice.ts`

### 4.3 Traders watch the book, not the corner of the screen

**Case.** "How do we know whether the order executed? Usually some sound should
come once the order executes. That is how it is in a few CEXs."

**Rule.** Visual confirmation is necessary and not sufficient. Sound is the
channel that does not require the user to be looking. Implemented as opt-in,
default off, with these constraints, all of which are worth keeping:

- **Default off.** A muted exchange that can be unmuted is recoverable. An
  exchange that makes an unexpected noise in a day-old background tab is not: the
  first reaction to unexplained audio is to close the tab.
- **Silent in a hidden tab.** This is the failure that makes people distrust audio
  notifications generally.
- **Plays a preview when switched on.** It is the only way to learn what you just
  enabled, and clicking the toggle is the user gesture that satisfies browser
  autoplay policy - so it also proves the tab is permitted to make sound before a
  real fill depends on it.
- **Never without a matching toast.** A sound with no message says something
  happened and refuses to say what.
- **Synthesised, no audio asset.** An asset means a binary in the repo, a request
  that can 404, and a decode that can fail: three ways for a notification to go
  silent, for a two-note chime.
- **Every failure path swallowed.** It is a notification. If audio is unavailable,
  stay quiet and let the toast work. Throwing would take down the subscription
  handler mid-cache-update, which is the same mistake as 4.1.

**Reference.** `packages/core/src/helpers/fillSound.ts` plus 12 tests including a
full truth table, and `apps/hestia/src/components/ui/ConnectWallet/fillSoundToggle.tsx`

### 4.4 Do not confirm what the user just did on purpose

**Rule.** No sound on cancellation. The user pressed cancel; confirming it audibly
is noise. Applies more broadly: feedback is for things the system did, not things
the user did.

---

### 4.5 A two-way branch over a three-way state will state something false

**Case.** The footer read `{connected ? "Connected" : "Connecting"}`. The
provider has three states: connecting, connected, and gave-up. "Still trying" and
"stopped trying sixty seconds ago" both fell into the same else, so after the RPC
bootstrap timeout the app said **Connecting** when it had already given up. A
spinner asks for patience; patience was not going to help.

Worse, on mobile nobody saw even that: the footer is only `fixed bottom-0` on
desktop, so on a phone it sits at the end of the document and a user on the
trading page never scrolls to it. Every occurrence in Sentry was iOS. Fixing only
the footer would have fixed the half nobody was reporting.

**Rule.** Count the states before you write the ternary, and reserve the alarming
treatment for the state that needs a human, or the colour stops meaning anything.
Then check the surface you fixed is one the affected users can actually see.

Say "No connection" rather than "Failed": the client keeps retrying, so "failed"
tells the user to give up when the software has not.

**Reference.** `packages/core/src/helpers/apiConnectionStatus.ts`

---

## 5. Dead ends and empty states

### 5.1 Every page needs a way back

**Case.** The rewards and FAQ pages rendered with no header or footer. A tester
reported "the rewards page has no navigation links for the user to go back". Two
dead ends.

**Rule.** Check every route renders navigation. This is trivially avoidable and
was found by a user, which means nobody had visited those routes as a user would.

### 5.2 A broken link is worse than a missing one

**Case.** The Help menu pointed at a docs FAQ URL that no longer existed. Someone
with a real problem clicks it, gets nothing, and concludes the product is
unmaintained.

**Rule.** Either serve it from the app or remove the link. OFE moved the FAQ
in-app so it ships with the code that causes the questions and can be corrected
in the same commit as a fix.

### 5.3 An empty state should offer the action that resolves it

**Case.** "No trading accounts found" with no way to create one from that screen.

**Rule.** Every empty state names the reason and offers the next step.

### 5.4 Build FAQ content from real incidents

**Rule.** OFE's FAQ entries are each a real reported confusion, worded using the
sentence the UI actually shows - so someone searching for the text on their screen
lands on the right entry. If either changes, change both.

Implementation note: the accordions are native `<details>`. No state, no
hydration cost, correct keyboard and screen-reader behaviour for free, and
browser find-in-page opens closed sections - which a div-based accordion breaks,
and find-in-page is how people actually use an FAQ.

**Reference.** `apps/hestia/src/components/faq/index.tsx`

### 5.5 Do not add links that compete with the primary task

**Case, in the product owner's own words.** "I am against adding unnecessary
links to the orderbook, as they can distract traders from what they are there to
do. That includes links to the explorer, legal pages, or anything else not
directly related to trading."

**Outcome.** The Community and Analytics links were removed from both menus.
Anything that must stay accessible goes under a "More" menu.

**Rule for Mitra.** Default to excluding. The trading screen is a workspace.

---

### 5.6 A gate with one mechanism and no fallback fails closed onto the user

**Case.** The testnet acknowledgement modal could not be dismissed - `onOpenChange`
was a no-op and there was no close control, which is correct for a consent gate.
The only way forward was a button `disabled={!checked}`. A reviewer reported that
the page sometimes "gets stuck loading" and the checkbox then cannot be ticked,
leaving a greyed-out button, no explanation, and no exit but a reload they had to
work out themselves.

**Rule.** A consent gate needs the consent, but it must not have exactly one way
to give it. Three cheap changes, none of which weaken the gate:

- Do not disable the primary button. Let it respond and refuse **with a reason**,
  so a click that did not register produces feedback instead of silence.
- `autoFocus` the control. If something is intercepting _pointer_ events, which
  is the likeliest cause, the keyboard still reaches it.
- After a timeout, offer a reload. Do **not** gate that on a successful prior
  interaction: the reported failure is that interactions do not land, so any help
  conditioned on one never reaches the person who needs it.

**Reference.** `apps/hestia/src/components/ui/testnetGate.ts`

### 5.7 A primary button in its pre-requisite state looks like clutter to a reviewer

**Case.** A design review crossed out three controls as "not needed": the bridge's
bottom button, the faucet's pink button, and the funding-account buttons. All
three are the **same primary action rendered in an earlier state**, walking
through connect, then select, then submit. The screenshots were taken in a
disconnected session. Deleting them would have removed the ability to bridge or
to request tokens.

**Rule.** Before removing a control a reviewer calls redundant, check whether it
is a state machine caught early. Then consider that the reviewer's confusion is
itself the finding: if a submit button reads as clutter, its pre-requisite state
is not communicating that it is the submit button.

The related real defect they _had_ spotted: the bridge offered three ways to
connect for two connections. That is worth fixing, by removing the app-level
button on that route, not the submit control.

---

### 5.8 Do not hide a thing the user cannot use yet - show it and say why

**Case, three instances of one mistake.**

_The faucet form_ rendered only a network dropdown until a network was chosen, so
it opened as a single control with no indication of what came next. Its primary
button also sat `disabled` reading "Select a token", which explained the
requirement but did nothing about it.

_The Rewards tab_ was hidden unless `enableLmp` was set. A hidden tab tells people
nothing and makes the feature impossible to anticipate.

_Funding routes on testnet_ that cannot deliver testnet tokens were left visible
as dead ends.

**Rule.** Absence communicates nothing. Three different treatments, chosen by
what is actually true:

| Situation                             | Treatment                                          |
| ------------------------------------- | -------------------------------------------------- |
| Not available yet                     | Show it, explain what is coming                    |
| Available but blocked on a prior step | Show it enabled, and make it **perform** that step |
| Cannot ever work here                 | Remove it, do not disable it                       |

The middle row is the one usually got wrong. "Select a token" is now a live
button that opens the token dropdown, so every state of the primary action does
the next useful thing rather than describing it. A disabled control that names a
requirement still leaves the user to find the control that satisfies it.

**Reference.** `apps/hestia/src/components/faucet/Form/index.tsx`, the
`primaryAction` state machine.

### 5.8a A disabled control on the wrong page is the third row of that table

**Case.** The Balances page carried a card promising "We'll guide you through
these new processes on a quick tour" and an "Open tour" button that was
`disabled` with no `onClick`. It was reported as "does nothing", twice, and
survived two retest rounds still open.

The reason it could never work is worth stating: `useTour` lives in the trading
template and every step targets a trading-page element (`market-selector`,
`price-chart`, `orderbook`, `place-order`, `orders-panel`). None exist on
Balances. Wiring the button up in place would have been WORSE than leaving it
dead - driver.js would have highlighted nothing and pointed a popover at empty
space, which is the exact failure `waitForClearViewport` was written to prevent.

So this looked like row three, "cannot ever work here, remove it". It is
actually row two. **Being on the wrong page is a prior step**, and the fix is to
perform it: the button now navigates to the trading page with `?tour=1`, and the
trading page starts the tour and strips the flag.

**On stripping the flag.** Left in the URL, a refresh or a shared link restarts
the tour every time and Back walks the user through it again. `strippedTourUrl`
returns null when there is nothing left to strip, and a test feeds it its own
output and requires null - the same terminating-condition-as-a-tested-property
that the market canonicalisation redirect was given after an automatic
navigation in an effect produced an unresponsive page.

**The general lesson.** Before deciding a control belongs in row three, ask what
prior step would make it work. "Wrong page", "wrong tab", "wrong account
selected" all look like impossibility and are all navigable.

### 5.9 Two navigations that disagree is its own bug

**Case.** The desktop Help dropdown and the mobile Help accordion drifted apart
more than once: different items, and different link behaviour, one opening in a
new tab and the other navigating in place. Which product a user saw depended on
their viewport width.

**Rule.** Derive both navs from one array, or accept that they will diverge.
Every change to one is a change to the other, and a reviewer comparing a phone
against a laptop will report the difference as a bug, correctly.

### 5.10 A reference lookup must not cost the user their session

**Case.** Legal links navigated in place. In a client-rendered trading app that
unmounted everything: coming back re-ran market fetches, reopened websocket
subscriptions and rebuilt the chart. Reading a privacy policy cost you your
trading view.

**Rule.** Classify each link as a _destination_ or a _reference lookup_. A
destination replaces the current task; a reference lookup sits beside it and
should open in a new tab even when the target is an internal route. The test is
whether the user intends to come back, not whether the URL is yours.

This matters more the more expensive your mount is, and a trading screen is about
the most expensive mount there is.

---

### 5.11 Name the constraint that actually bound, and catch it before the last step

**Case.** Ybug #3, iOS. A new user's entire balance was one 1 PDEX faucet drip.
They filled the deposit form, reviewed the confirm sheet, ticked the terms - and
met a disabled button with, in red: "Your balance is not enough to pay the fee."

False. The fee was 0.0128 PDEX and they could pay it easily. What they could not
do was keep the 1 PDEX existential deposit the chain requires an account to
hold. The check was `walletBalance < fee + existential`, so anyone under ~1.013
PDEX could deposit NOTHING - and the person who is under it by construction is
every brand-new user, at the most valuable moment in the funnel, being told a
lie about fees.

**Rule.** When several constraints share one gate, the error must name the one
that actually bound, and say the number that would work. "You can deposit up to
X" and "add at least Y more" are actionable; "not enough for the fee" when the
fee is not the problem sends the user hunting in the wrong place.

**Second rule.** Validate at the input, not at the confirmation. The form knew
everything needed to say "you cannot deposit anything" before the user reviewed,
scrolled and ticked terms. Failing at the last step converts a form hint into a
dead end.

**Third rule, the systemic one.** The form validated with a hardcoded
`ESTIMATED_FEE = 0.02` while the modal used the real quoted fee, and the modal
ignored the amount entirely. Two components enforcing two versions of one chain
rule is how they disagree; the rule now lives once in `depositCapacity.ts` and
both ask it. The constant is safe only while it exceeds the real fee, and that
coupling is now written where the constant is used.

**Product note.** The frontend can only phrase this honestly; it cannot fix it.
If the faucet drips exactly 1 PDEX, every new user arrives unable to move it.
The drip must exceed ED + fees by something tradable - that is a faucet-side
change.

### 5.13 A lookup that never says "not found" makes every not-found screen unreachable

**Case (MM, 2026-10-02).** The Trade page had a careful "We could not find the
market" state, with tests. It could never appear. The market lookup matched
names by substring and, failing that, returned the first market in the list.
So a stale bookmark, a delisted pair or a typo opened a DIFFERENT market,
fully tradeable, under a URL naming another; and `ETHUSDT` opened `WETH/USDT`
whenever WETH was listed first, because "wethusdt" contains "ethusdt".

**Rules.**

1. A fallback inside a lookup is a decision about the user's money made where
   nobody can see it. Lookups return "none"; the screen decides what "none"
   means.
2. When you build a not-found state, check that the function feeding it can
   actually produce "not found". A tested empty state behind a lookup that
   never fails is dead code that looks like coverage.
3. Identifier matching is exact, after normalising punctuation and case.
   Substring matching on tickers is wrong as soon as one ticker is a suffix of
   another, and wrapped assets guarantee that it will be.
4. A not-found state offers the way out (here, Browse markets), and it applies
   to every mode of the page, not just the one that happened to have it.

## 6. The two-account model is the hardest thing to explain

This deserves its own section because it produced more confusion than anything
else, and Mitra inherits the same architecture.

### 6.1 Registration is on chain; the key is in one browser

**Case.** Users saw trading accounts listed that they could not sign with, after
switching browser, device or profile, clearing site data, or using a private
window. The account genuinely exists on chain. The key exists only in the browser
that created it.

**Rule.** Filtering those accounts out of the UI is **not** sufficient and is
arguably worse: it makes "does not exist" and "not usable here" look identical.
OFE greys them out and explains, so the distinction is visible.

**Reference.** `packages/core/src/helpers/signableAccounts.ts`, commits
`210b9bf7` and `815cd580`

### 6.2 State the irreversible consequence plainly

**Rule.** Clearing browser data without the mnemonic loses that key permanently.
Funds are safe - they belong to the funding account - but open orders from the
lost trading account can only be cancelled from a browser that still holds its
key. The mnemonic is offered once. Say so at the point of offering.

### 6.3 Explain why the design is this way

**Rule.** "Your trading account only signs orders, so you are not approving a
wallet popup for every order. It cannot withdraw your funds - that is the point."
A security model the user understands is one they will not fight.

---

## 7. Wallet and extension integration

### 7.1 Assume every extension is absent

**Case.** `ORDERBOOK-TESTNET-5`.
`TypeError: Cannot read properties of undefined (reading 'enkrypt')`

`window.injectedWeb3` only exists once a Polkadot extension injects it. The
provider destructured and indexed it unguarded, so a user with **MetaMask but no
Polkadot extension** crashed on the first iteration of the supported-extensions
list. An entirely ordinary configuration.

It surfaced as an unhandled promise rejection, not a render error, so it escaped
React entirely: no error boundary, no retry, just a permanently empty extension
list.

**Rule.** Absent and empty mean the same thing - no extensions installed - so
normalise rather than guard, and let the loop find nothing.

**The trap worth knowing.** The obvious one-line fix, setting
`window.injectedWeb3 = {}` early, is **wrong**. The mount poller treats any
non-null value as "extensions have arrived" and stops polling, so it would
permanently miss every extension that injects a moment later. That trades a crash
on one configuration for silent non-detection on all of them. The normalisation
must stay local to the read.

**Reference.** `@aksumite/react-providers` 1.0.4,
`src/ExtensionsProvider/extensionsStatus.ts` plus
`scripts/verify-extensions-status.mjs`. Mitra uses `@mitrabook`; ensure the
equivalent carries this fix.

### 7.2 Offering a wallet the browser lacks is correct behaviour, not an error

**Rule.** "MetaMask extension not found" is not a defect and should not alert.
The fix belongs in the UI - do not offer what is not installed - not in an error
report. See section 8.2.

### 7.3 The wallet allowlist is checked against the page URL, not against your metadata

**This entry replaces an earlier version that was wrong.** It previously said the
`https://` entry "had never matched, alongside a working bare hostname". That was
a guess dressed as a finding, and the evidence contradicts it: the `https://`
entry predated every error in the group by three days, and the bare hostname was
added later by someone already debugging this.

**Case.** `The source https://testnet.polkadex.ee/ has not been authorized yet`,
22 events, 6 users, across five days. Four successive explanations were tried and
three were wrong: a hardcoded fallback URL, a missing allowlist entry, a wrong
project id, a trailing slash. What finally identified it was reading **all** the
events in the group rather than the one representative event the issue page
shows:

```
https://testnet.polkadex.ee/                   <- user on the root
https://testnet.polkadex.ee/trading/LINKUSDT   <- user on a market page
```

Those are not two bugs. Both are `window.location.href`, which renders as
origin-plus-slash at the root and origin-plus-path everywhere else. So the value
being checked is the **document URL**, which no `metadata.url` setting can
influence, and which cannot be enumerated in an allowlist because it varies per
route.

**Rule.** Before theorising about a third-party verification failure, establish
_which_ value it is checking. If the reported value contains a path, it is the
document URL and no allowlist entry can ever match it.

Second rule, more general: a Sentry issue is a **group** of messages that
fingerprint alike. The issue page shows one representative event. Reasoning from
that sample as if it were the population is how three of those four wrong answers
happened.

Third: a session replay settles in one minute what stack traces argue about for
days. The replay showed the errors firing at T+0s during modal init, with zero
rage clicks and zero dead clicks across five minutes, which reframed the whole
thing as a probable cosmetic verification warning rather than a broken connect
flow.

### 7.4 A wallet library's defaults can freeze the tab, and the freeze will look like your bug

**Case.** Chrome "Page Unresponsive" on `/trading/PDEXUSDT`, intermittent, roughly
once after each deploy. It cost three wrong explanations before anyone paused the
debugger.

The wrong answers, in order, each plausible and each disproved by the next
occurrence:

1. Radix `react-dismissable-layer` setting `pointer-events: none` on `<body>`.
   Real, and it did make the consent modal unclickable, but rebuilding that modal
   on a native `<dialog>` did not stop the freeze.
2. An automatic reload in the route error boundary looping on a fresh `error`
   identity. Also real, also fixed, also not this.
3. Two unbounded `while` loops in the decimal formatter. Plausible on inspection,
   never demonstrated.

**What actually settled it.** DevTools, Sources, the pause button. The paused
thread was **not Main**. It was `sdk` - the `w3m-secure-iframe` served from
`secure.walletconnect.org` - stopped inside its `onAppEvent` handler with the
local variable `d = {target: 'metamask-inpage'}`. That frame listens on window
messages and filters every one it receives; MetaMask's content script emits a
continuous stream of them, visible in the console as repeating
`app-init-liveness` and `background-liveness` lines and
`MaxListenersExceededWarning: 11 close listeners added`. Together the frame never
stops working and Chrome declares the tab unresponsive.

**Nobody added that iframe.** `defaultWagmiConfig` in `@web3modal/wagmi` 5.1.11
defaults `auth` to `{ email: true, socials: [seven providers] }` and pushes an
`authConnector` if either is set. That connector constructs `W3mFrameProvider`,
which is the iframe. Passing no `auth` key inherits all of it: email login, seven
social providers, a third-party Datadog RUM agent inside the frame, and a
`magic.js` bundle - on every page, including a trading screen that has no use for
any of them.

**Rule.** A frozen tab is not necessarily your main thread. Pause the debugger
and read _which thread_ stopped before assuming the loop is in your render tree.
Console output cannot show a synchronous loop, because a loop logs nothing; the
console will be full of unrelated third-party chatter and you will read meaning
into it.

**Second rule, the one with teeth.** This library's defaults are **opt-out**, and
each one costs privacy or main-thread time. `enableAnalytics: true` was the first
to be found and removed. `auth` was the second, and it was worse because it was
invisible: absent from our config entirely, so no code review could see it. When
adopting a wallet SDK, read what its default config _constructs_, not just what
its options are named. Every default that reaches the network or the main thread
should be a decision someone made.

**Fix.** `auth: { email: false, socials: [] }` in `apps/hestia/src/config/wagmi.ts`.
Both halves are load-bearing: the library creates the connector when _either_ is
set, and its defaults set both, so disabling one alone changes nothing. The
condition is transcribed into `config/walletAuthPolicy.ts` and asserted by test,
so a version bump that changes it fails locally rather than on a user's tab.

### 7.2a A subscription's lifetime must not depend on its handler's identity

**Case.** Three reports from one tester in half an hour:

1. A limit order fills and the UI does not show it. Switch to another tab, come
   back, and it is correct.
2. Repeatedly asked to connect a trading account; fixed by disconnecting and
   reconnecting the wallet.
3. No order-completion notification.

**One cause for 1 and 3.** Every websocket effect listed its handler in the
dependency array:

```
}, [tradeAddress, onOrderUpdates, isReady]);
```

`onOrderUpdates` depends on `onHandleError`, `onHandleInfo` and
`onPushNotification`, which came from the settings provider. Its context value
was rebuilt on every render, and the toast handlers were an **inline object
literal** in the provider tree above it, so they had a new identity per render
too.

So: an order update arrives, calls `onPushNotification`, settings state changes,
the provider re-renders, the handler gets a new identity, and the effect tears
down and re-creates the very channel that delivered the update. **The act of
notifying the user destroyed the subscription.** Anything arriving in the gap was
lost, which is why only the 30-second poll and the window-focus refetch ever
corrected the display - hence "switch tabs and come back".

**Rule.** A subscription's lifetime depends on WHAT IT SUBSCRIBES TO: an address,
a market, whether the transport is ready. Never on the function that handles its
messages. Read the handler through a ref and the dependency array can state only
what it means.

**Rule, upstream.** Anything a provider hands out through context will end up in
someone's dependency array. Memoise the value, memoise every callback in it, and
put handlers that close over nothing at module scope. An inline `defaultToast={{
... }}` prop looks harmless and invalidates every consumer on every render.

**How this was caught, and how it is guarded.** Not by review - the handlers and
the subscriptions were all individually correct, and the defect existed only in
eight dependency arrays. The regression guard is therefore a SOURCE-LEVEL test
that reads the provider and asserts no handler name appears in any subscription's
deps, plus the converse, that each handler is read through a ref. It was verified
by reintroducing the bug and watching it fail. Precedent for the technique:
`errorRecovery.test.ts` asserts the absence of an export for the same reason -
some failure modes live in the shape of the code, not its output.

**Report 2 shared the root cause partially, and telemetry closed it within a
day.** The effect that drops a stale trading-account selection also had
`onHandleAlert` in its deps, so it re-evaluated "should I log this user out of
their trading account" on every render. That was fixed alongside the above. But
rather than assume that explained the report, the drop was made to report counts
to Sentry - `ready`, how many signable accounts existed, whether the list was
empty - because one render cannot distinguish a genuinely absent key from a
transient empty list, and only the sequence over time can.

ORDERBOOK-TESTNET-G arrived the next morning and settled it:

```
ready: true    signableCount: 0
emptySignableList: true    hasExtensionAddress: false
```

The **extension** address was missing at the same instant as the keyring. Both
empty at once is not a user with no accounts; it is a provider reporting
`isReady` before either had populated. So the `ready` flag did not mean what the
predicate needed it to mean, and no care inside the predicate could have known
that from a single render.

**Rule.** A "loaded" flag from a provider you do not own is a claim, not a
guarantee. Do not take a destructive action - and deselecting someone's signing
account mid-session is destructive - on the ABSENCE of data, however ready
something says it is. Require positive evidence: we can see keys, and this one is
not among them. An empty collection means "cannot tell" just as much as a missing
one does.

**And the cheaper lesson.** Shipping the diagnostic alongside the partial fix is
what made this a one-day question instead of a guessing game. It cost a handful
of lines and a deliberately narrow trigger; the counts alone were enough, so no
addresses were collected.

### 7.2b The bug that survives two correct fixes is a contract mismatch

**Case.** "Order completion message is not coming." Reported three times, and it
survived two fixes that were each real: the subscription churn that dropped
events (7.2a), and the notification being emitted from inside a pure
`setQueryData` updater that react-query is free to not run. Both genuinely
broken, neither the root.

The root: the engine serialises its websocket Order event with ABBREVIATED
field names (`st`, `fq`, `s`, `ot`, `m`, `u`), deliberately, to match the
GraphQL query shape - and the frontend mapper read the LONG names
(`item.status`, `item.filled_quantity`, `item.side`, `item.pair.base.asset`).
Against the real payload, every field that mattered was undefined.

**Why nobody saw it.** The failure's visible half worked. An undefined status is
not `"OPEN"`, so the provider's else-branch REMOVED filled orders from Open
Orders - the correct visible outcome, arrived at by accident. Only the notice
logic, which needed to distinguish CLOSED from CANCELLED from partial, got
nothing to work with and stayed silent. A wrong-shaped payload that half-works
is far more durable than one that crashes.

**Rules.**

1. When a symptom survives a correct fix, stop assuming the next cause is in
   the same layer. Two delivery-layer fixes were right and insufficient; the
   third cause was in the DATA. Walk the value from producer to consumer once,
   reading each side's actual serialisation - the engine's Rust struct named
   the fields, and five minutes in the backend repo settled what days of
   frontend reasoning had not.
2. A blind `as` cast on wire data (`item.status as OrderStatus`) converts a
   contract mismatch into undefined-typed-as-string, which flows silently. Wire
   payloads get parsed by a total function that returns null for shapes it does
   not recognise, so an unknown payload is DROPPED VISIBLY, not half-processed.
3. Accept both serialisations when the producer has changed shape once already:
   a parser pinned to the new shape does to a rollback exactly what the old
   code did to the upgrade.
4. Pin the producer's real payload in a test, field for field, copied from the
   producer's source rather than from the consumer's assumptions. The frontend
   type for this event was wrong in every field that mattered and compiled
   perfectly.

**MM addendum (2026-10-02).** MM carried this entry, word for word, for six
weeks while its own forked `subscribeOrders` still read the long names. The
lesson was copied; the fix was not, because the fork predates it and nothing
tied the two together. Fixed by porting OFE's parser and moving the mapper into
`orderFromEvent.ts`, a function of a string, so the engine's real payload is
now pinned in a test (the old mapper fails all six).

5. A learnings entry that names a fix is a claim about ONE codebase. When this
   file is read on behalf of a fork, every "fixed" in it is a question - is it
   fixed HERE? - answered by grepping the fork for the defect, not by reading
   the entry.
6. Wire quantities are strings; compare them as numbers. With the payload
   parsed, MM's partial-fill check still compared `filledQuantity` strings,
   and "10" > "9" is false. Same port, same day: OFE's `orderUpdateNotice`
   (decides from the payload, so instant fills are announced),
   `noticeDedupe` (one notice per state, not per channel) and `fillReport`
   (reports what traded, not what was placed).

### 7.2c A service worker that caches documents can serve your users last week's bugs

**Case.** The "Page Unresponsive" freeze that survived SIX fixes, each of which
repaired a real bug. It kept "returning" with no code change explaining either
the remission or the recurrence. The observation that cracked it, from the
person testing: a bookmarked shortcut froze; incognito was always fine.
Incognito runs no service worker.

**The mechanism.** next-pwa's default runtime caching serves DOCUMENTS with
NetworkFirst, a 10-second network timeout, and a 24-hour cache. On any load
where the server took more than ten seconds - the freezes always correlated
with slow loads - the service worker silently served yesterday's HTML. That
HTML names its own build's content-hashed chunks, which are cached immutably,
so an ENTIRE OLD BUILD executed: including builds still containing the genuine
main-thread loops fixed since. Users were intermittently time-travelled to
builds from before each fix.

It also explained a background mystery: Sentry kept receiving events from URLs
in the pre-rename format days after that build was replaced. Those were not
stale links - they were stale BUILDS, running.

**Rules.**

1. Documents are NetworkOnly while online. A slow server must produce a slow
   load, never a time-travelled one. Ten seconds of spinner is strictly better
   than yesterday's bugs, because a slow load is diagnosable and a stale build
   is a haunting: it un-ships every fix at random, per user, per navigation.
   Content-hashed assets may cache forever; the document that CHOOSES the
   assets may not.
2. "The bug returned with no code change" plus "the fix deployed with no
   effect" is the signature of executing a different build than you think.
   Check WHICH build the user is running before doubting the fix - a build id
   in a console log line would have saved six rounds here.
3. The incognito comparison is free and nobody thinks to ask for it: same
   machine, same network, same site, no service worker, no extensions, no
   storage. Any bug that differs between the two lives in exactly that list.
4. When overriding next-pwa's runtimeCaching with extendDefaultRuntimeCaching,
   custom entries are prepended BEFORE the default asset caches - a broad
   document pattern there swallows script and image requests before the asset
   entries see them. Match `request.mode === "navigate"`, nothing wider.

### 7.2d One tester's structured sweep found what weeks of ad-hoc reports did not

**Case.** A single session of methodical testing (Aug 26) with a control wallet
produced four precise reports. Worth recording how each was closed, because the
four causes lived in four different layers.

**Enkrypt orders (critical).** The tester isolated it themselves by re-running
the identical flow on Polkadot{.js} - the control test turned "orders are
broken" into "orders are broken ON ONE WALLET", which is most of the diagnosis.
Cause: all four signRaw call sites omitted the required `type: "bytes"` field;
polkadot-js tolerates that, Enkrypt validates it. Hidden by `getSigner`
returning `any`. Rule: a control test that varies ONE component is worth more
than ten reproductions of the failure.

**Withdraw rejected on every wallet (critical).** Backend: the `withdraw`
mutation was the only extension-capable mutation WITHOUT the
extension-signature fallback (`verify_extension_signature` against the main
account) that place_order, cancel_order and cancel_all all have. Rule: when
n-1 similar endpoints share a verification pattern and one differs, the
different one is the bug. Also pinned a contract: the extension signs
JSON.stringify(payload), the server verifies serde_json::to_string(&payload) -
so field order and types must match byte for byte, and `amount` must stay the
user's typed STRING end to end (a Number() round trip emits scientific
notation for small amounts, which rust_decimal rejects).

**Duplicate fill toast (cosmetic, but trust-eroding).** The engine publishes
every order event to BOTH the trade-address and main-address channels, and the
frontend subscribes to both. The caches are keyed and idempotent; the toast was
not. Fix: dedupe announcements by order STATE (id + status + filled), not by
channel - gating on "which subscription" would silence users who only have the
main-address subscription. Rule: side effects driven by an at-least-once event
stream need idempotency keys, exactly like consumers of any message queue.

**Silent cancel (critical).** Two stacked defects. A passworded keyring pair
reloads LOCKED whenever the accounts provider re-initialises mid-session (the
empty-password auto-unlock only helps unprotected pairs) - that is why cancel
"worked earlier, then stopped". And the locked branch opened the unlock modal
from INSIDE a closing PopConfirm (Cancel All: a PopConfirm inside a Dropdown),
Radix tearing down dismissable layers in the same gesture - when the modal lost
that race, the user got: confirm closes, nothing happens, no error, forever.
Fix: announce the locked state with a toast BEFORE attempting UI, and defer the
modal open by one macrotask so the teardown completes. Rule: never open one
library-managed layer from inside the dismissal of another; and any branch that
redirects a user's action into a different flow must SAY so - a silent branch
plus a lost race equals an unfalsifiable "nothing happened".


**MM addendum (2026-10-02).** Neither of the two critical fixes above had
reached MM's fork. Ported both, and the second went further than OFE's: OFE
stringifies `amount` on the extension branch only, but the same object is what
gets POSTED on both branches, and serde rejects a number for a String field
before any signature is checked. MM's Transfer page passed the parsed number
through an `as never` cast, so every trading -> funding transfer from MM would
have failed at parse time on every wallet. Rules from the port:

1. A cast that silences the compiler at a call site (`as never`, `as any`) on a
   money path is a defect report waiting to be filed. Removing this one turned
   the bug into a compile error, which is the guard now.
2. A source scan proves a rule only if a planted violation fails it. The first
   "no literal signRaw outside the helper" scan matched `.signRaw(` and passed
   `signer.signRaw!(`; it now matches any reference.
### 7.2e A live screen that stops moving says nothing, so it must never stop

**Case (MM, 2026-10-02, found by reading, not by report).** Two ways every
live number in the app could freeze for the rest of a session, with no error
on screen:

1. The websocket client had `retryAttempts: 5`, about thirty seconds of
   backoff. Close the laptop over lunch and every subscription was errored
   when it woke, and nothing resubscribed. Book, balances, open orders: all
   still on screen, all stale, until a reload.
2. Three stream mappers `throw` when an event named an asset or market not in
   the list loaded at startup. A throw inside an rxjs `map` is an error
   notification: it ends the stream. One event for a newly listed asset ended
   live balances.

And a reconnect that DID succeed still lost everything sent while the socket
was down. Book diffs here are absolute levels, so a missed diff leaves a stale
level, possibly a crossed book, until that price changes again.

**Rules.**

1. A stale live view is worse than an error, because it looks exactly like a
   quiet market. Anything that can end a live stream - a retry budget, a
   throw, an unhandled error - is a freeze bug, even when every individual
   piece is "working as configured".
2. Reconnecting is half the job. Subscriptions resume; missed events do not.
   Every reconnect has to refetch the snapshots it was diffing against.
3. Unlimited retries need a capped wait. graphql-ws's default backoff is
   uncapped exponential: with unlimited attempts the tenth wait is 17 minutes,
   which is a freeze with extra steps.
4. Inside a stream, an unknown entity costs one event, never the stream: drop
   it, say so in the console, carry on.

Not yet done: nothing on screen says "reconnecting". Rule 1 argues it should.

### 7.3a Mount a wallet stack on the pages that use it, not on all of them

**Case.** `Web3ModalProvider` wrapped the whole app from the root layout, so
every route booted the EVM stack on load: WalletConnect core, the
`verify.walletconnect.org` iframe, the injected connector and its MetaMask
handshake, EIP-6963 discovery, the Coinbase SDK. Exactly four files call a wagmi
hook and all four are under bridge and faucet. The trading screen paid for all
of it and used none of it.

**Rule.** A wallet stack is not application infrastructure, it is a feature of
the pages that connect wallets. Scope it there. On a trading screen the cost is
paid on the one page where startup latency is most visible.

**The mechanism matters as much as the decision.** A plain conditional is not
enough: a static import lands in the shared client bundle whether or not the
component renders, and `createWeb3Modal` runs at module scope, so evaluating the
module is what boots WalletConnect. It has to be `next/dynamic` with
`ssr: false`, so the code sits in its own chunk that is never fetched on routes
that do not render it.

**The restructure that was rejected, and why.** The obvious approach - move the
provider into the bridge and faucet route layouts - is worse. The root layout
calls `headers()`, which forces dynamic rendering app-wide. Removing it lets
other routes render statically, and a client component calling
`useSearchParams` without a Suspense boundary fails the BUILD under static
rendering. Three components do that. Fixing a runtime freeze by introducing a
build-time failure in unrelated pages is not a trade worth making. Before moving
a provider out of a root layout, check what else that layout's dynamic rendering
was quietly holding up.

### 7.4a The top layer is invisible to every library that reasons about z-index

**Case.** The testnet consent checkbox could not be ticked, and hovering it
showed a resize cursor. Reported as "the pointer transforms to scroll".

Both symptoms, one cause. `react-resizable-panels` registers `pointerdown` and
`pointermove` on `document.body` in the **capture** phase, and when the pointer
falls within a handle's hit area it runs:

```
event.preventDefault();
if (!isWithinResizeHandle(target)) event.stopImmediatePropagation();
```

A capture listener on `<body>` fires before the event can reach anything inside
it, so `stopImmediatePropagation` deletes the click on its way to the checkbox.
The same path calls `setGlobalCursorStyle`, which injects
`*{cursor: ns-resize !important}` - a rule applying to every element on the page,
which is the cursor the reporter saw.

**The library does guard against this**, with a comment naming a modal as the
case: it compares stacking order between the click target and the handle. But
`compare` is a fork of `stacking-order@2.0.0`, and it reads z-index and DOM
order. The browser's **top layer** is expressible in neither. A `<dialog>`
opened with `showModal()` is drawn above everything and, to that comparison,
is not there at all.

**Rule, and it generalises well beyond this library.** `showModal()` buys a real
focus trap, a real `::backdrop`, inertness, and immunity from z-index wars. What
it does not buy is visibility to third-party code that reasons about stacking,
which is most code that tries to detect "is something above me". Before moving a
modal into the top layer, list what else on the page does pointer hit-testing at
the document root.

Worth recording honestly: the native `<dialog>` rewrite in 7.4 is what created
this. A Radix modal has a z-index that `compare` can read. Escaping one
library's pointer bookkeeping put the same component inside another's blind
spot, and the symptom was close enough to the original that it read as the same
bug not being fixed.

**Fix.** `disabled` on a resize handle short-circuits its registration. Disable
every handle while the gate is up and the library's registry is empty, at which
point it attaches no listeners at all - nothing to preventDefault, nothing to
stop, no global cursor rule. Tie it to the same condition as the notice itself,
since nothing behind a blocking gate should be resizable anyway; two conditions
that can drift apart is how this kind of fix rots.

### 7.5 A URL that cannot be read aloud, and a fallback that hid every mistake

**Case.** `/trading/PDEXUSDT`. A market is named `PDEX/USDT`, a slash cannot sit
in a path segment, so the two tickers were jammed together. Where one ends and
the next begins is then a guess: `WETHUSDT`, `USDCUSDT`, `LINKUSDT`. Canonical
form is now `PDEX-USDT`.

**The defect found while changing it was the more serious one.** Resolution ran:

```
markets.find(v => v.name.replace(/[^a-zA-Z0-9]/g,"").toLowerCase()
                   .includes(id.toLowerCase()))
  ?? markets.find(v => v.id === id)
  ?? markets[0];
```

`includes` is a substring test, so `PDEX` "matched" `PDEX/USDT`, first entry
winning. And an id matching nothing fell through to `markets[0]`: a typo, a
retired pair, or a link from before a rename loaded a **different market** and
let the user trade it, with the address bar still naming the first one. Nothing
threw, so nothing was reported.

**Rule.** On a financial product, an identifier that resolves to nothing must
resolve to _nothing_. A positional fallback converts a visible 404 into an
invisible wrong answer, and the wrong answer is the one that costs money. The
not-found screen quotes the id back, because the usual cause is a truncated
link and seeing it is what makes that obvious.

**Second rule: removing fuzziness breaks whatever was relying on it.** The
balances and open-orders tables link to `/trading/<ticker>` - "trade this
holding" - which only ever worked _because_ of the substring match. Exact
matching alone would have turned every Trade button into a not-found. Before
deleting a loose rule, find what it was silently carrying, then support that
case deliberately: a full base ticker resolves, a prefix does not.

**On the redirect.** Legacy URLs rewrite themselves once the market list
arrives, because nothing can split `PDEXUSDT` without knowing the tickers, so it
cannot happen server-side. An automatic navigation in an effect is the pattern
that produced the unresponsive error boundary, so the terminating condition is a
property of a pure function rather than a hope: `canonicalMarketPath` returns
null when the URL is already canonical, and a test feeds it its own output and
requires null. Add a `useRef` so it fires once per mount, and `replace` rather
than `push` so Back does not walk the user through it again.

### 7.6 Every screen that can send funds must name the destination against the account the user believes they are using

**Rule.** If a flow can send value to an account other than the one the app is
currently displaying, the confirm screen must say so in words, before signing.
"The destination field is on screen" is not sufficient: the user reads it as a
label, not as a choice they made.

**Case.** A tester bridged 0.01 ETH from Sepolia and it arrived. They bridged a
second 0.01 ETH and after fifteen hours it had arrived nowhere they could see.
They filed it as possible fund loss and asked whether the relayer had dropped
it. It had not. The Confirm Transaction dialog had shown the destination as
"Substrate Account 1" while they were signed in as "test account" — two
accounts in the same extension — and the funds went exactly where the dialog
said.

The bridge kept its own `substrateAccount` in local state, chosen from the raw
extension account list, with no connection to the account the rest of the app
calls "yours". Nothing anywhere said the two could differ. And because the app
only ever displays the signed-in account, a transfer to a sibling account is
visually identical to one that vanished: same empty balance, same empty
history, same fifteen hours of worry.

**The cost is not the transfer, it is the ambiguity.** The funds were safe the
whole time. What we shipped was a state in which the user could not tell safe
from lost, and neither could we until someone read the provider.

**On the comparison.** Warn on the KEY, never on the printed address. The same
account renders as a different string under every SS58 prefix — Polkadex is 88,
extensions commonly hand back 42 or 0 — so a string comparison would have fired
on every transfer ever made, and a warning that always fires is a warning nobody
reads. Decode both sides, compare bytes. And an address you cannot decode
resolves to "unknown", never to a mismatch: a warning raised because we could
not READ an address is indistinguishable, to the user, from a warning that their
funds are going somewhere else.

**On the near miss.** `encodePolkaAddress()` encoded with SS58 prefix 0 instead
of 88 and looked like the cause for an hour. It is dead code with no call sites,
and the transfer decodes to raw bytes where the prefix does not exist. The
lesson is the one from 7.2: an `any` at a boundary — `destinationAccount: any` —
invites you to reason about the boundary instead of reading it.

### 7.7 "Left after" must subtract everything that leaves, and nothing that stays

**Rule.** A remaining-balance figure has exactly one correct definition:
`balance - (what leaves)`. The existential deposit does not leave. The amount
being sent does.

**Case.** The bridge confirm screen computed `balance - fee - existential`, and
a tester reported the figure wrong on two separate transfers. Two independent
errors:

1. The bridged amount was never subtracted. Bridging native ETH moves the amount
   out of the same balance that pays the gas. The code was written for the USDC
   route, where the bridged asset and the fee currency differ and the omission
   is invisible.
2. The existential reserve was subtracted. It is the floor that stays behind,
   not a cost.

They point opposite ways and partly cancelled, which is why it passed review and
why it took two reports to characterise.

**It was not only cosmetic.** The same sum gated submission, so bridging your
whole ETH balance passed the check (`balance >= fee`) and then failed on chain.
Sufficiency and remainder are different questions; the old code answered both
with one subtraction. Keep the reserve in the first and out of the second.

### 7.8 Name the boundary between "bridged" and "deposited", or users will assume there isn't one

**Rule.** When funds must cross two hops to become usable, the first hop's
success screen must state the second hop, by name, with the action to take.

**Case.** Two reports in the same batch: "bridged WETH did not auto-move to
Trading" and "the bridge deposit is missing from Transaction history". Both are
correct observations of intended behaviour. Bridging lands funds in the funding
account; moving to Trading is a separate deposit, and there is no auto-deposit
anywhere in the bridge code. Transaction history is OCEX deposits and
withdrawals between funding and trading accounts, so a Hyperbridge transfer is
neither and will never appear there however long you wait.

Section 6 says the two-account model is the hardest thing to explain. The bridge
adds a third location, and every place we stay silent about it gets filed as a
bug — which costs a tester's afternoon and ours.

**Also fixed alongside.** Withdrawals in that history polled every 30s; deposits
had no `refetchInterval` at all, so a genuine OCEX deposit that settled while
the page was open never appeared until remount. Two different causes arriving as
one sentence — "my transfer is missing" — is the normal case, not the unusual
one. Separate them before fixing either.

---

### 3.7 A theme's semantic colours are not portable between its own themes

**Case.** A palette audit during a rebrand found the light theme failing WCAG on
the two colours that matter most in a trading UI. The stylesheet defined
`--up: #2ebd85` and `--down: #f6465d` once, at `:root`, and the light theme
overrode the neutrals and the accent but not those two. Against white they
measure **2.40 and 3.53**, both under the 4.5 body-text floor.

Every price change, every P&L figure and every fill notice on the light theme
had been failing contrast since the theme was added. Nobody had reported it,
which is normal: the colours are recognisable enough to read if your eyesight is
good, and the people who cannot read them do not know there is a number there.

**Rule.** When a theme overrides surfaces it must re-derive every colour that
sits ON those surfaces, semantics included. The tell is a token defined once at
`:root` and never mentioned in the theme block - it looks deliberate, because
"the P&L colours are conventional and do not change" is a true sentence about
hue and a false one about lightness.

Keep the hue, change the lightness: the light pair here is 156 and 351 degrees
against the dark pair's 157 and 352, so they are the same colours, darkened
until they pass.

**Second rule, from the same audit.** The label colour on a filled accent button
flips between themes and nothing warns you. Black on the dark gold is 8.90 and
white on it is 2.22; on the light theme it reverses. Make it a token. It is
invisible to whoever picks the accent and obvious to whoever uses the button.

### 3.8 A preference toggle must be re-derived per theme, or it undoes one

**Case.** Found immediately after fixing 3.7. The red-up setting - which swaps
the P&L colours for traders who read red as rising - was a single CSS block:

```
[data-updown="redup"] { --up: #f6465d; --down: #2ebd85; }
```

Those are the DARK theme's values. A light-theme user who turned the setting on
got them back, which is precisely the contrast failure just fixed, restored
through a preference almost nobody on the team switches on.

**Rule.** Any rule that overrides a themed token has to exist once per theme.
The combination `[data-theme="light"][data-updown="redup"]` is a real state a
real user can be in, and it was unreachable by every test and every screenshot
because it needs two non-default settings at once.

**Why this is worse than the bug it restores.** A user who flips two colours
believes they changed the order of two colours. They have no reason to suspect
they also changed the contrast, so if they find the screen harder to read they
will blame their eyes or the app generally, and will not think to turn the
setting back off.

**How to find these.** Count the states, not the rules. Two themes times two
P&L conventions is four combinations; the stylesheet described three.

### 5.12 A rename guard that reads text cannot see a logo

**Case.** A rebrand found the favicon still serving a purple gradient square
containing a "P" - the mark of the brand from **two** renames earlier. Every
browser tab, bookmark and home-screen icon had been showing a dead brand for
months, through two separate rebrand efforts that each believed they were
complete.

The repo had a guard specifically for this. It passed every time, because it
greps for the brand NAME and a logo is path data and hex codes. The one file
guaranteed to be seen by every visitor was the one file the guard was
structurally unable to inspect.

**Rule.** A brand guard needs a second half pointing the other way. The first
asserts the name is ABSENT from components. The second asserts the current name
and accent are PRESENT in the artwork - the share card renders the name as text,
and every icon carries the accent, so both are greppable if you check for their
presence rather than their absence.

Artwork is excluded from the first guard because it legitimately contains the
name. Exclusion without a compensating check is how it rots.

**The same shape appears elsewhere.** Anything excluded from a guard for a good
reason needs a different guard, or the exclusion becomes a blind spot that grows
quietly. A list of exclusions is a list of things nothing is checking.

### 9.8 A runtime title is invisible to every link preview

**Case.** An app set its title and description in `main.tsx` from a single brand
config, deliberately, with a comment explaining that the build tool "cannot read
TypeScript at HTML transform time". The reasoning was sound and the constraint
was false - the same build config already imported TypeScript from that exact
directory.

The cost was not the title. Crawlers do not execute JavaScript, so the page had
**no** Open Graph tags, no description and no image. Sharing the product in
Slack, Telegram, X or iMessage produced a bare URL - on a product whose growth
depends on traders sharing it.

**Rule.** Anything a crawler must see has to be in the HTML the server sends.
Runtime metadata covers client-side navigation and nothing else.

**The transferable part is the false constraint.** A comment explaining why
something cannot be done is worth checking against the build config before it is
inherited. This one had survived long enough to shape the file around it, and
the fix was a twenty-line plugin that injects from the same single source, so
the rename stays a one-file edit and the crawler gets static tags.

Make it throw on an unreplaced placeholder. A build that succeeds with a share
card reading "%BRAND_NAME%" is the failure this is meant to prevent, and nobody
checks a preview card after a rename.

### 1.9 A renamed token is two changes, and only one of them is safe

**Case.** A settlement chain was renamed, and its native token with it. The
obvious move - find and replace the old symbol - would have broken trading, and
it is worth being precise about why.

The old symbol appeared in two completely different kinds of place:

| kind | example | safe to change |
|---|---|---|
| copy | "charges network fees in PDEX" | yes |
| identifier | `{ ticker: "PDEX", id: "PDEX" }`, `isAssetPDEX()`, market `PDEXUSDT` | **no** |

The identifiers are what the front end sends to the chain and the engine. They
are only renameable when the runtime renames them, and market names move at the
same time. A front end that renames them first stops matching on its first
deploy, and the failure is a silent empty balance rather than an error.

**Rule.** Separate the DISPLAYED symbol from the TRANSMITTED id in config, as
two fields, and map one way only:

```
engine -> user     map old id to new symbol
user   -> engine   never mapped, ever
```

**Give the mapping no inverse.** Not a discipline, a construction: if there is
no `toAssetId()` to call, nothing can accidentally send a display string to the
chain. A test that asserts the module exports no inverse is cheap and states the
intent better than a comment.

**Make the mapping announce its own death.** When the chain catches up and the
two fields become equal, every function becomes an identity and should be
deleted. A test that fails at that moment is what stops a no-op mapping living
in the render path for years.

**What the partial edit looks like, because I did it.** Replacing some strings
and not others produced sentences reading "Aksum Network charges network fees in
AKSUM... you need about 0.02 PDEX" - two names for one token in one sentence,
which is worse than not having started. Convert whole sentences, then grep for
the old symbol in strings specifically.

**And check the render path, not just the copy.** Balance lists rendered
`asset.ticker` straight from the engine, so the native token still showed the
old symbol in the one place users look most. Config that nothing reads changes
nothing - the same failure as a `CHAIN` block that existed, was tested, and had
no callers.

### 9.7 A guard that only sees tracked files is a commit behind

**Case.** During a rebrand, two repo guards were verified by planting a
violation in a new file and re-running them. Both passed. Both used
`git ls-files`, which lists tracked files only, and the planted file was new.

The reasoning in the script was explicit and sounded right: "an untracked
scratch file is not shipped, and flagging it would train people to pass
--no-verify". True of a scratch file. False of the case that matters, which is a
developer adding `src/components/Foo.tsx` containing the thing the guard exists
to catch, running preflight, being told it is clean, and committing.

New files are where a fresh violation is most likely to be, and they were the
one place these guards could not look.

**Rule.** Scan tracked files plus `git ls-files --others --exclude-standard`.
That covers new source files while still skipping gitignored paths, so
`node_modules` and build output stay out. A file git would happily add is a file
about to ship.

**How it was found, which is the transferable part.** Not by reading the script.
By planting a violation and checking the guard actually failed. A guard nobody
has seen fail is a guard nobody has tested, and the first three times this was
done in this repo it found one real hole and confirmed two.

### 7.9 A mock written from a type inherits the type's lie

**Case (MM, 2026-10-02).** The wallet provider types `getPair(address)` as
`KeyringPair | undefined`. It forwards to @polkadot/ui-keyring, which THROWS
"Unable to retrieve keypair" when the key is not in this browser. Every caller
was written against the type (`if (!pair) ...`), so none of those branches ever
ran. The worst caller read the pair during render: a trading account
registered on chain but created in another browser (registration is
on chain, the key is in one browser only) crashed the Trade page instead of showing the gate's own
"your key is in another browser" message.

The test for that message passed throughout, because its mock was
`getPair: () => undefined`: written from the type, so it reproduced the
contract the code assumed rather than the one it got.

**Rules.**

1. At a library boundary, read the implementation of anything that can fail,
   not its type. "Returns undefined" and "throws" need different code, and
   only one of them is in the `.d.ts`.
2. A mock for an external dependency should fail the way the real one fails.
   Write it from the implementation or from an observed error, never from the
   signature.
3. When the boundary lies, wrap it once (`pairOrUndefined`) and scan the source
   so nothing calls around the wrapper.

## 8. Observability discipline

Not UX directly, but it determines whether you find out about UX problems.

### 8.0 An untitled issue is an unread issue

**Case.** `ORDERBOOK-TESTNET-B` sat in Sentry for two weeks titled `<unknown>`,
accumulating ten events across NINE users, while everyone - including me -
triaged around it. It was finally identified from its payload:

```
"target": "[object WebSocket]", "type": "error"
mechanism: onunhandledrejection, handled: no
```

A raw DOM `Event`, thrown as an unhandled promise rejection. Sentry derives
titles from `Error.message`; a DOM Event has none, so the issue was
undiagnosable at a glance and got skipped every time. The cause: every
subscription called `observable.subscribe(cb)` with a `next` handler and NO
error handler, so a dropped websocket had nowhere to go and RxJS rethrew it
asynchronously.

**Rules.**

1. An issue with no title gets no attention, however many users it hits. Treat
   `<unknown>` as a P2 in its own right - not "we will get to it" but "we
   cannot even see what this is". Nine users is what that costs.
2. Never `subscribe(next)` without an error handler. The failure does not stay
   inside the stream; it escapes as an unhandled rejection and arrives in
   telemetry stripped of everything that identifies it.
3. When the thrown value carries no message, the LABEL is the whole diagnostic
   payload. "[orderbook] subscription closed unexpectedly" is actionable;
   `<unknown>` is not. Name the stream at the point of failure, because nothing
   downstream can recover it.
4. Report once per stream per session. A flapping socket fails dozens of times
   a minute and the tenth report teaches nobody anything - same reasoning as
   the ignore-list.

**And the companion finding, same week.** `ORDERBOOK-TESTNET-N` ("Toast error
had no usable title") fired three times with `titleType: "undefined"` during the
tester's Enkrypt session - our own instrument catching the moment their real
error was discarded. Three mutation handlers declared `onError: (error: Error)
=> onHandleError(error.message)`. The `: Error` annotation is a claim, not a
check: react-query passes whatever was thrown, and an injected wallet throws
`{ code, message }`. `.message` was undefined, so the user saw "Something went
wrong" while the console held `8546: type is not bytes: signer_signRaw`.

**Rule.** At any boundary where you catch a value you did not throw - error
handlers, event handlers, wire payloads - the type annotation is documentation,
not enforcement. Extract defensively, and make the extractor incapable of
throwing: a test threw a hostile getter at ours and it fell over, which in
production would have replaced a bad message with no message and a second
unhandled rejection.

### 8.1 Source maps or you are guessing

**Case.** I misdiagnosed the `toString` crash from a minified stack, attributing
it to the wrong module and picking the plausible explanation. Source maps showed
it was the error toast at a specific line.

**Rule.** A minified stack invites a confident wrong answer. Wire releases and
source maps before you need them.

### 8.2 Filter noise, but write down what must never be filtered

**Case.** OFE has a noise filter for wallet-rejection and extension-context
errors. It also has an explicit **over-match guard** test listing errors that must
always report - including the enkrypt crash, which was in that list as a known
real defect before it ever fired.

**Rule.** Every noise filter needs a companion test of things it must not
swallow. Otherwise the filter grows until it hides the next real bug.

**Reference.** `apps/hestia/src/sentryNoise.ts` and `sentryNoise.test.ts`

### 8.3 Count distinct advisories, not alerts

**Rule.** Dependabot inflates counts per manifest and per path. 102 alerts is not
102 problems. Refresh the tree first, then count what survives.

---

### 8.4 Some failures produce no exception, so your telemetry is blind to them by construction

**Case.** "I cannot tick the checkbox" throws nothing. No error event, no replay,
no breadcrumb. Sentry could not have shown this no matter how well configured,
and the only reason it surfaced at all is that a human mentioned noticing it "a
few times".

**Rule.** For any control that blocks progress, ask what it looks like in
telemetry when it fails to respond. If the answer is "nothing", add an explicit
signal: report once when the blocking UI has been open beyond a threshold without
being satisfied.

Carry the one field that discriminates the causes. Ours is `document.readyState`:
`loading` points at a busy main thread, `complete` points at something covering
the element. Without it the report says only "someone was stuck", which is where
you already were.

Report **once per stall, not once per render**, or one stuck user becomes forty
events and the signal is discarded as noise.

### 8.5 An error reporter can be the thing that is lying

**Case.** `ORDERBOOK-TESTNET-W` collected 156 events over a month, all reading
"FindUserByMainAccount returned HTTP 200 with no data and no errors". An earlier
issue said the same of `GetMarketTickers`, and a backend root cause was written
up on the strength of it. Both were produced by our own error link. It read
Apollo 3's callback fields (`graphQLErrors`, `networkError`, `response`) after the
upgrade to Apollo 4, which passes `{ error, result, operation }`. A `: any` on
the callback kept the compiler quiet, so all three names were always undefined.
Every failure fell into the "neither bucket" branch and was called an empty 200.
Whatever the server actually said was thrown away, and every network failure
with no response was classed "cancelled" and not reported.

The classifier had passing tests the whole time. They fed it hand-built facts;
nothing tested the link that was supposed to produce those facts.

**Rules.**

1. When telemetry keeps saying something surprising about another system, check
   the instrument before the system. "The server says nothing" was a claim
   about the backend made entirely by frontend code.
2. After a major-version upgrade of any library that hands you a callback, grep
   for every callback you give it and check its parameter against the new
   types. `: any` on a callback parameter turns a rename into silence.
3. Test the reporter end to end: real client, real link, fake only the network
   (a `fetch` that returns real `Response` objects). A replay of a 200 carrying
   an `errors` array through the old link reproduced the production message
   word for word, which is the proof that this was the cause.
4. Write the correction where the wrong claim was written, dated, and keep the
   original. A root cause built on a broken instrument gets re-cited otherwise.

MM check: `mitrio-exchange-fe/src/core/helpers/graphql.ts` has the same
Apollo 3 destructuring on Apollo 4, so the same silence.

**MM: fixed 2026-10-02.** Applied by hand, not copied: OFE's fix also rebuilt a
450-line classifier and imports `@sentry/nextjs`, neither of which MM has. MM
took the essential part - read Apollo 4's `{ error, operation }`, typed with
Apollo's own `ErrorLink.ErrorHandlerOptions`, and tell the four error classes
apart with their `is()` guards (`core/helpers/graphqlError.ts`). Tested per rule
3: real client, real link, fake fetch returning real `Response` objects. Against
the old link the 200-with-errors case printed "failed with no graphQLErrors and
no networkError - check the endpoint URL, CORS, and that a transport exists",
word for word. Renaming the destructured field back now fails `tsc`.

---

## 9. Release integrity: a UX fix that does not ship is not a fix

Three separate times this period, work appeared done and was not live. Mitra
should start with these guards rather than discover the need for them.

### 9.1 Stamp the artifact, not the checkout

**Case.** A deploy shipped nothing because the fix was uncommitted. It was only
detectable because two builds had an identical `built_at`.

**Rule.** The release stamp must report the built artifact's identity and warn
loudly when it disagrees with the checkout. OFE now emits `commit`, `build_id`
and `packaged_from_head`, and `packaged_from_head` matching `commit` is the check
worth running after every deploy.

### 9.2 Declare every build input and output to the task cache

**Case.** Turbo replayed a stale build because `NEXT_BUILD_ID` was not in
`build.env`. Separately, the PWA service worker was never written because
`sw.js` was not in `build.outputs` - a cache hit silently omitted it.

**Rule.** Any env var that changes output goes in `build.env`. Any generated file
goes in `build.outputs`. Both failures are silent.

### 9.3 Next.js only exposes NEXT_PUBLIC_ and the next.config env block

**Case.** `SENTRY_ENVIRONMENT` was set correctly in the deploy env and was
`undefined` in the browser, silently.

**Rule.** A `process.env.X` read in client code that is not `NEXT_PUBLIC_` and not
in `next.config.js`'s `env:` block is `undefined` with no warning. OFE added a
build-time checker that cross-references every read against that block. The error
message ends with a deliberate note: do not "fix" this by setting the variable in
the deploy env file, it is already set there, that is not the problem.

**Reference.** `scripts/check-env-reachability.js`

### 9.4 Guard the publish, not the publisher

**Case.** `yarn build` failed on the type-declaration step **after** writing valid
JS. `files: ["dist/**"]` meant publishing would have shipped a new version number
containing old code and mismatched types.

**Rule.** `prepublishOnly` doing a clean rebuild makes a half-built tarball
impossible to publish regardless of what anyone types. Note also that a build
exiting non-zero while leaving a plausible-looking `dist/` is a trap that will
catch someone.

---

### 9.5 The release tag must be the identity everything else already uses

**Case.** Testnet events carried `release: 6.108.0` while the build stamp said
`0.1.0-167ac0b1`. Something in the deploy environment exported a `SENTRY_RELEASE`
that named no build we ship, and it took precedence over the build id.

This is not cosmetic. Release tagging is the only mechanism that answers "did the
fixed build produce this error", and without it an error after a deploy is
indistinguishable from a stale bundle still open in someone's tab. Its absence
directly caused three wrong conclusions in a row about one issue.

**Rule.** Whichever identity appears in the artifact stamp, the deploy log and
the served page must also be the Sentry release, and it must **win** over any
generic override. Report a disagreement at build time rather than resolving it
silently: a release that names no shipped build is worse than no release at all,
because it looks trustworthy.

---

### 9.6 Never hardcode a product URL as a fallback

**Case.** `config/wagmi.ts` had
`process.env.NEXT_PUBLIC_APP_URL ?? "<hardcoded url>"`, and the hardcoded value
was on `polkadex.trade` - **a domain the company no longer owns**. Because
`NEXT_PUBLIC_` variables are inlined at build time, a build that did not receive
the variable shipped a bundle declaring itself to be a domain controlled by
whoever registers it next.

**Rule.** A hardcoded product URL in a fallback is a liability with a shelf life.
Domains lapse, brands change, and the fallback is by definition the path nobody
tests. In the browser, ask the browser: `window.location.origin` is the value
that cannot disagree with reality. Where a build-time value is genuinely needed,
resolve to empty and report the gap rather than inventing a plausible answer.

Directly relevant to Mitra: a rebrand is exactly the event that turns yesterday's
harmless constant into a domain someone else owns. Search for hardcoded hostnames
before the rename, not after.

**Reference.** `apps/hestia/src/config/appOrigin.ts`

---

## 10. Process lessons

### 10.1 Extract logic into import-free modules so it can be tested

Nearly every fix here became a small module with no framework imports plus a test
file. That is what made root causes provable rather than plausible, and it is why
these files are portable to Mitra at all.

Where no test runner exists, a plain node script that reads the shipping source,
strips the type annotations and executes it works well - and fails loudly if
extraction breaks, so it cannot silently test nothing.

### 10.2 Test the invariant, not the instance

The breakpoint bug is the clearest example. Asserting `desktopView === true` at
1280 passes. Asserting "exactly one mode is active at every width" fails. When a
bug comes from a relationship between values, test the relationship.

### 10.3 A workaround that works is diagnostic evidence

The 90% zoom told us the trigger was width-dependent and pointed straight at the
breakpoint. Ask reporters what made it better, not only what was broken.

### 10.4 Ask for the environment, in the units that matter

The order history report sat unresolved because "1920x1200" seemed to rule out a
small-viewport cause. The OS scale factor was the missing number. Ask for scale
setting and browser zoom, not just resolution.

### 10.5 Do not trust a fix you have not seen fail first

Several of these were verified by reproducing the exact reported input - Suresh's
`.12` against the real bridge schema with his real balance, not against the
predicate in isolation. A validator being right proves nothing if the form does
not use it.

### 10.6 A guard that selects files by path allowlist goes stale silently

`check-dashes.sh` picked its inputs with the globs
`src/* docs/* scripts/* *.md *.html`. It reported OK for weeks while
`vite.config.ts` carried four em dashes and `.npmrc` carried a fifth, because no
root-level file in any other extension was ever in scope. The guard was not
wrong about the files it read. It was wrong about which files existed.

This is the second hole of this shape in the same script. The first was
tracked-only selection, blind to a brand-new file, and was fixed by adding
`git ls-files --others`. That fix made the guard honest about *which files git
knows*; it left it dishonest about *which paths we thought to name*. The second
is worse, because a path allowlist decays on its own: every new top-level file
or directory is silently out of scope from the moment it is created, and nothing
in the output distinguishes "scanned and clean" from "never looked".

**The rule: a guard enumerates what it SKIPS, never what it covers.** Selection
is every file git knows about, minus a list of stated exemptions, each with the
reason written next to it. Binary files are dropped with `grep -I` rather than
an extension allowlist, or the allowlist walks straight back in through the
side door.

**And the corollary that actually catches it: a guard you have not watched fail
is not a guard, it is a message that says OK.** Both holes here were found the
same way, by planting the thing it hunts in a file it was not looking at. That
probe belongs in the same session as any change to a guard's file selection -
extending the globs and re-running to a green OK would have proved nothing at
all, since green was the bug. Same rule as 10.5, applied to the tooling instead
of the code.

### 10.7 A rename sweep does not know a filename from a brand name

Renaming the product to Mitrio rewrote `design/Mitra Markets Brand Guide.dc.html`
to the new name inside two architecture documents. The export on disk never
moved, so both documents pointed at a file that did not exist, and nothing
noticed: markdown does not resolve paths, so a dead link in prose costs nothing
until the one person who needs that artefact goes to open it - which is exactly
the moment they are least able to guess what it used to be called.

The sweep had already been taught to protect three categories that look like
brand names and are not: the prototype proper nouns, the `~/Projects/...`
directories, and the wire values (`*.polkadex.ee`, `POLKADEX_*`, the `PDEX`
asset id). It missed the fourth, which is the same shape as the second: **a
filename is a path even when it reads like prose, and one written with spaces
inside a sentence does not look like a path at all.**

**The rule: before renaming any proper noun in a document, ask whether it is
also a path, and if it is, confirm the thing on disk moved too.** Artefacts
under `design/` keep the name they were handed over under, for the same reason
the dash guard skips that directory - they are a record of what was delivered,
not prose we author.

The durable half of the fix is `scripts/check-doc-paths.sh`, which asserts every
`design/` and `deploy/` path mentioned in the docs resolves. It is deliberately
not extended to `src/`: the architecture documents describe modules that are
planned and not yet built, and a guard that fails on an honest plan is a guard
people learn to skip.

### 10.8 A guard that only checks for the CURRENT name never notices the old one

`check-brand-assets.sh` existed precisely because artwork rots: the favicon had
survived two rebrands carrying a wordmark and palette from a dead brand. It
asserted the images contain the current name and the current accent. Both
assertions passed the entire time `brand/og.svg` read "Settles on Polkadex",
months after the chain was renamed, because the card also says "Mitrio" and uses
the right accent. Every positive check was satisfied. Nothing asked the negative
question. The share card is the most public artefact in the repo and the last
thing anyone thinks to open.

**The rule: presence checks and absence checks catch different bugs, and a
rename needs both.** "Contains the new name" catches a file nobody updated.
"Contains no retired name" catches a file someone updated PARTLY, which is the
more common and much quieter failure. Retired names have to be listed by hand,
because by definition nothing in the codebase declares them any more; that is one
line per rename and it is the cheapest guard there is.

The same blind spot had a second, larger instance found in the same pass. The
marketing site and the trading app were shipping **different logos** - the app's
Depth M against a ring-and-ladder mark - in three files, for weeks. Right accent,
right wordmark, wrong mark, every guard green, because no check compared the
geometry to anything. Both repos carried a comment saying the mark files had to
agree and admitting nothing verified it. A comment is not a guard. The fix reads
the active mark's rects out of the single source and requires every derived asset
in both repos to contain all of them.

**A corollary about colour.** The site's ladder drew its bids in the functional
"up" green, so green meant "brand" in the header and "price rose" in the widget
below it. The rule that functional trading colours are never brand-recoloured was
already written down; the inverse - brand never borrows the functional colours -
was not, and is just as load-bearing.

**And one about rasterising**, learned re-exporting the PNGs: the documented
command used another tool's flag form, so it printed usage, rendered nothing, and
left the stale PNG on disk with its old timestamp. Exit status and file existence
both looked fine. Verify a generated asset by mtime and dimensions, and by
looking at it.

### 10.9 A guard that fails on a clean tree is worse than one that passes on a dirty one

`preflight` reported three guards as FAILING on a healthy repo. Each passed when
run on its own. The cause was `mapfile`, a bash 4.0 builtin, in a repo whose
guards run on macOS - which ships bash 3.2.57 and always will, because bash 4 is
GPLv3. `mapfile` was not a command, so the array was never assigned;
`${#arr[@]}` under `set -u` then died with "unbound variable" and the guard
exited non-zero. Nothing in the output said "command not found".

Two things made it survivable for weeks. Every environment that ran the guards
successfully was bash 5 - the Linux sandbox they were authored in, and CI - and
the one machine that mattered, the developer's Mac, was the only one on 3.2. And
the failure pointed the wrong way: a guard crying wolf on a clean tree teaches
people to skim past guard output, so the next REAL failure gets waved through
behind it. That is the expensive part, not the crash.

**The rule: the environment a check is authored in is not the environment it
runs in, and for shell that difference has a specific name.** Write for the
oldest shell in the fleet, and make that mechanical rather than remembered:
`check-bash32.sh` now fails the build on `mapfile`, `readarray`, `declare -A`,
`${var^^}`/`${var,,}` and `&>>`, and runs FIRST, because if the guards cannot
execute then nothing they report afterwards means anything.

The aggravating detail: `preflight.sh` already carried a comment reading "macOS
still ships 3.2", written while fixing a different bash 3.2 bug in the same
file. Knowing the constraint and still violating it a few lines away is the
normal case, not an unusual lapse - which is the argument for the guard over
the comment.

### 10.10 An external artifact's name is not yours to rename

The chain rename rewrote a MetaMask connect error to "Needs the Aksum Network
snap installed in MetaMask." No such snap exists. The artifact is ChainSafe's
"MetaMask Polkadot Snap", listed at
`snaps.metamask.io/snap/npm/chainsafe/polkadot-snap`, and the wire id the code
already switches on - `metamask-polkadot-snap` - says so plainly.

The previous copy said "Polkadex snap", which was also inaccurate but harmless:
close enough to find. The renamed version sends someone to search a directory
for a product that does not exist under any name, and the failure is invisible
to us because it happens in MetaMask's UI, not ours.

**The rule: before renaming a proper noun in user-facing copy, ask whether a
user has to TYPE it or FIND it somewhere you do not control.** Wire values,
env keys, Sentry project ids and filenames were already on the do-not-rename
list; third-party product names belong there too, and they are harder to spot
because they read like prose rather than like identifiers.

Four other tests broke in the same run, all of them pinned to the old wordmark
while the copy was correct. Those are the cheap kind: they fail loudly and the
fix is to assert the structure and read the noun from the single source. The
snap was the expensive kind, because every test agreed with the bug.

### 10.11 A guard's failure message is the least-tested line in the script

The vaul patch guard in OFE's `build-release.sh` was proved both ways before it
shipped: exit 0 against patched `node_modules`, exit 1 against pristine. The
verdict was correct. Nobody ever looked at what it PRINTS when it fails, and the
message contained this:

```
  Run \\`yarn install\\` (which runs patch-package) and re-run this script.
```

Inside a double-quoted shell string `\\` collapses to one literal backslash and
leaves the backtick **live**, so the backtick opened command substitution. The
first time a developer hit this guard, the script did not describe the problem -
it EXECUTED `yarn install\`, yarn answered `Command "install\" not found`, and
yarn's banner was spliced into the middle of the sentence. The advice the
developer needed arrived as fragments wrapped around the output of a command
they never asked to run.

**The rule: a failure message only ever runs in the failure path, which is the
path nobody exercises. Render it, do not just trigger it.** Asserting an exit
code proves the guard can tell right from wrong. It proves nothing about the
sentence, and the sentence is the entire product - a guard that stops the build
without saying why has converted a silent bug into a mystery.

Two corollaries, both of which bit on the same fix:

- **Any message quoting a shell command is code.** Backticks and `$(...)` inside
  double quotes execute. Escape every one, or use single quotes for the literal
  and concatenate.
- **Under `set -euo pipefail`, a bare failing command never reaches the line
  that reads `$?`.** The rewrite that separated the two failure causes began
  `node -e "..."` on its own line followed by `check=$?`, which under `-e` aborts
  at the node call and prints NOTHING - strictly worse than the garbled message
  it replaced. Keep the call on the left of `||` (`check=0; node -e "..." ||
  check=$?`) so `-e` exempts it, and initialise the variable so `-u` is happy on
  the success path. Caught only by running it.

While it was open, a third defect was visible: exit 1 (patch missing) and exit 2
(could not locate the handler at all) collapsed into one message telling you to
run `yarn install`. For exit 2 that advice is wrong - the library changed shape,
usually an upgrade, and re-installing cannot fix it. **Distinct causes need
distinct messages even when they share an exit status**, or the guard sends you
to do the wrong thing with confidence.

### 10.12 A pre-flight on the build host is checking the wrong machine

The same guard, one day later, blocked a deploy. It was correct about what it
saw and wrong about whether it mattered.

`scripts/deploy.sh` runs on the deploy host: `git pull`, build the image, pack a
tarball, install. Step 1 pulled the fixed script onto that host, step 2 ran it,
and the guard reported the vaul patch missing from `node_modules`. It was. That
host had never run an install carrying `patch-package`. **But the image is not
built from that directory** - the Dockerfile does its own
`yarn install --frozen-lockfile` with `COPY patches ./patches` ahead of it, and
asserts the patch afterwards. The host's `node_modules` was never going to reach
the artifact.

So a fatal check fired over a property of a directory that does not ship, and
the advice it printed was "run `yarn install`" - which on a deploy checkout is
exactly what must not be done, because that tree is read-only by standing rule.
The guard told someone to break a rule to fix a problem that did not exist.

**The rule: a check must state which machine's state it is asserting, and be
fatal only where that state reaches the artifact.** Two separate questions, kept
separate in the code:

```
WHAT is wrong    ->  exit 1 unpatched, exit 2 cannot even look
DOES IT MATTER   ->  does THIS host's node_modules ship?
```

Fatal is the conjunction. Here the host's modules ship only for a local tarball
build, so docker mode and `--tarball --from-image` warn and continue, and the
warning says plainly not to "fix" it locally.

**The general shape, worth carrying into any containerised build:** a host
pre-flight is an OPTIMISATION - it fails in seconds instead of minutes. The
check inside the container is the GATE. When the two run the same assertion it
is tempting to treat them as interchangeable, and they are not: they describe
different filesystems, and only one of them becomes the release. Keep both, make
only the gate fatal, and never let the optimisation give instructions that are
wrong for the machine it is running on.

The costs are asymmetric, which settles where the strictness belongs: a host
check that is too strict blocks a deploy loudly and wastes an hour. A container
check that is missing ships a silent bug.

### 10.13 A status that fires on every healthy run is not a status

A hardening pass was given a ledger so a partial run could not read as a
complete one. Each step recorded `applied`, `skipped` or `failed`, and anything
not `applied` marked the run INCOMPLETE.

Then an optional step was added to it. `--harden-ssh` is off by default, so
every ordinary deploy recorded `ssh skipped`, which meant every ordinary deploy
ended with a red INCOMPLETE warning, advice to re-run, and a marker saying
`complete=no` that made the next deploy nag as well. The ledger existed to make
a real partial run stand out, and within one change it had made every run look
partial.

The missing distinction is between **could not** and **chose not**. A fourth
status, `not-requested`, renders in the ledger for honesty but does not count
against completeness:

```
[ok]      firewall
[SKIPPED] fail2ban   the package manager stayed locked for 180s
[off]     ssh        pass --harden-ssh to enforce key-only SSH
```

**The rule: before adding a case to a warning, ask what fraction of healthy
runs will now emit it. If the answer is "all of them", the warning is now
decoration and it has taken the real ones down with it.** This is the same
economics as the six `SecretsUsedInArgOrEnv` warnings on every build of the
orderbook image: each one individually defensible, collectively a wall that
guarantees the seventh goes unread.

Caught by rendering the ledger for the ordinary case, not the failing one. The
failing case had already been tested and looked perfect. Test your guard
against SUCCESS too, because that is the path that runs a hundred times more
often and the one where noise actually costs you something.

### 9.9 A single-page app has nowhere to keep a secret, so the CLIENT must not assume it has one

**Case.** Porting the faucet. OFE reads
`process.env.NEXT_PUBLIC_FAUCET_API_KEY` and puts it in an `X-API-Key` header
on every request. `NEXT_PUBLIC_` is inlined at build time, so that key ships in
the bundle and anyone who opens devtools has it. It is a testnet rate-limit
token, so publishing it may well be fine - but nothing in the code says that was
a decision rather than the only shape anyone tried.

Copying it into a static SPA makes it worse in one specific way: OFE at least
HAS a server, so moving the call behind a route was always available. A Vite
build served by nginx has no such option in the app at all, and a key written
into `.env` looks exactly as private as one that is not published.

**Rule.** Where a browser must authenticate to a third party and the product has
no backend of its own, the choice is between a proxy and a public credential.
Write the client so it does not make that choice: send the credential header
**only when a credential is configured**, so the same build works both ways.

```
FAUCET_URL=/faucet-api      and nginx adds X-API-Key   -> key never shipped
FAUCET_URL=https://...      and FAUCET_API_KEY=...     -> key is public, knowingly
```

Two details that made this cheap. An EMPTY credential must not be sent as an
empty header: some gateways reject an empty value differently from a missing
one, and the resulting error names authentication rather than configuration.
And the env allowlist entry is where the warning belongs - it is the file
someone edits when they set the value, which is the one moment they are in a
position to think about it.

**A second, unrelated trap from the same port.** With the base URL empty, a
relative `fetch("/api/drip")` hits the SPA's own origin and gets `index.html`
back with a **200**, so the failure surfaces as malformed JSON and reads as a
broken faucet rather than a broken build. Any client for an external service
should refuse to run with an unset base URL, and say which setting is missing.

**Addendum, 2026-09-29: "let the deployment decide" did not survive contact.**
The optional-header design left inlining the key one env edit away, and a local
demo needed the key anyway. So the app now always proxies: the browser only
ever calls `/faucet-api` and `/datafeed` on its own origin, the dev server adds
the credential from the untracked `.env`, nginx adds it in production, and the
key names are absent from the env allowlist with a test that fails if either is
added. When one of the two options is a leak, supporting both is not neutral -
it is a standing invitation. Pick the safe one and make the other hard.

---

### 4.6 A history that trims the wrong end looks full the entire time

**Case.** The notification store keeps sixteen entries, newest first, and trims
with `if (prev.length >= 16) prev.shift()`. On a newest-first array that removes
the most recent of the old ones; it wants `pop()`. Twenty pushes leave:

```
n20, n15, n14, n13, n12, n11, n10, n9, n8, n7, n6, n5, n4, n3, n2, n1
```

The newest, plus the fifteen OLDEST ever received. Everything in between is
destroyed one entry at a time, and the list is sixteen items long and
chronologically ordered throughout - so there is no visible symptom. The only
way to notice is to go looking for something you know happened an hour ago,
which nobody does until they need it.

**Rule.** For any bounded history, write down which end is dropped and test it
by filling the buffer past its limit and naming what survived. A cap is one line
and both directions compile; "it keeps the last N" is an assumption, not a
reading of the code. And prefer the operation whose name states the end
(`pop`/`shift` on a list whose order you have just written down in a comment).

**The companion defect in the same reducer, because they compound.** The entry
id was `getTime().toString(36) + getUTCMilliseconds() * floor(random() * 100)`.
That second term is 0 whenever `random() < 0.01` **and** whenever the
millisecond field happens to be 0, so two entries created in the same
millisecond can be identical: 200,000 calls produced 5,863 distinct ids. The id
was also the delete key, so a collision meant dismissing one entry dismissed
two.

Same-millisecond writes were not a corner case, they were the design: per 7.2d
the engine publishes each order event to two channels and the frontend
subscribes to both, so every fill is pushed twice, milliseconds apart. **A
uniqueness scheme that relies on a random factor being non-zero is not one**,
and when the id doubles as an identity the failure is silent data loss rather
than a duplicate row.

**And the reason both survived so long.** Nothing rendered the store. The
producers, the persistence and the reducer had all been shipping for months with
no consumer, so neither bug had a surface on which to show itself. That is the
third time in this app: the favourite-market star wrote to a store nothing read,
and withdrawn funds were claimable through a provider that was never mounted.
**Code with no caller is not "already done", it is untested** - and when
something finally renders it, its bugs arrive all at once and look like the new
feature's fault.

---

### 10.14 A check suite that never runs the production pipeline certifies a tree that cannot deploy

**Case.** Every `vite build` failed for fifteen days with
`[vite:build-html] URI malformed`. Typecheck, 806 tests, nine guards and the dev
server were green the whole time, and preflight printed "all checks passed" on
a tree that could not be deployed.

The cause was one word. A plugin that replaces `%BRAND_URL%` placeholders in
`index.html` declared `enforce: "pre"`, with a comment saying that ran it
"before any other HTML plugin sees them". In Vite 5 `enforce` orders a plugin's
other hooks; `transformIndexHtml` runs early only when the HOOK itself carries
`order: "pre"`. So Vite's own HTML pass met `href="%BRAND_URL%"` first and tried
to decode `%BR` as a URL escape. The dev server applies the same hooks in a
different order, which is why nothing else noticed.

**Rule.** If the suite does not run the command that produces the artifact, it
is certifying something other than what ships. Build in preflight, last because
it is slowest, into a temp directory. And once there is an artifact, check it:
it is the only place a leak can be seen for certain. Ours now asserts no
placeholder survived, and no `.env` value whose key the allowlist does not
declare appears in any shipped file - reading the allowlist from the real
module, naming keys and never printing values.

**Plant realistically.** The first leak planted to prove that check was an
unused export, and it passed: the bundler tree-shook it out, so nothing reached
the artifact. A plant has to be code the app actually executes, or it proves
only that dead code does not ship.

### 9.10 A key read under a name the build never injects fails silently, forever

**Case.** The bridge read `VITE_WALLETCONNECT_PROJECT_ID`. The env allowlist
declares `PROJECT_ID` and injects `VITE_PROJECT_ID`. The built bundle said
`projectId=""`, and "empty disables bridge execution" is documented behaviour,
so the bridge ran in preview mode on every deploy while `.env` held a valid id.
No error, no warning, a feature that looked deliberately switched off. A week
earlier the maintenance switch had the mirror image: declared, injected, and
read by nothing.

The same file declared the app's URL to wallets from `APP_URL`, which OFE's env
file sets to OFE's own host. Copying an env file between two products copies
one product's identity into the other.

**Rule.** Declaring a key and reading a key are two lists, and they drift
apart in both directions. Assert the relationship in a source-level test: every
env read names a declared key. Match the shapes code actually uses - the first
version of ours matched only `import.meta.env.VITE_X`, and the bug read the key
through a cast, `(import.meta as unknown as {...}).env.VITE_X`, so the guard
passed on the exact file it was written for. And anything that identifies the
running site - an origin, a metadata URL - comes from the browser, never from
configuration.

---

### 10.15 A comment that forbids an edit outlives the decision that made it true

**Case.** MM forked its data layer from OFE on 2026-08-07, and `FORK.md` says so
in its first paragraph: `src/core` is MM's own code, edit it freely. Two code
comments written before the fork still said `src/core` was "a mechanical copy of
OFE and must not be hand-edited". On 2026-09-21 two real defects turned up in
the notification store under `src/core`. I believed the comments, built a
display-layer workaround, and filed the defects "for the next core sync" - a
sync that no longer existed. They stayed live for eleven days. The workaround
had passing tests the whole time, because it was tested, not the store.

**Rule.** A prohibition in a comment is a claim about a decision, and decisions
change. Before obeying "do not edit X", find the record that decided it - a
decisions log, a fork record, an ADR - and check its date against the comment's.
When reversing such a decision, grep for the old prohibition and change every
copy in the same commit; the comments are what the next reader will believe.

**And the cost shape.** A workaround around code you think you cannot touch
looks like diligence: it is careful, documented, and tested. It is still the
wrong fix, and its tests make it look finished.

---

## Priority order for Mitra Markets

If only some of this can be adopted before launch:

1. **Section 3.2, breakpoint exclusivity.** Cheapest fix, highest impact, hit the
   most common Windows laptop configuration, and invisible to anyone testing on a
   Mac.
2. **Section 4.1, notification layer that cannot throw.** Port `toastTitle.ts`
   directly. This one destroyed diagnostic information, so its cost compounds.
3. **Section 7.1, absent extension objects.** Crashes on an ordinary wallet setup.
4. **Section 2.1 and 2.2, one shared amount validator.** Port
   `amountFormat.ts`.
5. **Section 9, release integrity guards.** Cheap to add at the start, and they
   determine whether you can trust that anything else here actually shipped.
6. **Section 6, the two-account explanation.** Same architecture, so the same
   confusion is coming. Worth designing for rather than patching.
7. **Sections 1, 5 and 10.** Continuous discipline rather than discrete tasks.

## Open items in OFE, not yet done

Carried here so Mitra does not inherit them unknowingly.

- `amountValue()` exists and is tested but is not yet wired into the yup schemas,
  so unparseable input still reports a minimum-amount error rather than a format
  error.
- The fill chime fires inside a `setQueryData` updater, which should be pure. It
  sits beside an existing toast call with the same problem. Both belong outside.
- `LANDING_PAGE` is still `WETHUSDT` on testnet, so first-time visitors land on a
  pair that is probably not the intended default. Confirm the market exists on the
  deployment before changing it: a nonexistent pair would break the landing page
  for every new visitor. (Sentry culprits since suggest this is now `PDEXUSDT`;
  verify rather than assume.)

Added 2026-08-14:

- **Backup passphrase strength is only half fixed.** `backupPassphraseIssue()`
  exists and is tested, requiring 12+ characters and rejecting digits-only at any
  length. Nothing calls it yet: the backup flow still collects a 5-digit numeric
  passcode. Mitra should separate the two secrets from the start - a short unlock
  PIN is defensible for a key that never leaves the browser, but the passphrase
  encrypting a file placed in third-party cloud storage is attacked offline, in
  parallel, with no rate limit. Do not let one input serve both.
- **The market URL format is `PDEXUSDT`, concatenated.** It should be
  `PDEX-USDT`. With WETH, WBTC, WSTETH, PWETH and PDEX all listed, a concatenated
  pair is genuinely ambiguous to parse and only resolves today because the code
  matches against a known market list. Mitra should use a separator from day one;
  retrofitting needs a redirect because links get shared, the last-used market is
  persisted, and Sentry culprits key on the path.
- **The Reown modal shows email, Google and social logins** because those are
  driven by remote project config in `@web3modal/wagmi` v5, not by code. In
  `@reown/appkit` they are a code-level `features: { email: false, socials: [] }`.
  If Mitra starts on AppKit, set them deliberately rather than inheriting the
  default.
