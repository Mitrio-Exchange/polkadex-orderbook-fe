# UX implementation 25: place a chosen-price trade in Simple

Follow-up: increment 26 adds specific device-block guidance and binds held
unlock actions to their wallet, key and prompt. See `UX-IMPLEMENTATION-26.md`.

Status: implemented locally for review on merged PR #24,
`886cf68` on `venue/api-scope-reasons`. PR #24's CI passed.
Backend reviewed at `738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

Let a beginner choose a price and place the trade without learning the Advanced
terminal. Keep the amount's coin, possible immediate trade, waiting part and
held funds explicit. This extends increment 24's exact draft conversion.

1. In Simple, choose Buy or Sell, then **Set my price**.
2. For a buy, enter how much you can spend. For a sell, enter how many coins
   to sell. Enter the price for one coin in the named paying coin.
3. Check the preview. A buy shows the most you spend and the coins to buy
   before fees. A sell shows coins to sell and value at your price before fees.
   Any amount below a whole market step stays out of the trade.
4. Connect your wallet if asked. If funds could not be read, choose **Check
   funds**. Unlocking for this check only reads funds; it does not place a trade.
   If the amount is too high, edit it or use **Add funds** for the paying coin.
5. Choose **Review trade**. Check the coin amount, price and value once more.
   A buy can trade at your price or less. A sell can trade at your price or more.
   This is not a stop price: a trade may happen right away.
6. Read the explanation of held funds and fees. Funds for a waiting part stay
   held until that part trades or you cancel. Fees come from coins you receive;
   this preview does not promise a fee rate or a net amount you will receive.
7. Choose **Place trade**. Unlock the trading key if asked. Wait for the reply.
8. Read what happened. Coins already traded and coins left waiting are separate.
   Choose **Check my trades** to see changes and use the existing cancel controls.
   Asking to cancel is not a guarantee that a waiting trade cannot match first.
9. Choose **Done** to return to Simple. The amount is cleared after a result.
   A lost reply asks you to check trades; it never offers an automatic resend.

**Edit trade** returns from review without sending and keeps the edited amount
and price. **Back to Simple** leaves the original Simple draft unchanged.
**Use draft in Advanced** remains an optional, explicit handoff with its own
replacement warning. It does not place the trade. Direct Simple placement does
not alter the independently retained Advanced draft.

## 2. Screen and state instructions

| State | Required behavior |
|---|---|
| Invalid price, amount, lot or minimum | Explain at the fields; remove stale preview; block review |
| Wallet disconnected | Offer Connect wallet; keep draft handoff available |
| Funds unread, loading or failed | Keep the balance unknown; offer Check funds; block review/place |
| Cached balance remains after failed refresh | Do not treat that cached number as a successful read |
| Required amount exceeds available funds | Show the exact usable amount and paying coin; offer Add funds |
| Readiness is stale, refreshing, failed, paused or closed | Use the existing readiness explanation and refresh control |
| Valid amount | Review first, then a separate Place trade action |
| Market rules change while reviewing | Keep the approved figures; require Edit trade and a new review |
| Unlock is held | Disable editing, view switches and dismissal of the underlying trade |
| Funds, rules, readiness or connection changes during unlock | Do not send when unlock resumes |
| Wallet, existing key or market changes | Existing workspace boundary discards the review and held action |
| Send in progress | One write; no edit, dismissal or duplicate placement |
| Fully waiting reply | Say the trade was placed and show the base coins left waiting |
| Some traded, some waiting | Show traded amounts after received-coin fees, then separate waiting coins |
| All traded | Show actual traded amounts; do not invent a waiting remainder |
| Nothing or only some traded, remainder closed | Keep the existing closed-remainder wording |
| Known refusal | Name the reason; allow Edit trade and a fresh review |
| Lost or incomplete reply | Keep the outcome unknown; link to trade checks; no resend button |
| Result balance read fails | Keep the known trade result and Done; the balance failure is separate |

1. Keep both editor and review bodies scrollable on small screens. Wrap long
   names and exact amounts. Use the existing modal focus and keyboard behavior.
2. Label every amount and price. Announce preview and result changes. Keep
   Edit reachable if the market disappears during review.
3. Keep the underlying Simple form and ordinary view switch disabled throughout
   the chosen-price flow. A result cannot become a second approval on a double click.
4. Centralize new words in `src/copy/pricedOrder.ts`. Run the existing sentence,
   syllable, jargon and unsupported-promise checks. Use **Check my trades** in
   Simple even though the destination has the existing Orders tab.
5. Treat the placement reply as historical evidence, not a live order tracker.
   The waiting amount may already have changed by the time the user reads it.

## 3. Frontend implementation instructions

| File | Responsibility |
|---|---|
| `src/features/simpleTrade/SetPriceHandoff.tsx` | Exact draft editor and optional Advanced handoff; no signing |
| `src/features/simpleTrade/SetPriceTrade.tsx` | Editor, frozen review, unlock, send and result lifecycle |
| `src/lib/trade/priceDraft.ts` | Existing integer sizing at the chosen price, including unused amount |
| `src/lib/trade/pricedOrder.ts` | Exact funds comparison and fingerprint of reviewed market rules |
| `src/features/simpleTrade/pricedResult.ts` | Waiting-aware result wording, separate from instant trades |
| `src/core/hooks/useFunds.ts` | Trading-read state and explicit retry, independent of chain-read state |
| `src/core/hooks/useSimpleOrder.ts` | Shared submission; result balance target also for accepted resting orders |
| `src/core/utils/orderbookService/venue/mapping.ts` | Convert matching resting effect's remaining lots into exact base coins |
| `src/pages/Trade.tsx` | Existing wallet/key/market boundary and view lock; clear Simple amount on Done |

1. Reuse increment 24's exact sizing. Required funds are the actual rounded
   buy value or sell quantity, not the unused fraction of the entered amount.
   Compare exact decimal strings, including amounts beyond Number precision.
2. Keep the reviewed draft fixed. Copy market metadata and fingerprint market
   and asset IDs, ticker names, decimals, lot, tick and minimum. Unrelated ticker
   updates do not invalidate a review. Any money-rule change requires a new one.
3. Before unlock and again in its callback, check current review identity,
   mounted state, connection, available-funds state and readiness. The readiness
   hook checks its live query cache and freshness clock. A submission ref prevents
   simultaneous clicks; a result cannot be submitted again without a fresh review.
4. Funds are the latest successfully read trading balance in the existing cache,
   not a new reservation or a guarantee against another device's spending.
   Loading and failed refreshes block placement. The backend remains authoritative
   for the final available balance, permissions and current market rules.
5. Send `{ type: "LIMIT", tif: "gtc", amount, price, side }` through
   `useSimpleOrder` and the existing service. Never use Simple instant trade's
   `tif: "ioc"` for this flow. Keep amount and price as strings.
6. Keep the existing signed request journal, nonce coordination, refusal mapping
   and uncertain-order recovery. Do not create a second write client or retry a
   signed order in the component. An uncertain result links to
   `/wallet/activity?tab=orders&check=trade`.
7. Preserve immediate fills and `restingBase` as separate evidence. Subtract fees
   only from the coin received in actual fills. Do not subtract future fees from
   waiting quantity or show a zero-coin purchase for a wholly waiting order.
8. Reuse checked result balances for known accepted replies, including resting
   replies. These bounded reads verify the submitting wallet and a node sequence
   at least as recent as acceptance; they do not refresh or rewrite the trade result.

## 4. Backend compatibility and decentralization

| Backend evidence | Frontend consequence |
|---|---|
| `engine/venue-core/src/matching.rs` validation and crossing rules | Exact whole lots and ticks; buy at limit or below, sell at limit or above |
| `reserve_and_refund` | GTC remainder can rest; reserve quote at limit for buys, base for sells |
| Matching `plan_fill` | Fees come from received coins; effective fee rates may vary by account |
| `apply_order` and `rest_order` | Accepted order can fill, rest, or close; inspect effects for the actual outcome |
| `engine/venue-engine/src/gateway/mod.rs`, `render_effect` | Flat `accepted`, `filled`, `resting`, `closed` keys; quantities are integer strings |
| Existing frontend `orderReplyKnown` | Require a consistent accepted order and complete fill/rest/close accounting before clearing pending recovery |
| Existing `orderFields` and signer | GTC, non-post-only limit fields; no new protocol or signing authority |

The contract tests parse the real gateway effect shape and convert its raw
remaining lots. For a ten-coin buy, two coins traded and eight waiting remain
distinct; fees on the two received coins do not reduce the eight waiting coins.
The existing wire conversion tests verify both sides and per-lot prices.

1. Keep keys and signing in the user's existing wallet/trading-key path. No
   operator, frontend server or sponsor receives custody or signing authority.
2. Keep the frontend a static build. Validators may host the same files from
   IPFS or other nodes with their own supported network configuration. No new
   central database, proxy, API host, server route or indexer dependency is added.
3. Use router links so history and funding routes work under the IPFS hash
   router. Do not put amount, price, wallet or signing material in the URL.
4. Keep drafts and approvals in page memory. Existing signed recovery records
   and key storage retain their origin boundaries. Moving to another IPFS
   gateway or origin does not silently copy keys, pending actions or approvals.
5. Do not equate IPFS hosting with distributed matching or independent state
   verification. This flow still uses the configured venue's existing execution,
   settlement and gateway trust model. The matching-engine whitepaper describes
   those separate roles; this sprint changes no consensus or settlement behavior.

## 5. Self-review and validation

Findings and fixes:

1. Reusing instant-trade result wording would falsely say the waiting remainder
   stopped. Added a separate result formatter and explicit remaining quantity.
2. A cached balance can survive a failed refresh. Exposed trading-read state
   separately from wallet-read state; failed cached data cannot approve a trade.
3. A held unlock closure can capture old funds or market terms. Check the latest
   review, mounted state and readiness again before submitting; test both refusal
   to resume and successful submission.
4. Checking funds from review initially described the unlock as placing a trade.
   Track the requested purpose explicitly and test that a funds unlock only reads.
5. The copy guards rejected "free" as an unsupported promise and "open orders"
   as Simple-view jargon. Replaced them with Check funds and Check my trades.
6. A test helper initially defaulted an explicit missing market back to a valid
   one. Corrected the helper and exercised an actually absent market in review.

The new modules first failed before implementation. A deliberate zeroing of the
adapter's waiting quantity then caused three real contract/result assertions to
fail; the mutation was restored before the full run. This proves those tests
detect lost waiting amounts, rather than merely importing the implementation.

Validation passed with Node 22 and the example test configuration:

| Check | Result |
|---|---|
| Full `scripts/preflight.sh` | Passed |
| Vitest | 184 files, 2,819 tests passed |
| TypeScript and repository guards | Passed |
| Node IPFS package tests | 6 passed |
| Hosted production artifact check | 17 shipped files checked |
| Static IPFS build and separate verification | 20 files verified |
| Whitespace and documentation paths | Passed |

The IPFS fixture records the merged base plus uncommitted changes. It was not
published. Existing advisories remain: missing `@polkadot/ui-settings` peer,
absent OFE checkout, dependency annotation/eval warnings and large chunks.
No live wallet, funded-order or mobile-browser qualification was performed.

The maintained UX learnings source was unavailable at both documented paths.
The whole tracked copy was unchanged from sprint 24; the three-state truth and
early constraint rules were reread. The upstream check reported the absent OFE
checkout. Pre-existing backend documentation edits were left untouched.

## 6. Release qualification and next work

1. Test small-screen scrolling, mobile keyboards, long tickers, exact amounts,
   focus restoration and screen readers with real browsers.
2. On testnet, qualify a waiting buy and sell, immediate and partial matches,
   account-specific received-coin fees, held funds and cancellation races.
3. Interrupt responses and reload. Verify durable recovery without a duplicate
   order. Change wallets, keys, funds and rules during unlock and sending.
4. Repeat with separately hosted IPFS origins and independently configured
   nodes. Confirm links, key isolation, configuration and truthful failed reads.
5. Run beginner usability sessions: identify the spending coin, the price rule,
   when a trade is placed, what waits, and where to request cancellation.
   Automated readability checks do not establish Binance/KuCoin usability parity.
6. Continue device-limit explanations, chart coverage, and the previously
   documented funding/recovery and indexer work. A live in-sheet waiting-order
   tracker and cancellation control would be a separate increment; the current
   flow deliberately uses the existing trade-management destination.
