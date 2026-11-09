# UX implementation 27: recent prices with honest coverage in Simple

Status: implemented locally on merged PR #26, `d9b7927` on
`venue/api-scope-reasons`. PR #26's CI passed. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

Help a beginner see how recent trade prices changed before choosing an amount.
Show what the trading node actually returned. Preserve public access, independent
static hosting, local keys and the existing trade review/signing boundaries.

1. Open a pair in Simple. Read **Recent prices** below its price header.
2. Follow the line from older to newer trades. Each horizontal step is one
   trade; the spacing does not represent elapsed time.
3. Read **High shown (about)** and **Low shown (about)** as bounds of this
   returned sample. They are not daily highs or lows.
4. Read **Trade times shown (UTC)** for the earliest and latest timestamps in
   the returned sample. UTC makes the dates consistent across browsers.
5. Keep the coverage notice in view: older trades may be missing. This app asks
   for up to 500 recent trades; a node can return fewer.
6. Open **About these prices** for the source/trust explanation, the last
   successful check time and a text table of up to ten latest returned trades.
   The table works without interpreting the graph or hovering over points.
7. Use **Check prices** to ask the same configured node again. If a check fails,
   read the failure or old-data notice. A failure does not mean no trades occurred.
8. Enter an amount and use the existing trade review. Displayed trade history
   is not a quote for the next trade and does not change what you authorize.

The feature has no wallet prompt. Reading prices neither grants device access
nor creates a session, order or transfer.

## 2. Screen and interaction instructions

| State/evidence | Show | Required behavior |
|---|---|---|
| Initial request in progress | Reading recent prices | Keep trading controls available; disable repeated price checks while pending |
| Successful nonempty response | Compact trace, sample high/low and date range | Preserve every returned trade, including trades at the same sequence/time |
| One returned trade | One dot and explanation | Do not invent a trend or extend a line across time |
| Flat prices | Flat centered trace | Do not introduce a zero-price baseline |
| Successful empty response | This node returned no recent trades for this pair | Attribute the answer to this node; do not claim there have never been trades |
| Initial failed, malformed or timed-out read | Could not read recent prices, with Check prices | Do not show zero, an empty-history claim or an endless spinner |
| Failed refresh with prior nonempty data | Prior trace plus old-check notice | Keep its original check time; a failed refresh never refreshes that time |
| Prior data at least 60 seconds old | Old-check notice | Expire on a timer and on visibility/focus changes |
| Failed or expired empty response | Read failure state | Stop presenting the old empty result as current evidence |
| Another pair or configured node | That context's own loading/read state | Cancel the old request and prevent its late result appearing under the new context |
| Component render failure | Contained error boundary | Keep the amount, review and other trading controls usable |

1. Keep coverage wording beside the trace. The detail disclosure supplements
   it; users must not need to open the disclosure to learn that coverage is limited.
2. Use a neutral line with text labels. Price direction must not depend on red
   or green, and switching the app's color convention must not change meaning.
3. Keep the graph responsive and the text/table capable of wrapping. Do not
   truncate a large price into an unrelated value. Detailed mobile fit and
   screen-reader qualification remain release work below.
4. Keep controls and descriptions in `src/copy/recentPrices.ts`. All new copy
   passes the existing sentence-length, syllable, jargon and promise guards.
5. Do not add 1D, 1W, 1M or 1Y buttons until the requested intervals have verified
   coverage. An old first trade is not evidence of every trade since that date.
6. Do not derive 24-hour change, candles or volume from this sample. The existing
   venue ticker mapping continues to leave unsupported daily statistics unknown.

## 3. Backend compatibility and implementation instructions

The reviewed backend has no venue candle endpoint. Its public recent-trades
endpoint is a bounded projection of the order log, without a history cursor,
complete-window marker or historical time filter.

