# Polkadex Orderbook: UX

How the app looks, moves and talks. Read `PRODUCT.md` first: the principles
(P1 to P12) and the parity matrix are the measure for everything here.

This builds on the Mitrio UX v2 brief (`archive/mitrio/`), updated with the
venue team's answers of 27 October 2026: verifiers claim withdrawals for the
user, the treasury sponsors setup, fees can be paid in the deposited asset, and
the venue publishes exit proofs. Those are product targets, not a claim that
each deployed flow provides them. The current wallet-to-trading transfer still
uses a native-token chain fee and a wallet confirmation. Each implementation
note records what was checked against the backend.

Implementation status: [UX-IMPLEMENTATION-03.md](UX-IMPLEMENTATION-03.md) describes
the reviewed device setup and uncertain-trade handling now implemented locally.
Other flows below remain product requirements unless an implementation note
linked here or in `README.md` records them as implemented.
The follow-up [UX-IMPLEMENTATION-04.md](UX-IMPLEMENTATION-04.md) adds a saved
request and status panel that survive a reload on the same origin.

---

## 1. Navigation

One list of destinations drives both the desktop top bar and the mobile tab bar.

| Destination | What it is |
|---|---|
| **Home** | Prices, a "Buy" card, and, when connected, what you own and anything on its way |
| **Markets** | Every market, search, favourites, top gainers and losers |
| **Trade** | One market. Simple view by default, Advanced on a toggle |
| **Funds** | What you own, Add funds, Send to wallet, and History |

- **Desktop (1280 and up):** logo, the four destinations, then on the right one
  main button: **Connect wallet** when not connected, **Add funds** when
  connected, and the account menu.
- **Mobile (below 768):** the four destinations as a bottom tab bar with labels.
  On a market, a sticky **Buy** / **Sell** bar sits above the tabs.
- **Account menu:** Settings, This device, Help, Status, Legal, Disconnect.
- A status strip appears under the top bar only when something is not normal.

---

## 2. Two views of one market

**Simple** (default for a new visitor) and **Advanced** (one toggle, remembered
per browser origin). Same account, same balances, same History. Each view
retains its own draft while switching. Converting a Simple spending amount
into an Advanced coin quantity requires the explicit **Set my price** handoff
implemented in increment 24; see section 2.4.
Increment 25 also places the chosen-price trade directly within Simple after
a separate review, using the same decentralized signing and recovery path.

The current route is `/trading/:id`, using hash routing in IPFS builds.
A `?view=advanced` override remains planned.

### 2.1 Simple: the screen

From top to bottom. A single screen without scrolling at 390x844 remains the
layout target; the recent-price addition still needs real-browser qualification.

1. Coin name and price, followed by a small recent-price trace. Increment 27
   reads up to 500 public trades from the configured node. Steps represent trade
   order, not time gaps. Show approximate sample highs/lows and the reported UTC
   date range, with an always-visible warning that older trades may be missing.
   **About these prices** gives source limits, check time and a text table.
2. **Buy** and **Sell** tabs. Buy is selected by default.
3. The amount card:
   - Buy: "You pay" with the quote coin (USDT), a big number field.
     Sell: "You sell" with the coin (PDEX).
   - Under it: "You have 120 USDT" and chips **25%**, **50%**, **75%**, **Max**.
   - Then: "You get about **12.3 PDEX**", updating as you type. This is after
     the fee, because the venue takes each side's fee from what that side
     receives: a buyer pays the fee in PDEX, a seller in USDT.
4. One line: "Fee about 0.03 PDEX, taken from what you get". One line: "Price
   guard: we stop if the price moves more than 1%." (tap for one sentence more).
5. Loading, failed and empty reads have separate states. **Check prices** retries
   a read. Keep a prior nonempty sample with an old-data notice after failure or
   expiry; a stale empty response becomes a read failure. A chart error leaves
   trading controls usable. Add 1D / 1W / 1M / 1Y only when complete coverage
   for each offered interval is established. "Today" changes need complete
   24-hour data. See [UX-IMPLEMENTATION-27.md](UX-IMPLEMENTATION-27.md).
6. The main button, full width, saying the action and the coin:
   **Buy PDEX** (green) or **Sell PDEX** (red).
7. A small link: **Set my price** opens a draft review at a price you choose.
   Buy at that price or less; sell at that price or more. When placed, it may
   trade at once and any rest can wait for a match. This is not a stop trigger.
   **Review trade**, then **Place trade**, places it within Simple. Check funds
   and readiness before signing; distinguish coins traded from coins waiting.
   **Use draft in Advanced** explicitly carries the reviewed limit draft into
   Advanced, where a separate action places it. Keep **Advanced view** as the
   ordinary switch that restores that view's independent draft.

Not connected: the button says **Connect wallet** and the amount you typed is
kept. No funds, or not enough for the typed amount: the button says **Add funds**.
Carry the spending coin and exact shortfall into **In this wallet**, with that
amount already entered for wallet-to-trading. For example, a `30 USDT` buy with
`12.3 USDT` ready carries `17.7 USDT`. An unread balance is not zero. The
suggestion is editable and tied to the same wallet and deployment; it never
sends funds or places a trade by itself. See `UX-IMPLEMENTATION-15.md`.

### 2.2 Simple: buy or sell, step by step

| Step | Screen | What the user does | What the app does |
|---|---|---|---|
| 1 | Amount (2.1) | Types 100, or taps a chip | Walks the live book to find what 100 USDT buys, rounds down to the market's smallest amount, sets the guard price |
| 2 | Review sheet slides up | Reads three lines, taps **Buy PDEX** | Nothing yet |
| 3 | Same sheet, button turns into a spinner with "Buying..." | Waits, usually under a second | Sends a limit order at the guard price that fills now or cancels the rest (IOC), signed by this device |
| 4 | Result screen replaces the sheet | Reads "You bought 12.3 PDEX for 99.80 USDT", taps **Done** | Reads the result from the venue's reply |

The review sheet says exactly three things, then the button:

```
You pay        100 USDT
You get        about 12.3 PDEX
Fee            about 0.03 PDEX (already taken off)
[ Buy PDEX ]
Price guard: we stop if the price moves more than 1%.
```

