# UX implementation 28: check waiting trades without leaving Simple

Status: implemented locally on sprint 27 commit `f105471`. PR #27 is open and
its CI passed; this work is a separate branch stacked on that implementation.
Backend reviewed at `738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

After placing a chosen-price trade, a beginner needs to see what is still
waiting and which coins are held. The placement result describes one moment;
it cannot describe later matches. Add an optional reader in Simple while
preserving explicit trade approval, device keys and independent node hosting.

1. Open the pair in Simple and choose **Show waiting trades** below the form.
   The panel is closed by default and does not clear the amount you typed.
2. Connect your wallet if asked. If the chosen key is missing, use **Check this
   device** to choose a key stored here or restore your own backup. Keys remain
   specific to each browser and site, including IPFS origins.
3. If a password is needed, choose **Unlock to read trades**. Unlock resumes
   this read only. It does not place, cancel or resend a trade.
4. For each returned trade, read **Still waiting**, its approximate price per
   base coin, and **Funds held**. A waiting buy holds the spending/quote coin;
   a waiting sell holds the base coin. These are the node's reported amounts.
5. Read **Last check (UTC)** and the source note. This is an account-state
   report from the configured trading node, not proof from the settlement chain.
6. Use **Check waiting trades** when needed. While the panel is open and visible,
   it also checks periodically. Closing it stops this tracker and cancels its
   pending read. Opening it again requests a fresh check.
7. Read any partial-list notice. Trades on another page can be missing from
   this bounded view. An empty result for this pair is only claimed after a
   complete, consistent account list has been checked.
8. Choose **Show more** to reveal ten more already-read rows. This button does
   not extend the API's read limit or promise that more server pages were read.
9. To cancel, choose **Manage waiting trades**, which opens the existing Activity
   cancellation controls. **Check my trades** opens order history, where the
   trade-history tab is also available. Note your draft first: leaving the trade
   page clears its amounts and prices.
10. If a row disappears, check the evidence in Activity. Its absence alone does
    not establish a match, cancellation, expiry or failure.

This increment implements polling and display within Simple. Inline cancellation,
in-result tracking, fill-progress percentages and completion alerts remain separate
work. Existing cancellation controls and write recovery are unchanged.

## 2. Screen behavior and implementation instructions

| State or event | What the person sees | Required behavior |
|---|---|---|
| Panel closed | Show waiting trades | Do not mount this tracker or request its private data |
| No wallet | Connect wallet | Use the existing connection flow; do not claim an empty list |
| No usable chosen key | Check this device, with backup guidance | Do not replace keys or change permissions automatically |
| First read pending | Reading your waiting trades | Keep this tracker independent of the amount field |
| Successful complete list | Remaining amounts, held coins, last-check time | Filter to the selected pair only after validating all fetched pages |
| Complete list with no matching rows | No waiting trades for this pair at the last check | Attribute the observation to this node and time |
| Read cap reached | Partial-list notice | Never turn an empty pair filter into a complete-empty claim |
| List changes between pages | The list changed while we read it | Reject the mixed read and offer another check |
| Network, malformed reply or timeout | Could not read waiting trades | Hide cached rows; never show fake zero amounts |
| Locked key or access refused | Unlock or Check this device | Stop automatic polling/focus/reconnect retries until the user acts |
| Rate limit | Node asked us to wait | Slow automatic polling to 60 seconds |
| Last successful read at least 30 seconds old | Out-of-date notice | Hide old rows and offer a fresh check |
| Wallet, key, pair or node changes | New context's own read state | Abort obsolete reads; no old rows or held callbacks under the new context |
| Instant-trade review, unlock, sending or result | Finish this step | Unmount the optional reader during that step |
| Chosen-price sheet open | Finish this step | Pause reads explicitly; a disabled parent fieldset alone cannot stop a query |
| Render error | Contained panel failure | Keep trading controls and the user's draft usable |

1. Keep the panel collapsed by default to limit clutter and unnecessary account
   traffic. It belongs below the trade controls, not above the amount field.
2. Use one-column rows, wrapping amounts and an internal scrolling area. Show
   ten rows initially, newest first within the fetched set, and expose more by
   an explicit button. Qualify keyboard and small-screen scrolling before release.
3. Keep all new UI text in `src/copy/waitingTrades.ts`. It passes the existing
   sentence-length, syllable, jargon and unsupported-promise checks.
4. Keep amounts as decimal strings through display. Remaining base quantity is
   `remaining_lots * lot`; held funds are the actual `reserved` value, using the
   appropriate coin's decimals. Do not substitute original size or an estimate.
5. Label price rounding. As with increment 27, convert price-per-lot rationally
   before display, using enough fractional places to preserve very small values.
6. Do not calculate percent complete from bounded history, infer a placement
   timestamp from an order ID, or mark a vanished row successfully completed.
7. Hide cached rows after failed or expired reads. A refresh in progress can
   retain a still-current checked list with its original check time.
8. Preserve the existing amount/review gates. Account reads do not depend on
   new-order readiness: a pause on new orders must not hide waiting obligations.

## 3. Backend compatibility

| Reviewed code | Contract | Implementation |
|---|---|---|
| `engine/venue-engine/src/gateway/mod.rs`, `account_orders` | Authenticated `GET /v1/orders` returns account, sequence, offset, effective limit, total and orders; each page is captured under the state lock | Reuse the endpoint, validating identity and paging metadata on every response |
| `engine/venue-engine/src/gateway/api.rs`, `OrderView` | `order_id`, market, side, price-per-lot, remaining lots, reserved units, client ID and optional expiry | Project only ID, side, price, remaining quantity and held funds for the selected pair |
| `engine/venue-engine/src/gateway/stream.rs`, `open_orders_page` | Offset/limit over current account orders, oldest first | Advance by the returned row count, respecting an operator's smaller page limit |
| `engine/venue-core/src/state.rs`, `open_orders` | IDs come from an ordered set and correspond to creation order | Reject duplicate/decreasing IDs and IDs beyond the page's sequence |
| `engine/venue-verifier/src/config.rs` | Default page limit and per-account open-order cap are 500; operators can change them | Do not assume a single response contains the entire account list |
| Existing `src/venue/session.ts`, `openSession` | Challenges are bound to chain/venue; grants identify the key and wallet | Reuse authenticated read sessions, with explicit scope checks and cancellation |

Maintain these read boundaries:

1. The service uses the already-loaded catalogue for the selected pair. It fails
   promptly when terms are unavailable, rather than beginning an unbounded
   chain-metadata lookup for a supplementary panel.
2. One read has a ten-second deadline covering authentication, fetches and body
   reads. It can process at most 500 account rows and ten pages. All pages share
   that deadline and cancellation signal.
3. The decoder validates the actual gateway response shape. The projector checks
   wallet identity by address bytes, expected offset, effective limit, row count,
   total, strictly increasing IDs, and positive prices/remaining lots.
4. Require the same sequence and total across pages. A different sequence does
   not necessarily mean this wallet changed, but this API cannot prove otherwise.
   Rejecting the read avoids combining an old page with a new one and skipping
   an obligation. There is no server-pinned snapshot cursor in this endpoint.
5. If a cap is reached first, return an explicitly partial view. The API supplies
   oldest-first pages; reversing the fetched subset does not make it the globally
   newest subset. Newly placed trades may therefore be outside a partial result.
6. Use live `orders` state for the amounts. Do not call the separate fill-history
   endpoint or depend on the bounded `history` rows to calculate a waiting amount.
7. Reuse a valid existing read token when present. Otherwise open one isolated
   session for this bounded read. Renew a refused cached token at most once.
   Check the granted wallet before fetching private orders. A cancelled or
   timed-out challenge must never be signed after its late reply.
8. Send the token only in the authorization header, and use `cache: no-store`.
   This tracker makes no order, cancellation, transfer or permission write.
9. Keep the query scoped to gateway, chain, venue, main wallet, trading key and
   pair. Keep no persistent tracker cache. Closing, pausing or leaving removes
   its observer and aborts in-flight work; its query has zero retention after
   observers leave. Other app readers retain their existing behavior.
10. Check every 15 seconds while visible, refetch on focus/reconnect, and disable
    automatic retries for locked/access states. Manual refreshes and callbacks
    held by unlock must check their live context and mount state before running.

No backend change is required. On very busy venues with a low page-size setting,
multi-page reads may repeatedly hit the changed-state notice. A future paged API
with a stable snapshot/cursor would improve this without weakening consistency.

## 4. Decentralization and IPFS requirements

1. Serve the panel in the same static build as Simple. Read from the configured
   venue gateway directly, without adding a project-operated account database,
   proxy server, indexer requirement, centralized login or external analytics feed.
2. Preserve independent operators' gateway/chain configuration and the browser's
   existing CORS and origin requirements. A read failure never triggers silent
   failover to a project-owned service.
3. Keep read authentication distinct from trading authority. The existing local
   device key proves read access; the panel does not set up a key, expand its
   limits or send any financial instruction when opened or refreshed.
4. Preserve existing key backup, recovery and origin isolation. A new IPFS origin
   cannot silently recover the old origin's device key or cached private list.
5. State the trust boundary: the configured node reports its account state.
   IPFS distributes frontend files; it does not verify the node's claim or prove
   chain settlement. No new central service is needed to host this feature.

## 5. Verification and self-review

Tests were written before the new reader and panel modules, then observed failing.
Simple integration tests also failed before the panel was mounted. A subsequent
regression test demonstrated that opening the chosen-price sheet did not stop
the reader; explicit pause propagation fixed that failure.

Coverage includes gateway-shaped payloads, exact quantities and coin selection,
wallet matching, partial/empty distinctions, consistent pagination, row/page
caps, cancellation and late authentication replies, token reuse/renewal,
read-only requests, all display states, polling/expiry, node/wallet/key/pair
changes, held unlock callbacks, visibility, private-cache cleanup, draft
preservation, chosen-price pause and independent render-error containment.

Self-review findings:

1. The existing general orders hook combines historical fills and live state,
   uses `initialData: []`, and can traverse pages without a common deadline or
   snapshot check. The tracker has a dedicated bounded state reader. Existing
   Activity/Advanced hooks remain separate work; this increment does not claim
   their behavior was changed or fully qualified.
2. A disabled fieldset prevents clicks but leaves background queries running.
   The chosen-price sheet now explicitly suspends the optional waiting reader,
   and the integration regression verifies that it unmounts.
3. Filtering by pair before checking coverage would make a partial account list
   look empty. Validation and completeness are determined before filtering.
4. Absence is not outcome evidence. The tracker offers history routes instead
   of inferring completion or cancellation from a missing row.
5. Auth checks must share the read timeout. The service test delays a challenge
   beyond that limit and verifies that no signature or private order read follows.

Validation results:

- Full preflight passed: repository guards, TypeScript, 191 Vitest files with
  3,015 passing tests, six Node IPFS-package tests and the hosted build (17 files).
- Static IPFS build and verification passed with 20 files. Build metadata
  correctly marked the implementation as uncommitted at build time.
- Existing advisories remain: missing `@polkadot/ui-settings`, absent OFE
  checkout, dependency annotation/eval warnings and large build chunks.
- No live funded orders, wallet transactions, IPFS publication or independent
  browser/node qualification was performed.

The maintained UX-learnings files were unavailable at both configured source paths; the whole
tracked copy was compared with the base and was unchanged. Relevant read-state,
layout and history learnings were reviewed. The upstream comparison reports the
OFE checkout absent.

## 6. Release qualification and next work

1. Qualify actual wallet unlock, key removal/replacement, device access expiry,
   independent gateway CORS and different operator page limits on testnet.
2. Test mobile and desktop scrolling, keyboard disclosure controls, focus,
   screen-reader announcements, large amounts and both color themes.
3. Repeat from independent static/IPFS hosts. Check that private lists stay
   scoped to the selected wallet, key and configured venue, and no secret key
   or token appears in a URL, export or error message.
4. Observe beginners checking the remaining amount, naming the held coin,
   understanding partial results and finding the cancellation controls. These
   automated tests alone do not prove centralized-exchange usability parity.
5. Add inline cancellation only with explicit review, current-context signing,
   fresh outcome evidence and careful handling of a cancellation racing a fill
   or losing its reply. Preserve unknown outcomes and avoid automatic resends.
6. Continue complete-history/indexer support and the documented funding/recovery
   work. Do not infer fill percentages or long-period history from bounded data.