| Reviewed code | Contract | Frontend use |
|---|---|---|
| `engine/venue-engine/src/gateway/mod.rs`, `market_trades` | `GET /v1/markets/{id}/trades?limit=N`; returns `{seq, market, trades}` | Request 500 directly from the configured gateway, using the existing REST decoder |
| `engine/venue-verifier/src/config.rs`, gateway config | `max_trades` defaults to 500 and operators can change it | Treat 500 as this client's request ceiling; fewer rows never establish completeness |
| `engine/venue-engine/src/gateway/api.rs`, `TradeView` | Integer strings for price/amounts; `ts_ms` from the sequencer clock; sequence is the causing log entry | Keep amounts as text/integers and label timestamps as node reports |
| `engine/venue-engine/src/journal/memory.rs`, `newest` | Retained latest rows, returned oldest first | Keep response order; do not deduplicate timestamps or entry sequences |
| `engine/venue-engine/src/journal/sqlite.rs`, `trades` and `query_trades` | Descending sequence/fill selection, reversed before return | Same oldest-first contract; SQLite retention does not create REST pagination |
| Existing frontend `datafeed.ts` | Legacy chart proxy expects a separate server | Do not use that path for Simple venue prices |

Implement and maintain these boundaries:

1. `venueService().recentPrices(marketId, signal)` uses market terms already
   loaded by the venue catalogue. A missing catalogue or unknown pair fails
   promptly, without starting an unbounded chain-metadata read for the chart.
2. `readRecentPrices` gives fetch and body consumption a ten-second deadline.
   Parent cancellation propagates to fetch. A non-cooperative late response
   cannot resolve the cancelled operation successfully.
3. Pass `cache: no-store` and no authorization header. Reject malformed wire
   fields, another market, a trade sequence above the response sequence, decreasing
   entry sequences, zero prices, invalid JavaScript dates and more than 500 rows.
4. Permit several fills at the same sequence/time. Gaps between entry sequences
   can be unrelated actions and do not prove missing trades. Preserve each row.
5. Convert price-per-lot integers with catalogue base/quote decimals and lot
   size. Keep up to 80 fractional digits before display formatting, so the
   supported positive u128/decimal range does not truncate to zero. Recurring
   ratios and display limits still require the visible rounding notice.
6. For graph geometry, subtract and scale integer prices before converting the
   bounded coordinates to JavaScript numbers. Large adjacent prices remain
   distinct. Never use a floating-point trade price to drive an order.
7. Cache only projected time/price fields plus check time and sequence. Do not
   retain the public feed's maker/taker addresses in chart data or browser storage.
8. Key the query by gateway URL, chain genesis, venue ID and market. Use no
   placeholder data from another key, no persistent chart cache and zero garbage
   collection retention after observers leave.
9. Poll every 30 seconds while visible. After HTTP 429, use 60 seconds. Refetch
   on focus/reconnect, and use bounded reads even if the browser reports offline.
   Manual checks cannot overlap an active check. No automatic query retries.
10. Replace the complete returned window after each successful read. Do not
    concatenate samples and imply that intervals between polls were captured.
11. Keep only the newest ten rows in the optional text table, with newest first.
    The trace still uses every returned row. Test both ends of that truncation.

No backend code or endpoint change is required. An independently operated node
must still expose the configured public endpoint to the browser with the correct
network identity/configuration and CORS policy. These reports are not independently
verified trade inclusion or final settlement proofs.

## 4. Decentralization and IPFS requirements

1. Package the chart in the static frontend. It uses the existing configured
   trading gateway directly; it adds no project-operated chart server, database,
   API credential, chart vendor, third-party price feed or account requirement.
2. Preserve operator choice of venue and nodes through existing build/config
   controls. Do not silently fall back to a central source when a node fails.
3. Keep this chart available in the static IPFS build. It does not depend on
   `VITE_SERVER_BASE_URL`, `/datafeed`, a same-origin API proxy or URL rewrites.
4. Keep public query data separate from browser signing keys, backups, recovery
   journals, balances and device permissions. Opening a different IPFS origin
   does not copy any key or authorize a trade.
5. Explain the trust boundary: IPFS distributes frontend files; the configured
   trading node reports this bounded sample. Hosting the frontend on many nodes
   does not, by itself, verify those reports or decentralize matching authority.
6. Keep last-check time separate from chain confirmation. Never label this
   sample verified, finalized, complete, or proof that a trade will be available.
7. For longer history, build on a replaceable, rebuildable indexer or a public
   paged history API with provenance and gap/coverage evidence. Keep independent
   validator operation and user/operator source choice as acceptance criteria.

## 5. Tests and self-review findings