Results, one sentence each:

| Outcome | Result screen |
|---|---|
| All filled | "You bought 12.3 PDEX for 99.80 USDT." New balance under it. |
| Part filled | "You bought 9.1 PDEX for 74.10 USDT. The price moved, so we stopped. The rest of your USDT is still yours." |
| Nothing filled | "Nothing was bought. The price moved more than 1%. Your USDT is still yours." Button: **Try again**. |
| Refused before sending | Shown at the amount field, never as a result: "You can spend up to 120 USDT." |
| Definite refusal | "That did not work. Nothing was bought." plus the named reason in plain language. |
| Lost reply or unknown outcome | "We could not see what happened. Check your history before you try again." **View history** opens order history. Do not show **Try again** as the next action. A missing history row is not proof of failure. |

Save the exact signed request before sending. Use a random 16-byte `client_id`
for correlation, never as an idempotency guarantee. Keep one unresolved request
per main wallet, chain and venue. Pause new Simple and Advanced submissions for
that wallet until a conclusive reply or matching node history resolves it.
Keep cancel and withdrawal paths independent of this local pause.

After a known all, partial or zero-fill result, show **Your trading funds** for
both coins: **Ready to trade** and **In waiting trades**. Label the snapshot
**At the last check. This does not include coins in your wallet.** Require the
submitting wallet and a backend balance sequence at least as new as the order.
Do not calculate these funds from the trade or put them into the live cache.
Keep Done usable during the five-second bounded read. Failed, behind or locked
reads offer a balance-only check; they never change the trade outcome or
resubmit it. Unknown outcomes continue to history instead. See
`UX-IMPLEMENTATION-14.md` for the full rules and remaining qualification.

On Trade and History, show **Check your last trade** after an uncertain result,
including after reload. **Check trade status** reads private order history;
it may need the trading key unlocked for a read session, and never places an
order. Compare the reference and all request terms. Missing or duplicate
references, changed terms, failed reads and higher nonces remain unresolved.
Label a match as the node's report, with a link to history, not as a verified
receipt. The baseline API cannot resolve every lost result from bounded history.

Coordinate tabs with an exclusive, non-queued Web Lock. If storage or tab
coordination is unavailable, do not silently send without protection. Keep
recovery state local; keys and signed requests must never go to analytics or
support uploads. State and locks are origin-scoped, so tell users to stay on
the same site for the check. This does not coordinate different devices or
different IPFS gateway origins.

If the book cannot fill the whole amount inside the guard, the review says so
before the button: "Right now you can buy about 62 USDT worth at a fair price."
with the button **Buy 62 USDT worth**.

Every other state, at the amount field or on the button, never as a surprise
after pressing:

| State | What the user sees |
|---|---|
| Below the smallest order | "The smallest buy is 5 USDT." |
| Nobody selling (empty book side) | "Nobody is selling PDEX right now. Try again soon, or set your price." Button disabled with that reason. |
| Sell leaves a crumb below the smallest amount | "0.0004 PDEX is too small to sell. It stays in your funds." |
| New orders paused | "New trades are paused for now. You can still stop trades that wait." beside a disabled trade button and **Check again**; keep the draft |
| More than you have | "You can spend up to 120 USDT." |
| No trading key chosen | Choose a key or review setup through **Check this device** |
| This browser has no private key for the selected trading key | Choose a key stored here or restore a backup through **Check this device**; explain browser/site isolation |
| Device access ended, pair not allowed, per-trade cap or rolling cap exceeded | Name the specific known restriction; use device management, another pair or an edited amount as appropriate |
| Funds read blocked by a locked key | Explicit **Check funds** unlocks for that read only |
| Session ended | Renewed silently; only shown if renewal fails |
| Venue refused (reply `rejected`) | The reason in plain words, for example "Your funds are still updating. Try again in a moment." |
| Two tabs at once (nonce clash) | Retried once silently; if it fails, "Something else used your account at the same time. Try again." |
| Too many waiting orders (500) | "You have 500 waiting orders. Cancel some to place more." |

Increment 26 implements specific device guidance in both Simple trade flows,
including errors from the trading-balance read. Local key availability and a
trading node's refusal are distinct evidence. Show an actionable explanation
inside an open review, not behind it. Do not guess remaining rolling allowance
or a reset time, create a new key, or expand permissions automatically.

**Check this device** opens the existing Wallet > Trading accounts page;
**Choose another pair** opens Markets. Explain that leaving the trade page
clears its in-memory drafts. A funds check reads only; placing a trade still
requires a separate review. Unknown trade outcomes keep their history/recovery
route without an immediate retry or advice based on an unverified device cause.

Bind each held unlock action to its wallet, keypair and prompt. Discard it on
context changes, dismissal or unmount. An old callback cannot approve a newer
action. Keep the review intact until its unlock is dismissed, then allow Back.
See `UX-IMPLEMENTATION-26.md` for backend mappings, tests and remaining checks.

### 2.3 Advanced: the terminal

Wide screens (1280 and up), from left to right: market list (collapsible),
chart, order book with recent trades, order form. Under the chart: Open orders,
Order history, Trade history, Funds.

- **Order book:** depth bars, spread in the middle, grouping by the market's
  tick (x1, x10, x100), click a row to fill the price. The live stream carries 20
  levels a side, so grouping reads a deeper book (`GET /book?depth=200`) and
  refreshes it.
- **Order form:** Buy and Sell side by side (tabs below 1280). Limit and Market
  tabs. "Available" on each side, price, amount, total (switchable to enter the
  total in the quote coin), a 0 to 100% slider with 25 / 50 / 75 / 100 chips.
  The market's maker and taker fee rates under the form. Under "More": time in
  force (**Good until cancelled**, **Trade now, cancel the rest**, **Trade all
  now or cancel**), **Post only**, and an expiry time. The names say "trade",
  not "fill", since the copy checks keep "fill" out of every deck. Post only
  is an Advanced term (`ADVANCED_TERMS.postOnly`): the Advanced decks may use
  the Advanced word list (6.1), and no other deck may.
- **Keyboard:** B and S switch side, Enter places, Esc clears, arrow keys move
  through the book. Shortcuts do nothing while a text field has focus.
- **Exports:** Trade history and Order history download as CSV.
- **Confirmations:** a review sheet by default; "Place orders without review"
  in Settings turns it off for Advanced only.
- **Cancel:** one tap on a row, no confirmation. "Cancel all" asks once, for this
  market by default.

Narrow screens: book and form on one screen, chart and orders on tabs.

### 2.4 Switching views without losing work

Implemented in [increment 13](UX-IMPLEMENTATION-13.md):

1. Start in Simple for a new visitor. Remember a deliberate Simple/Pro choice
   on this browser origin. A saved Pro choice still passes the market-loading
   gate before the terminal renders. An invalid preference starts in Simple.
2. Keep separate drafts in page memory. Simple keeps its typed amount and
   Buy/Sell side. Advanced keeps amount, price, side and Limit/Market type.
   Both the header switch and **Advanced view** use the same preference.
3. Show: "Each view keeps its own draft. Drafts clear when you leave or change
   wallets or keys." Switching views restores their own inputs; it never
   starts a review, unlock or trade. Quotes and readiness are read again by
   the active form instead of restoring an old approval.
4. Keep input when connecting the first wallet or choosing its first key.
   Clear both drafts and transient reviews when replacing or clearing an
   existing wallet/key, changing markets, leaving Trade or reloading.
   A late result for an old wallet must not clear a new wallet's draft.
5. Hold the view while Simple's review, sending or result step is open, or
   while either form is unlocking/sending. Say: "Finish or close this trade
   step to switch views." Keep the applicable Back, Done, result-recovery or
   unlock-cancel action available. Disable Advanced input changes while its
   submission is pending. Cancellation and recovery remain separate controls.
6. Save only the view name. Drafts, amounts, wallets, private keys, signatures,
   pending actions and review decisions never enter this preference. The
   existing durable order-recovery journal remains separate.
7. If preference storage is blocked or full, keep switching usable and say:
   "Your view choice may reset when you return. You can still switch views
   here." Do not turn a preference error into an order or wallet error.

A Simple buy is a spending budget in the quote coin. Advanced's Amount is a
quantity in the base coin. Copying `30 USDT` into `30 PDEX` would change the
trade. Increment 24 adds a deliberate handoff through **Set my price**:

1. Start with Simple's side and amount. Let the user edit the amount and choose
   a price in a modal sheet. These edits do not change the Simple draft.
2. Size a buy at the entered price using exact market lots and quote units.
   Round quantity down. Show the spending cap, quantity before fees and unused
   amount. For a sell, round base quantity down and show value before fees.
3. Explain price direction, possible immediate trading, the waiting remainder
   and fees taken from received coins. This is a draft calculation at the
   chosen price, not a quote from the current book or a promise of execution.
4. Name invalid steps, insufficient size or missing terms before the action.
   A changed or unavailable market definition invalidates the current preview.
5. Warn before replacing an existing Advanced draft. Only **Use draft in
   Advanced** replaces it with the reviewed side, amount, price and Limit type.
   Back or Escape leaves both prior drafts intact; keep Back reachable if
   market details disappear. Focus Advanced Amount after acceptance.
6. Do not sign, unlock or send during the handoff. Preserve existing readiness,
   permission, recovery and submission checks on the later trade action.
   Advanced's current limit default is GTC, not Post only; a match may happen
   immediately. Later edits can change the reviewed spending cap.
7. Keep the handoff in page memory, within the existing wallet/key/market reset
   boundary. Hold the ordinary view switches while the sheet is open. Preserve
   exact amount strings through Advanced submission and display totals exactly.

See `UX-IMPLEMENTATION-24.md` for integer sizing, backend evidence and tests.

Increment 25 extends the same editor with direct Simple placement:

1. Offer Review trade only with a valid exact draft, known sufficient trading
   funds and current readiness. Offer Connect wallet or Check funds as needed.
   A failed trading refresh remains unknown even when the cache retains a value.
2. Freeze the reviewed amount, price and market rules. Explain immediate matching,
   held funds and fees from received coins. Require a separate Place trade action.
3. Recheck funds, rules, connection and readiness when unlock resumes. Discard
   stale approvals on the existing wallet/key/market boundary. Send a GTC limit
   order through the shared journal and signing path, with no automatic retry.
4. For resting replies, show actual traded amounts after fees and separate base
   coins left to buy or sell. Label the reply as the placement-time result. Use
   Check my trades for later changes and existing cancellation controls.
5. A known refusal permits editing and a new review. Uncertain replies require
   checking trades before trying again. Done clears the Simple amount. The
   independently retained Advanced draft is unchanged by direct placement.

See `UX-IMPLEMENTATION-25.md` for the state table, backend contract and validation.

Increment 28 adds **Show waiting trades** below the Simple form. This optional
panel reads the selected pair's remaining amounts and held funds from the
configured node, checking periodically while open and visible. It shows when
the list was read, distinguishes failed/expired/partial/empty states and pauses
for both instant-trade review and the chosen-price sheet. Unlock resumes a read
only. **Manage waiting trades** opens existing History cancellation controls,
with a warning that leaving clears drafts. A missing row never proves what
happened to the order. See [UX-IMPLEMENTATION-28.md](UX-IMPLEMENTATION-28.md).

Increment 31 adds **Stop trade** beside each current waiting row. A separate
review names the trade, remaining coins, price and held funds. **Stop the rest**
uses the device key after any required unlock. **Keep waiting** returns without
signing. The Simple draft stays in place; other trade controls wait until this
step finishes. Cancellation is available independently of new-order readiness.

Say the rest stopped only for an exact logged `Cancelled` reply for that order.
Name missing/refused requests separately and keep lost or mismatched replies
unknown. A stop can race a trade; coins already traded are not undone. Refresh
the list on return, reject older node sequences after confirmed cancellation,
and never infer success or a new balance from a disappearing row. This is a
node report, not a chain proof. See
[UX-IMPLEMENTATION-31.md](UX-IMPLEMENTATION-31.md) for evidence and limits.