TDD first demonstrated missing modules and then missing Simple integration.
After implementation, focused contract, rendered lifecycle, service, trading
form, funding-flow and copy tests passed.

Validation:

- Full preflight passed: TypeScript, repository guards, 189 Vitest files with
  2,929 passing tests, six Node IPFS-package tests and the hosted production
  build (17 shipped files checked).
- After isolating the supplementary chart in existing form test harnesses,
  TypeScript and the full Vitest suite were checked again.
- Static IPFS build and verification passed: 20 files, including source-revision
  metadata marking the local uncommitted implementation at build time.
- Existing advisories remain: the missing `@polkadot/ui-settings` peer, absent
  OFE checkout, dependency annotation/eval warnings and large build chunks.
- No live wallet transactions, funded orders, publication or independent-node
  browser qualification was performed.

New coverage includes public headers and request limits, actual TradeView
fields, same-entry fills, malformed/oversized replies, extreme price precision,
timeout/cancellation, graph geometry, all read states, retry and recovery, stale
empty states, old-market late replies, node cache separation, hidden polling,
focus refresh, slower rate-limit polling, newest-ten truncation and chart error
containment without loss of the trading form.

Self-review findings and decisions:

1. **Legacy data source:** reusing Advanced's chart would bring a server proxy
   dependency that does not carry the reviewed venue's markets. Simple reads
   the public venue endpoint instead. Advanced's existing chart is unchanged.
2. **Silent tiny-price loss:** the existing general `priceText` helper cuts at
   18 fractional places. The chart uses a wider rational conversion and keeps
   raw integer prices for geometry. This does not claim other legacy numeric
   displays were repaired in this increment.
3. **Same-time trades:** a time-keyed map would discard distinct fills. The
   graph uses trade order and states that spacing is not elapsed time.
4. **Empty cache after failure:** retaining an empty response after a failed
   refresh would mislead users. That state now shows a failed read; retained
   nonempty samples instead carry a visible old-data notice.
5. **App-wide render failure:** the chart has its own boundary. A test forces it
   to throw and confirms the existing trade review can still open.
6. **Coverage overclaim:** the displayed date range is the minimum/maximum of
   reported trade timestamps. It does not establish complete coverage between
   them, node health, clock accuracy or chain finality.
7. **Test isolation:** existing draft/terminal harnesses mock data hooks and
   lack a query provider. Their error boundary initially hid chart setup errors
   while tests passed. These harnesses now isolate the supplementary chart,
   while its own rendered tests exercise the real query lifecycle and the
   Simple integration test explicitly covers render failure containment.
8. **Backend read ambiguity:** the reviewed SQLite query helper can return an
   empty list or omit unreadable rows after local query errors. The endpoint
   exposes no completeness/error flag for those cases. The frontend can only
   say what this node returned; the bounded sample must not become authoritative
   evidence that no trades occurred or that a historical interval is complete.

The maintained UX-learnings files were unavailable at both configured source
paths. The whole tracked copy was diffed against the previous sprint commit
and was unchanged; relevant read-state and bounded-history learnings were
reviewed. The OFE comparison script reports its checkout absent.

## 6. Release qualification and next work

1. Check keyboard navigation, disclosure/table reading, live status messages,
   light/dark themes, zoom and long prices in real browsers. Qualify the layout
   at 390x844 and narrower widths; the one-screen Simple target is not yet proven.
2. Use independent testnet gateways with different retention and trade limits.
   Compare raw replies with both the trace and text table. Test offline, slow,
   CORS-denied, rate-limited, stale and malformed responses.
3. Repeat from independent static and IPFS hosts with no chart proxy configured.
   Confirm public reads work without connecting a wallet. Do not publish a build
   or move funds as part of this local implementation's checks.
4. Ask beginners to explain the coverage notice, old-data message and the
   difference between historical prices and their reviewed trade quote.
   Copy/readability tests alone do not prove Binance/KuCoin usability parity.
5. Increment 28 adds optional waiting-trade tracking in Simple with existing
   management routes; see [UX-IMPLEMENTATION-28.md](UX-IMPLEMENTATION-28.md).
   Inline cancellation remains planned. Longer chart periods,
   candles, accurate 24-hour metrics and complete history require coverage-aware
   public history/indexer support before their controls can be offered.