Increment 32 saves single-stop requests before dispatch and retains exact
receipts across reloads. **Saved stop requests** stays visible when the waiting
panel is closed. Unknown requests block repeat stops for the same order;
**Check this trade** reads recent account history without resending. Say what
the node reports and when it was checked. A closed or missing row cannot prove
a cancellation. Known results can be closed explicitly. Unresolved records
remain, with clear browser/site limits and no automatic replay. Retained
receipts keep older waiting lists hidden after reopening. See
[UX-IMPLEMENTATION-32.md](UX-IMPLEMENTATION-32.md).

---

## 3. Other flows

### 3.1 First visit to first trade

Implemented in [increment 30](UX-IMPLEMENTATION-30.md): the old `/swap` link
opens **Buy coins**, a searchable list of actual buy/spend pairs. Choosing one
opens that exact market in Simple with a blank Buy form. The normal amount,
review and confirmation steps follow; selection sends nothing. The user's
saved Advanced preference stays intact. **Add funds** is a separate link,
including when coins must come from another network. No combined bridge/swap
or simulated success is offered. The table below remains the full target
journey; [FEATURE-COMPLETION.md](FEATURE-COMPLETION.md) tracks its gaps.

| Step | User sees | Behind the scenes |
|---|---|---|
| 1 | Home: prices and the Buy card. No wallet needed to look. | Gateway markets and ticker |
| 2 | Types an amount, taps **Buy PDEX**. A sheet: "Connect your wallet to buy." It lists only the wallets installed in this browser. None found: "You need a wallet app first." with two recommended wallets, a short how-to, and "I have one now". On a phone: WalletConnect, or the wallet app's own browser. | Wallet discovery |
| 3 | Picks the wallet and the account. | Reads the account on chain: not set up yet |
| 4 | "Add funds to start": amount filled in with what the buy needs. One quiet line, only when setup is sponsored: "First time only: we set up your account. You do not pay for this." **Confirm in wallet**. Below the minimum: show the required coin and exact wallet amount from the chain, with "Add from another network". | The pallet refuses a deposit from an account that is not registered, and registration holds a PDEX amount. So setup comes first, one of two ways (decision D8): **sponsored** (`registerWithSponsor`: the wallet signs a message, no fee; the venue registers the account and adds this device's key with its limits, which the user signs), then the deposit; or **paid by the user**: one confirmation of `batchAll([register, add device, deposit])` (on the Polkadex runtime), which needs some PDEX in the wallet. The sponsored gate (venue answer of 29 October) is a minimum balance in the wallet, set by governance (5 VQ or 10 native on the testnet), checked once; bridged funds stay in the wallet until the account is registered, so no deposit comes first. The sponsor endpoint has a per-IP limit and a daily cap; when they are reached, say "Free sign-up is paused for now. Try again later." and offer paid setup with a new review of its costs. Never switch to paid setup without explicit confirmation. |
| 5 | "Adding 100 USDT. About 20 seconds." | Waits for the chain, opens a session for this device |
| 6 | The buy continues by itself at step 2 of 2.2. | |

### 3.2 Add funds

Increment 15 implements the entry flow: **In this wallet**, **On another
network**, or **In another wallet**. A Simple trade's same-chain coin and
missing amount pass into the existing transfer form. Another network opens
the bridge's own coin/amount choices. First-use setup remains separate funding
work. Increment 22 adds a wallet-remainder preview. Increment 17 adds transfer progress;
increment 18 saves wallet-to-trading deposits for recovery on the same origin.

Increment 16 preserves exact wallet and trading balances for transfer limits.
**Max** keeps every remaining coin unit after the known native fee and wallet
reserve; increment 23 limits another coin by its chain minimum and freeze state.
Show the exact limit beside
the amount field. Quote the entered amount separately and say **Network fee:
about X PDEX. Your wallet pays this cost.** Use the configured native symbol.
While checking, pause the transfer button. After ten seconds without an answer,
show the failed check and **Check fee again**. Unknown fees are not zero: native
Max stays unavailable, while manual entry retains the wallet-cost explanation.
A withdrawal request has no deposit fee; its later chain claim is separate.
See `UX-IMPLEMENTATION-16.md` for assumptions and validation.

For a local coin, read its details and this wallet's asset account at one
finalized block. Keep its minimum in the wallet; the network fee is separate
and uses the native coin. Name asset-wide freezes, wallet locks and assets
being removed before asking for a wallet action. Pause Max and submission
while the limit is unknown, including a failed refresh with cached data.
Offer **Check coin limit again** after a failed read. A disconnected or
wrong-chain connection must recover before that check can run.
Recheck the limit before signing, even if a prior preview allowed the amount.
These sender limits do not guarantee acceptance by all settlement rules.
See `UX-IMPLEMENTATION-23.md` for the pinned runtime contract and tests.

Increment 22 shows **Left after this move** for a valid wallet-to-trading amount.
Subtract the entered amount and its own fee quote from their respective coins;
show one row for a native transfer and two for another coin. Keep the reserve
in the remainder. Use exact decimal arithmetic, show **Not known** for missing
figures, and distinguish failed wallet reads from trading-read failures. State
that the estimate starts from shown wallet balances, excludes locked native
funds and may change with the fee. Clear it on coin/wallet changes and hide it
during submission so a new balance cannot be debited twice in the projection.
See `UX-IMPLEMENTATION-22.md` for acceptance checks and backend review.

Increment 17 shows preparation, the wallet step and the network wait. A deposit
needs its exact finalized event before saying **The network confirmed this
transfer went through.** Then check the configured node's public ingress count.
Say **The exchange reports this transfer was added.** Keep the source
clear: **This is the exchange's report. Check your funds before trading.** Public
health cannot independently prove this wallet's trading balance. A failed
status read leaves network confirmation intact and offers **Check trading
update**, which repeats reads only.

A lost sent result remains unknown and offers no resend on that result screen.
See `UX-IMPLEMENTATION-17.md` for exact receipt checks, deadlines and the public
endpoint's trust limits.

Increment 18 saves a deposit's public reference before broadcasting it. A
browser lock prevents two tabs on the same origin from opening deposit wallets
at once. **Saved transfer to trading** restores the exact amount and reference
after reload and blocks another deposit until the result is resolved and
acknowledged. Failed storage reads/writes do not silently remove this guard.
The **Move trading funds to your wallet** link remains available.

Offer **Check this transfer**, then **Keep searching** if needed. Search
finalized history in saved batches, with **Stop search** and a bounded amount
of work per click. A missing match, pruned history or unchanged balance is not
proof of failure. Require the exact signed deposit call and its receipt.
Do not resend or ask for a new signature during a check.

Explain that these details live in this browser on this site. Other browsers
and IPFS origins do not share the record or lock; clearing site data can remove
it. Increment 19 adds explicit cross-origin request files. Increment 20 adds
explicit archive-node choice for deposit checks.
See `UX-IMPLEMENTATION-18.md` for the storage, history and trust boundaries.

For another browser or IPFS site, offer **Save transfer file** on both pending
and resolved saved transfers. Explain that the file includes public wallet,
coin and amount details, and no keys. A download request is not proof that the
file reached the user's device. Do not clear the local record on download.

On an empty wallet-to-trading form, offer **Take this transfer to a new site**.
Let users choose a saved file, review its wallet, reference and amount, then
press **Use this file**. Pause new deposits while reading/reviewing the file.
Allow closing the preview before import. Check wallet bytes, chain genesis,
venue ID and runtime pallet; reject files for another context, unknown fields,
oversized files and unsupported versions. Never overwrite an existing record.

Treat an imported file as an unresolved reference, with fresh search progress.
Label its coin name and shown amount as file contents even after finding a
receipt; these display fields are not authenticated chain metadata. Keep exact
asset ID and raw units under details. Offer **Check this transfer** as a separate
read-only action. Do not import old success claims, cursors, URLs, keys or signed
requests. No import, download or check may sign or resend a transaction.

See `UX-IMPLEMENTATION-19.md` for the portable format, acceptance checks and
remaining decentralized recovery work.

For an unresolved saved transfer, keep the usual check button and offer
**Check with another node** below it. Explain what a node does, that it may
retain older history, and that a matching network does not prove its answers.
Require an explicit secure `wss://` link and **Check with this node** click.
Typing, opening the section and reloading must not connect to a chosen node.

Keep the link in temporary form memory only. Show its hostname in the check
status; never echo paths or query strings in errors, journals or recovery
files. Use one separate read connection across the bounded search. Preserve
the usual Stop control and withdrawal link. Close the connection on all exit
paths, with a bounded cleanup wait and a visible error if closure is uncertain.
The selected node must not become the trading or signing connection.

Recheck genesis, finalized venue, canonical anchors/cursors and the exact
signed deposit and receipt. A mismatched, older, pruned or stalled node leaves
the transfer unresolved. Do not reset progress, infer failure or silently
switch providers. A later main-button check uses the configured node again.
See `UX-IMPLEMENTATION-20.md` for limits, backend evidence and acceptance steps.

In both deposit and device-removal node forms, explain that this app hides node
links in error reports while the chosen node still sees the connection. Link
the notice to the input for screen readers. Optional reporting must scrub
URL-bearing provider diagnostics as well as mask inputs; local browser logs
are a separate exposure. See `UX-IMPLEMENTATION-21.md` for reporting boundaries,
acceptance criteria and real-browser qualification.

Funds shows one exchange total per coin, with **Ready to trade** and **In waiting trades** underneath. **In your wallet** has a separate **Add** link for that coin. Coins with the same ticker show their IDs. A missing part leaves the exchange total unknown. A failed read with a saved figure says **Out of date**.

Target flow once the remaining work has landed: Funds > **Add funds**: pick
the coin (only coins you hold are shown first),
amount with **Max**, "Left in your wallet after: 20 USDT", **Confirm in wallet**,
tracker "Adding 100 USDT. About 20 seconds.", result "100 USDT added."

From another network: "Add from another network", pick the network and coin,
confirm in that network's wallet, tracker with time, credited on arrival (venue
answer A4).

### 3.3 Send to wallet

Implemented in increment 17: after the signed request is received, say **The
exchange received your request. This does not mean the coins have reached
your wallet.** (Sprint 2 replaced "trading node" with "the exchange": "node"
is on the never-say list.) Offer **View transfers** and explain collection when ready.
An uncertain response does not become a failure or a safe retry. The send form saves the public request in this browser on this site before sending.
After a reload it shows the amount, request number and last reply. Final payout
needs separate evidence.

Since PR #42 (November 2026) the screens say the network pays a ready send.
Venue ruling 74 has the verifiers pay a leaf on their own while a lane is open,
unsigned and with no fee, and the #39 harness saw it on the testnet: its
`80-withdraw` spec (run 8, 18 November) went from pending to collected in
about 85 seconds with nothing asked of the user. So the send form, the Send to
wallet page and the result after a send say **The network sends your coins to
your wallet. You do not need to do anything.** with **If they do not arrive,
collect them in History. That costs a network fee.** beside it. A ready
send in History says **On the way to your wallet. Nothing to do.**, and its
panel offers **Collect them yourself** as the fallback. A send that is not
ready yet, or is held by a dispute, keeps its own words (`COLLECT.wait`,
`COLLECT.held`): verifiers pay only while a lane is open, and a held send may
be revoked. No time is promised, since one run is not a measurement.

Before manual collection, History shows the total estimated fee for the sends
in that group. If the wallet needs more of the fee coin, it shows the exact
shortfall. The sender can check the fee again. Each wallet prompt covers one
send, and each remaining send gets a fresh fee check.

Target flow after payout tracking and operator behavior are qualified:
Funds > **Send to wallet**: coin, amount with **Max**, "Goes to: your wallet
'Alice' (5Grw...k3)", "Arrives in about 6 minutes", **Confirm in wallet** (a
message, no network fee). Tracker: "On its way. About 6 minutes." Result:
"50 USDT is in your wallet." The venue's verifiers pay it out automatically
(venue answer A1); nothing else for the user to do.

| Venue state | Main line | One tap more |
|---|---|---|
| Pending | On its way. About N minutes. | We send funds out in groups every few minutes. |
| Being claimed | Arriving now. | none |
| Waiting (large) | Large amount. Arriving in about N minutes. | Large amounts take a little longer. |
| Collection observed | A collection was seen. The wallet payment still needs a check. | An indexed record links to its finalized network event. The direct call in that event shows whether the coins went to the wallet or another exchange. A wrapped or unknown call keeps the destination unknown. |
| Delayed (someone asked the network to check) | Delayed. Someone asked the network to check this group. | Smaller amounts may still arrive. There is no set time. |
| Delayed (one of the checkers asked) | Delayed. The network is checking this group. | Nothing from this group can arrive until the check ends. There is no set time. |
| Not sent from this group | Not sent yet. The network stopped this group. | The network's voters must agree on a fix. We do not know when. We will show it here. |
| Collection window closed without a recorded payout | Time to collect has run out. | We do not know if the coins are back in your funds. |

In-flight items come from the gateway's withdrawals stream and the chain; the
indexer only records the moment a payout lands (`WithdrawalClaimed`), so History
shows sent items by the time they arrived.

### 3.4 New device

Connect the same wallet on a new browser, then review this device's limits
before confirming setup. Wallet > Trading accounts lists the wallet's linked
keys from finalized chain state, including keys absent from this browser.
The chain cannot tell us which physical device holds a private key. Say
**Key not found here**, and offer restoration from a backup; do not invent a
device name or claim a key exists in another browser.

### 3.5 Closed or paused

Implemented for new orders in [increment 12](UX-IMPLEMENTATION-12.md).
Both trading views and the Simple review show the configured gateway's public
health result. Check before review, after a delayed unlock and at the service
boundary before signing. A good health read does not establish permission for
this key, prove the engine has caught up, or guarantee an order will succeed.

| State | Strip | What still works |
|---|---|---|
| Checking | "Checking if new trades are open..." or "Checking again..." | Edit the draft; new-order buttons wait |
| Open | "New trades were open at the last check." | Explicit review or submit, subject to existing key and order checks |
| Paused | "New trades are paused for now. You can still stop trades that wait." | Check again, edit the draft; cancellation and recovery controls remain available |
| Stopped | "This exchange has stopped. New trades, stops and sends are closed. Check again later." | Check again, read status; no promise that cancellations or payouts will work |
| Halted | "This exchange has stopped. The network shows it too. You cannot trade now." with a link to **Take coins out directly** | Check again, open the exit page, which says when it opens |
| Failed read | "We could not check if new trades are open. Try the check again." | Check again, edit the draft; never show cached open status as current |
| Old check | "This check is old. Check again before you trade." | Check again, edit the draft |

Refresh public status every 10 seconds while active, on focus and reconnect; treat checks
15 seconds old, or dated in the future after a clock change, as unusable. Bound
each read to five seconds, including its body. Reopening trading never submits
the draft. A final preflight failure says the trade was not sent; a lost reply
after submission still uses the existing uncertain-order recovery flow.

Network votes and permanent on-chain closure need their own authoritative
state reads and future exit flows. Neither can be inferred from these public
health flags. Do not invent a reason, a repair deadline or a team intervention.

---

### 3.6 Device limits (decision D7)

Amended in sprint 4 (story A3): it said "one listed market", which left a
user set up on PDEX/USDT refused on BTC/USDT. D7 governs.

A first visit opens on **one review screen**. It proposes every market whose
quote coin is the quote coin of the market the user came from (the landing
market when they came from no market), with limits of 1,000 of that coin per
order and 5,000 over the runtime's `DailyWindow`. Display the actual quote
token, never assume USDT or dollar value. Access ends after 90 of those
runtime windows. Read the window from finalized metadata; show clock time only
as an estimate using the runtime's expected block time. The review says, in
plain words, which coin's markets (the ones listed at setup; markets added
later are not part of it), both limits, how long it lasts, that it can
never send coins out, and who pays (sponsored when configured and the wallet
qualifies, else the wallet with its fee and held funds shown). One button,
**Confirm in wallet**; a **Change limits** link opens the limits form. No
wallet request happens until the user confirms a review. Trades can lose money.

The market list is never empty: an empty `ProxyScope.markets` means every
market with no quote restriction, so it is refused in code and in tests. When
the markets are not loaded or the coin is not known, the review says so and
has no confirm button; nothing is guessed. The longest list one scope may carry
is unconfirmed by the venue (Q7); the app caps it at 32 markets and refuses a
longer list rather than cutting it.

The "trading account" step is gone from a first visit. The key chooser stays
only when a key here can trade, a key was set up in another browser, or the
wallet's key list could not be read. The done screen never shows the recovery
phrase; it offers **Save a backup file** (the encrypted export) and says that
clearing this browser's data means setting up again, while the funds stay the
wallet's.

The following raise-limit and renewal screens remain planned. A room-left
value needs authoritative per-key usage and the window captured when its scope
was set. Current runtime constants and local order history cannot establish it.

| Moment | What the user sees |
|---|---|
| An order over the order limit | At the amount: "This device can trade up to 1,000 USDT at a time." with **Raise limit** (one wallet confirmation) |
| Over the total limit | Explain the refusal and offer a status check. Show an exact remaining amount only after the backend exposes authoritative usage and its window. Never describe a rolling cap as a midnight reset. |
| A week before the end | A card: "This device stops trading on 3 March. Confirm once to keep it." Batched into the next deposit when there is one. |
| After the end | The new-device screen (3.4), never an error |

Both sponsored registration and direct `addProxy` now receive the reviewed
scope. Never create an unrestricted key and promise to limit it later. The
API still permits null scopes for legacy callers; the reviewed setup does not.
Sponsored registration includes that scope in the registration message the
wallet signs, as agreed with the venue team on 29 October.

Offer sponsorship only when configured and the wallet meets at least one
on-chain sponsor minimum. Sponsorship is optional. Direct wallet setup shows
its network fee estimate and held funds before approval. Sponsor failure never
silently switches to paid setup. A sponsor's HTTP response is pending until
finalized `ProxyOwner` contains the expected owner and exact scope.

Keep the candidate key in the existing local key store before sending. Save
only public setup details for status checks after reopening the same origin.
Unknown setup outcomes offer a read-only check, not another registration.
Show **Device access is set up** only after confirmation. This does not claim
that the gateway has caught up or that funds are ready for trading.

### 3.7 Read installed device access

Implemented in [increment 6](UX-IMPLEMENTATION-06.md):

1. Read `Accounts`, each linked `ProxyOwner`, `MaxProxies` and `DailyWindow`
   from one finalized chain state after checking the configured genesis hash.
   Display the last checked height and explain that the node may lag.
2. Show allowed pairs, exact per-trade and total caps, and the expiry height.
   An empty pair list means every pair. Missing limits mean no limit; a zero
   cap stays zero. Expiry applies at and after its height.
3. Separate the chain record from key presence in this browser. Compare key
   identities by bytes, not their SS58 spelling. Local-only keys remain
   available for backup; say only that they are not linked to this wallet.
4. Display the runtime slot limit instead of assuming three. A failed read
   shows a retry action and hides cached permissions and counts. Local backup,
   restoration and local deletion stay reachable with chain access unknown.
5. Read without a wallet signature, private session, sponsor or application
   server. Refresh every 30 seconds while visible, on focus, after key changes,
   and on request. Keep an open form intact during a successful background read.
6. Do not invent remaining allowance, a per-key time window, or trade readiness.
   The current runtime window is labelled as the rule for new limits. The
   engine retains the window from when each scope was set. Mixed price-coin
   caps remain raw-unit values; they are not one dollar balance.

Changing limits and renewing access remain separate work. Installed access
reads and the removal flow below do not synchronize private keys across IPFS
gateways or browser origins.

### 3.8 Remove access and keep a backup

Implemented in [increment 7](UX-IMPLEMENTATION-07.md), with fee review in
[increment 8](UX-IMPLEMENTATION-08.md) and resumable receipt search in
[increment 9](UX-IMPLEMENTATION-09.md), plus portable request files in
[increment 10](UX-IMPLEMENTATION-10.md) and explicit status-node choice in
[increment 11](UX-IMPLEMENTATION-11.md):

1. Keep **Remove from this browser** and **Remove from the exchange** separate.
   Removing chain access now keeps local keys and cloud backups. Deleting a
   copy requires an explicit separate action.
2. Before removal, name the owning wallet and full key address. Explain that
   waiting trades are not cancelled and ask the user to cancel them first.
   Show the actual removal call's network fee estimate in the native coin,
   with exact units. State that this wallet pays and the final cost may change.
   Held key funds return to their original payer, not necessarily this wallet;
   do not subtract them from the fee. Failed or expired estimates block removal
   and offer **Check fee again**. Clear typed approval on a fresh review.
   Require the existing typed confirmation, then ask the owning wallet to sign.
   Recheck the fee first: a higher estimate or changed wallet, key, call,
   chain, venue, runtime version or token units requires another review.
   Quotes last one minute; this is not a transaction expiry or a fee cap.
3. Store public recovery data before broadcasting: wallet, key, transaction
   hash, preflight height and status. Refuse a send if storage fails. Use a
   same-origin Web Lock to prevent two tabs from sending or updating it at once.
4. Keep unknown results visible after reload. **Check removal status** only
   reads; it never signs or resends. A successful result needs the exact
   transaction's finalized receipt and matching absence from both chain records.
5. Label a finalized refusal separately. If the transaction succeeded but the
   key is currently linked again, show that state without claiming access ended.
   Only a known result offers **Done**; unresolved requests cannot be dismissed.
6. Keep the main wallet connected after confirmed removal. Clear its trading
   key selection only if it is still the affected wallet/key. An old result
   must not reset a newly selected wallet.
7. Search finalized history in pages of 16 blocks, saving progress after each
   page. A user-requested search reads up to 16 pages, then offers **Continue
   search** if more history remains. Show progress and **Stop search**; stopping
   does not cancel the transaction. Reload restores the saved place without
   starting another search. Revalidate saved hashes before resuming. A fully
   scanned range without a receipt still means unknown; later checks cover new
   finalized history. Missing or pruned reads retain the request and last saved
   progress. Never clear its marker to force another attempt. The engine may
   also lag behind the chain.
8. For a local backup, separate the key unlock password from the file password.
   Require at least 12 characters and reject numbers-only file passwords;
   require matching entries. Export an encrypted copy without changing the
   live key's password or lock state. Report file errors in the form, and say
   **Backup download started**, not that the file was saved to disk.
9. Offer **Save request file** for an outstanding removal, even when the node
   is offline. This public file is separate from the encrypted key backup.
   It carries the request's identity, never keys, signatures, a result or a
   trusted search cursor. Say **File download started** after the browser
   accepts the download; do not promise that the user saved it.
10. On another browser or isolated IPFS origin, offer **Saved request file**.
    Read a small JSON file locally, check its wallet and network settings, and
    preview the full wallet, key and request hash. Picking a file performs no
    write or node check. Explain that an unknown result blocks another removal.
    Only **Use file and check** saves it as pending and starts a bounded search.
    Never replace an existing request. Wrong files and storage failures need
    clear errors; a failed node check keeps the saved request for a later check.
11. For imported requests, require the matching signed transaction to call
    the configured pallet's `removeProxy` with this wallet and this key. A
    hash alone cannot establish those identities. Read the exact transaction's
    finalized outcome, then the current finalized access state. A file's
    contents can never authorize signing, resubmission or a success claim.
12. For a pending removal, offer **Check with another node** in an expandable
    section. Explain what a node does and that it can see public wallet details.
    Accept a secure node link only on an explicit **Check with this node**
    action. Use one separate connection for that bounded search, then close it.
    Check genesis, configured pallet storage and finalized venue ID before
    sending account addresses. Check saved canonical hashes before continuing
    history. Wrong networks, missing history and timeouts keep the request.
13. Show the hostname used by the chosen-node check without echoing its path
    or query. Keep the full link in the editable form only. Do not store it
    in browser storage or export it in request files. Clear the form on wallet
    changes or navigation. The main status button and imported-file check use
    the app's configured node. No silent fallback or write replay occurs, and
    the signing connection stays under the existing deployment settings.

## 4. Screen changes and motion

- **Sheets, not new pages,** for review, add funds and send to wallet steps.
  A sheet slides up 200 ms; Back or swiping down closes it and returns exactly
  where you were.
- **Results replace the sheet** with a short fade, never a toast alone. A toast
  is a second signal, not the only one.
- **Numbers that change** (price, "You get about") update in place without
  moving the layout; a brief colour flash shows direction, green or red, 400 ms.
- **Nothing moves under a finger.** Buttons never change place while the user
  types; error text appears below the field, never above it.
- **Reduced motion** (the system setting) turns every animation into a fade.

---

## 5. Components

| Component | Rule |
|---|---|
| Main button | Full width in Simple, says the action and the coin, one per screen |
| Amount field | Big text, accepts "1,000.5", "1000.5" and "1 000,5" the way the user's locale writes them; the coin is fixed beside it |
| Percent chips | 25%, 50%, 75%, Max; Max leaves the fee if the fee is in the same coin |
| Review sheet | Three lines and one button, plus one small line under the button |
| Result screen | One sentence, the new balance, **Done** |
| Tracker | One line with time left, a thin progress bar, tap for detail |
| Status strip | One sentence, what still works, no red unless the user must act |

---

## 6. Words

All words live in `src/copy/`. Components never type a sentence. `src/i18n.ts`
(i18next) is still wired for the old `t("...")` calls; as screens move to the
copy deck, the copy deck becomes i18next's English resource and the inline keys
go, so there is one string system, not two. Two layers:

- **Terms** (`src/copy/terms.ts`): the name the user sees for each concept.
  Changing "Add funds" to "Deposit" across the app is one line. Copy decks read
  terms from it; `copy.test.ts` fails when a deck types a term as a string.
- **Strings** (`src/copy/en.ts`): sentences built from terms.

### 6.1 The plain-language list (Simple view)

| Concept | Say | Never say in Simple |
|---|---|---|
| Market order | Buy now at the best price | market order, taker |
| Limit order | Set my price | limit order, maker, GTC |
| Order still waiting | Waiting | open order, resting, unfilled |
| Order finished | Done | filled, executed, settled |
| Part finished | Part done | partially filled |
| Deposit | Add funds | deposit, fund, credit |
| Withdraw | Send to wallet | withdraw, withdrawal, claim, payout |
| Take coins that were sent out (a claim) | Collect | claim, release, payout |
| Wallet app | your wallet | extension, signer, account |
| Confirm a transaction | Confirm in wallet | sign, approve, extrinsic, signature |
| Trading key | this device | proxy, trading account, session key |
| Account on the exchange | your funds | main account, funding account |
| Coins in the wallet, not added yet | In your wallet | funding, funding account, on chain |
| Coins on the exchange that can trade now | Ready to trade | trading balance, trading account, free |
| Coins held by waiting trades | In waiting trades | in orders, reserved, locked |
| Slippage protection | price guard | slippage, tolerance, IOC |
| Fee | fee | taker fee, maker fee, bps |
| History | History | activity log, ledger |
| Waiting for the chain | About N seconds | block, finality, snapshot, nonce |

Advanced may use: limit order, market order, order book, maker and taker (and
their fees), Post only, time in force, depth, spread. Each has a
one-sentence tooltip in plain words. The list is `ADVANCED_WORDS` in
`src/copy/check.ts`; only the decks `src/copy/copy.test.ts` names as Advanced
may use it, and every other check still applies to them.

### 6.2 Rules for sentences

- At most 15 words, short words, one idea, grade 5 or below (P10). The test
  suite checks words and syllables per sentence, with tickers and numbers left
  out of the count.
- Lead with the result, then the number: "You got 12.3 PDEX."
- Name both sides of every exchange: "You pay 100 USDT. You get about 12.3 PDEX."
- Say what to do with a number that would work: "You can spend up to 120 USDT."
- Never alarm while something is still trying: "No connection. Trying again."
- Banned unless the copy deck records why it is true in that state: safe,
  guaranteed, instant, free, risk-free, no fees, refundable.

---

## 7. Accessibility

WCAG 2.2 AA. Text contrast 4.5:1 (the tokens in `index.css` carry their
measured ratios), targets at least 44 px on touch, every action reachable by
keyboard, focus always visible, colour never the only signal (Buy and Sell also
differ by word and position), live regions for results and trackers.

---

## 8. How we test it

Use the [Q3 moderator script and session record](Q3-USABILITY-STUDY.md) for the first-time adult cohort in #90.

| Test | Bar |
|---|---|
| First trade, untrained | 5 people who have never used crypto, one of them 10 to 12 years old with a parent: each buys, sells, adds funds and sends to wallet with no help |
| Where is my money | After the session, each answers "how much PDEX do you have?" correctly within 5 seconds |
| Wallet count | The scripted session in P2 opens the wallet the stated number of times |
| Reading level | Every Simple string at grade 5 or below (automated) |
| Parity | The matrix in `PRODUCT.md` scored, no "worse" row without sign-off |

---

## 9. Static IPFS hosting

The IPFS build keeps app routes after `#`, including history query parameters,
so a shared link or reload works without a web-server rewrite. Legal reference
links stay on that same document and still open a new tab. Relative assets and
install URLs keep the app inside its release directory.

Wallet use requires a separate browser origin. A shared IPFS path gateway shows
**Open this app on its own site** before wallet providers mount, with an
explanation and a request for an isolated link. No automatic gateway selection,
key transfer or trade replay occurs. A different origin does not inherit device
keys or pending trade records; status checks belong on the original site.
Removal requests can be moved explicitly using a **Saved request file**.
Each origin checks the result afresh. This does not move keys, orders or setup
requests, and does not coordinate locks between origins.

Static builds reject proxy-dependent chart and faucet settings. Their existing
unavailable states explain the missing feature; the live book still uses the
venue. Independent hosting and pinning instructions are in [IPFS.md](IPFS.md),
with implementation and qualification limits in
[increment 5](UX-IMPLEMENTATION-05.md).
