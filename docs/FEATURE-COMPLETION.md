# Feature completion checklist

Baseline: integration branch `venue/api-scope-reasons` at `ee4536a`, plus
increments 31-32. This is the acceptance checklist for the scope in
[PRODUCT.md](PRODUCT.md), [UX.md](UX.md) and [ROADMAP.md](ROADMAP.md).
It does not replace those documents or quietly remove unfinished features.

## 1. Use one finish line

1. Keep the IDs below stable. Each sprint names the IDs it advances and the
   exact acceptance cases it closes. A sprint or PR count is not a completion
   measure; one row can need several focused PRs.
2. Mark a row **Implemented** only when every acceptance case has a real path,
   backend compatibility evidence, regression coverage, and recorded integration
   checks. A prototype, fake timer, recent-only substitute for full history, or
   unexplained empty state does not close it.
3. **Partial** means useful code exists but acceptance work remains.
   **Blocked** means the listed dependency prevents completion, not that all
   independent work must stop. **Planned** means the target still needs a path.
   No row below is claimed complete by this baseline.
4. Record evidence beside each row: PR/commit, runtime and API version, tests,
   browser/host, node source, and the observed result. Never use a green CI run
   as evidence of a live wallet test or successful independent hosting.
5. Feature complete means every in-scope row is Implemented. Launch also needs
   the release checks in section 4. A scope change needs an explicit product
   decision, recorded in the product document and here.

## 2. Product acceptance

| ID | Target and evidence already present | Remaining acceptance instructions | Baseline |
|---|---|---|---|
| FC-01 | Simple buy/sell: exact spend-first amounts, review, price guard, fees, replies and unknown-result recovery. Increment 30 replaces the simulated `/swap` page with real market selection. | Run connect, fund, buy, partial buy, sell and lost-reply recovery against the supported runtime. Show checked balances after known results. Keep a missing result unresolved without duplicate submission. | Partial: implementation exists; full integration evidence due |
| FC-02 | Iteration 115 checks the draft-replacement warning against the destination side and its edited options. Back preserves the draft and Use draft applies the reviewed conversion. Chosen-price trades and waiting-trade reads, increments 24-28. Reviewed inline cancellation in increment 31. Iteration 32 rechecks the reviewed trade before signing and submission when a partial fill is observed. Iteration 33 shows the original and filled base amounts for open orders with consistent gateway placement history. Iteration 34 requires a current book row to report waiting and gives saved receipts precedence across tabs. Saved stop requests, exact receipts, duplicate prevention and bounded read-only observations across reload in increment 32. Iteration 105 checks a known order ID in Simple against its finalized file and shows original, filled and remaining lots at that record. The lookup preserves saved stop requests and shares withdrawal evidence with Wallet History. Iteration 107 follows a selected order across reload in the same tab and lets its owner recheck the signed record after the order leaves the book. Iteration 109 checks earlier signed terms from Simple when the later record lacks them and keeps unobserved lifetime fills unknown. Iteration 118 moves a scoped order ID to another browser after explicit review. The destination checks the outcome separately. | Resolve lost cancellation receipts from verified evidence. Qualify portable lookup and follow trades through filled, expired or cancelled outcomes without Advanced. Preserve exact held amounts and distinguish node reports from chain-verified evidence. Record live wallet, browser and independent-IPFS checks. | Partial |
| FC-03 | Iteration 24 records the open K1 storage and backup assessment under #80. Iteration 13 removes the hosted Drive backup path. Reviewed device limits, local keys, direct setup recovery, removal receipts and encrypted backups, increments 3-11 and 26/29. | Complete renewal/limit changes, sponsor and legacy setup recovery, and portable recovery where supported. Exercise key-slot limits, lost replies, restored keys, expired access and two tabs. Never infer an old request failed from missing local data. | Partial; sponsor policy remains a dependency. Sprint 4 (`sprint-04-setup-one-screen`, awaiting review, code and tests only, no live evidence): one review screen with D7's limits for every market of the origin quote coin, empty list refused, no seed phrase, backup file offered, imported key's limits shown before storing |
| FC-04 | PRs #97 and #109 added wallet guidance, no-reload rediscovery and checks for a callable connection method. Iteration 5 exercises Nova discovery and refusal/retry through the shipping provider with a simulated mobile bridge. Merged PR #112 added a public market link and a local unsigned draft file. Two Chrome sessions verify restoring the market, side, amount and spending units before review. Iteration 7 checks an empty wallet, refusal and retry on the same draft with the shipping account provider and a simulated SubWallet bridge. Iteration 113 adds a copyable market link in mobile setup and checks private query removal on hosted and nested hash routes. Real wallet-browser handoff remains open. | Finish the Get a wallet path and supported mobile wallet/browser flows. Preserve the chosen market and entered amount through connection. Record the actual supported wallets, deep-link return behavior, rejection and reconnect cases. | Partial. Sprint 4 (awaiting review, tests only): a first-time setup takes 3 actions from the open connect sheet and 1 setup request in the wallet, and returns to the market it started from; no live wallet run yet |
| FC-05 | Exact Add funds suggestions, fee/remainder previews, minimum balances and deposit receipt recovery, increments 15-23. Iteration 72 opens the scoped funding form over the Simple trade with its exact shortfall, network fee, wallet remainder and recovery status. Iteration 73 checks the current spendable balance after receipt progress and opens a fresh trade review for the original budget. Iteration 74 restores the read-only tracker and budget after reload and checks the saved transfer reference and coin. | Finish setup/funding handoff and show separately when the chain received funds and when they became usable for trading. Establish the required trading-credit evidence. Test reload, another browser origin, pruned history and never-included sends without guessing success or enabling a duplicate. | Partial |
| FC-06 | Funds opens the send form with the receiving address, exact coin, spendable Max and separate History and bridge links. Public requests are saved before dispatch and reopen on this device with exact units, request numbers and direct reply status. History quotes the network fee for manual collection and shows the exact wallet shortfall. Closed collection windows stay unresolved. History distinguishes observed and indexed collections. The finalized network record identifies a direct wallet payment or payment to another exchange. | Resolve the saved request to its exact assigned withdrawal ID after a lost response. Qualify finalized wallet payout after reload and verify any trading-balance return separately. Qualify automatic claims and an explicit recovery path if the operator is absent. | Blocked on ROADMAP V8 or a verified public-log derivation |
| FC-07 | The inbound bridge shows the scoped trade coin and exact shortfall separately from the source amount. The wallet-free preview shows routes and fee estimates. Live sends report a source request, give a destination-wallet check and explain the separate Add funds step for incoming coins. Tests cover refusals, unconfirmed sends and unread fee balances. | Confirm source-to-destination asset mappings, source-network costs, approval/send review, arrival tracking and resumable recovery. Distinguish bridge arrival from trading readiness. Exercise each enabled network; a staged route must never report a completed transfer. | Partial; operator/runtime qualification required |
| FC-08 | Funds and Advanced show an exact exchange total per coin, its ready and held parts and a separate wallet line with Add. Source failures and unknown amounts leave that source unreadable. Wallet and exchange balances expire independently after one minute. Home, Funds, Max and the funded Simple review respond to the reading's age. Iteration 86 separates the native wallet total from unlocked funds. Home shows the full holding, and Add Max uses unlocked funds after fees and the minimum. | Qualify source age across live disconnects and reconnects, in-flight reconciliation and the wallet read with locked native coins. Add optional fiat estimates with source and age under A7-USD. Independent review remains open. | Partial |
| FC-09 | Iteration 16 verifies the published outcomes vector, decodes all five record types and checks individual fills against the supplied finalised snapshot root. The merge keeps revoked trades visible and requires a current revocation read. Recent gateway trades and orders show their unchecked status on screen and in CSV. Iteration 35 shows available UTC dates on five History tabs and includes source timestamps in all four existing exports. Iteration 36 explains source coverage on screen and in CSV and preserves exact transfer amounts. Iteration 37 exports gross proceeds, trading fees and net proceeds in each fill's received coin. Iteration 38 filters recent orders and trades by local day and includes the requested UTC bounds in the exports. Iteration 39 displays the time since the last successful gateway read and exports its UTC timestamp. Iteration 40 exports the executed base and quote amounts and both coin tickers for each gateway fill. Iteration 41 exports order IDs, recorded traded amounts and both coin tickers for recent orders. Iteration 42 gives each transfer tab independent loading and failure states and limits empty withdrawal results to the latest exchange list. Iteration 43 groups all five History destinations under Trades, Transfers and Waiting and preserves existing links. Iteration 44 tests deposit and withdrawal cache reconstruction after a rejected cursor with fixture-backed responses. Iteration 45 displays the configured indexer’s reported height gap after a network identity check. Iteration 46 validates indexed transfer dates and rebuilds lists containing inconsistent cached times. Iteration 47 preserves mapped decimal prices in order and trade CSV exports. Iteration 48 displays and exports the snapshot-index reference on identifiable withdrawal leaves. Iteration 49 displays the recorded decimal price in order and trade history. Iteration 50 sorts settlement deposits by exact ingress nonce and shows and exports their log references. Iteration 51 shows exact executed base amounts on the Trade History screen. Iteration 52 refreshes recent deposits every 30 seconds in active transfer views. Iteration 53 discloses omitted undated records in order and trade date ranges and their exports. Iteration 54 orders mixed transfer history newest first and keeps undated rows in source order. Iteration 55 shows and exports the earliest and latest dated records in the recent order and trade reads. Iteration 56 checks saved transfer records against the selected account and the indexer row format before reuse. Iteration 57 checks saved orders and trades against the selected account and rebuilds lists containing invalid records. Iteration 58 rejects repeated pagination cursors and preserves the last record cursor across an empty final page. Iteration 59 directs connected wallets without a trading key to This device for key-dependent lists and keeps deposits readable. Iteration 60 reads all asset deposit logs at one finalized block and includes that read block hash in History and CSV. Iteration 61 filters recent transfer rows by applied local dates and exports their UTC bounds with an undated-record disclosure. Iteration 62 retains gateway withdrawals for assets outside the market catalogue and rejects a partial read when asset details are missing. Iteration 63 shows each transfer list's last successful read and age, and includes the UTC read time in its CSV. Iteration 64 rebuilds indexed transfer caches whose resume point or row order conflicts with the saved records. Iteration 65 shows and exports exact resting prices and remaining sizes in Waiting. Iteration 66 lets a user check a recent collected send against a matching indexed collection event and see its date, height and optional transaction ID. Iteration 67 exports verified collection times and uses them for undated sends in sorting and date ranges. Iteration 68 loads indexed collected sends by funding wallet, merges exact recent overlaps and exports the pages read with their coverage. Iteration 69 follows remaining collection pages for an applied date range, supports stop and resume, and discloses completed source reads on screen and in CSV. Iteration 70 adds indexed funding-wallet deposits with event dates, exact units and on-demand finalized nonce checks for overlaps with recent funds. Iteration 71 reads the remaining deposit pages for a selected date range, resumes after pauses or errors and records range coverage in the CSV. Iteration 75 links deposits and collected sends to their finalized events on the configured venue chain. Iteration 76 exports indexed wallet trades by date, with per-side fees, exact sell proceeds and an explicit gap for historical base receipts. Iteration 83 exports one recorded outcome per wallet order in the selected dates and includes last-page index heights and lag in both exports. Iteration 85 displays these orders newest first, preserves exact units across local pages and shows the age of the completed index read. Iteration 87 displays dated indexed fills with wallet-specific receipts, exact sell proceeds, missing buy receipts and one entry per self-trade. Iteration 88 reconciles the recent exchange list with indexed wallet fills by trade ID, preserves withdrawn records and separates the two source downloads. Iteration 89 shows and exports exact buy proceeds from matching exchange receipts with per-row source attribution. Iteration 90 checks both dated lists for withdrawn snapshots and includes the outcome of the check in their CSVs. Iteration 91 exports the reconciled trade range with source-specific units and UTC read times. Iteration 92 reads the finalized operator commitment for a selected indexed trade. Iteration 93 exports dated orders from both sources with exact units, separate read times and conflict handling. Iteration 94 verifies the full trade file and each matching indexed fill against a fresh finalized operator record in the wallet and its two date-range exports. Iteration 95 uses that file to show exact historical buy proceeds and explains conflicting receipts on screen and in both exports. Iteration 96 preserves each checked trade result and its supporting finalized observation across the receipt and both downloads. Iteration 97 shows the last successful transfer index page, read age and height gap and exports the exact source values for deposits and collected sends. Iteration 98 rebuilds a selected wallet's fills directly from one finalized snapshot file and exports their exact terms and source, with an index comparison when coverage permits. Iteration 99 exports a source coverage row for completed transfer date ranges with zero matches and observed read times. Iteration 100 checks indexed past orders against one finalized outcomes file, compares partial-window facts and exports the result and its chain observation in both order downloads. Iteration 101 exports observed source coverage for completed empty order and trade ranges and distinguishes a failed or pending exchange read. Iteration 102 rebuilds orders from a chosen signed window and optional earlier terms, tracks exact observed fills, and exports source provenance with a qualified index comparison. Iteration 103 supplies exact per-order receipt amounts in all three order downloads when signed executions cover every traded lot. Iteration 104 discovers bounded pages of finalized operator records directly from both History lists and rechecks a chosen archive before use. Iteration 106 exports the observed scope of an empty recent order or trade read when the index is unavailable, including the tab filters and unknown full count. Iteration 108 extends dated recent-only reports to funds added and sends, with separate recent and unknown full counts. Iteration 110 exports completed index-only transfer coverage, with blank recent time and full count while the recent source is unavailable. Iteration 111 refreshes Wallet History outcome evidence before joining terms observed at a later finalized height and supports retry in both History and Simple. | Deploy and qualify the venue indexer on testnet. Confirm its order projection across windows, qualify recent and indexed trade reconciliation against the deployed sources, and demonstrate independent rebuilding, complete date-range export, coverage and age. Complete chain transfer qualification separately. | Partial. Full indexed history awaits the handler and testnet endpoint (Q3). |
| FC-10 | Recent-price chart and explicit bounded coverage, increment 27. Iteration 20 shows the first observed Advanced candle time and leaves blank marks between separated runs of reports. | Add longer ranges, candles and daily metrics using verified coverage from FC-09. Gaps or missing history must stay visible, not become flat prices or fabricated 24-hour changes. | Partial; depends on FC-09 |
| FC-11 | Markets supports search and local favourites. Iteration 17 adds Home with exact last prices, market selection, connected holdings and pending activity. Browser checks cover common navigation at 320, 768 and 1440px, keyboard entry to Simple Buy and phone navigation at 200% text. | Complete sorting, gainers/losers and sparklines using covered venue data. Daily statistics await X14 (#52). Qualify Home with a live wallet and venue. | Partial |
| FC-12 | Iteration 15 adds default Advanced review, a browser-local shortcut, full-size market estimates, and approval checks before signing and sending. Iteration 14 tests exact whole-lot sizing from the ready-to-trade balance, maker and taker fee estimates, decimal book clicks, and market search with shared favourites. Iteration 18 adds keyboard order entry, independent wide-screen Buy/Sell drafts, exact tick grouping from deeper snapshots, recent history/funds tabs and confirmed account-wide cancellation with the actual venue count. | Qualify time in force, Post only and expiry. Check reviewed and fast orders, depth and fill/cancel races with live wallets and the deployed venue. Complete history coverage under #64. | Partial |
| FC-13 | Real direct buying now replaces fake Swap success. Routed conversion is still a separate Phase C target. | Quote both supported legs and their fees, require explicit consent, and track each real outcome. Stop and explain partial completion or an unknown leg before any retry. Do not claim two orders are atomic or invent a `/swap` API. | Planned |
| FC-14 | Iteration 25 adds interim mainnet terms, privacy and risk documents, launch FAQs and the approved former ocex destination. The spot eligibility declaration gates live mainnet routes. Public documents and Help remain readable. Iteration 115 ties the wallet, draft and review instructions to the shared trading-view names and handoff label. Plain-language copy checks and some contextual help exist. Iteration 8 covers order and device setup notices. Iteration 9 covers bridge preview, wallet prompts and send outcomes. Tests cover exact partial trades in the notification panel and transfer notice status against History. Iteration 10 moved all 43 reported inline sentences into tested decks. CI now fails on a single reported sentence. Trading Accounts checks local restore and removal outcomes. Iteration 11 checks local backup files while the network connects, waits for the local wallet before restoring, and gives specific next steps for file, password and storage errors. Iteration 12 adds an isolated practice market with separate funds, four money tasks, refusals, partial trades and lost-reply checks. Iteration 20 adds local searchable help, separate paths for restoring keys and taking coins out, and a preview of the three support fields a user can copy. A nested static build works with external connections blocked. | Obtain counsel approval for #81 and qualify any required operator enforcement. Independently review help and run the beginner journey. Run adult usability sessions against the practice journey (#90). | Partial; practice mode merged in #118 |
| FC-15 | Iteration 29 rehearsed host loss in both directions, verified serving origins against one record, and isolated static references from venue availability. Iteration 24 scans browser artifacts and both dependency locks. Tagged qualification requires a clean scan. [Security review and open findings](SECURITY-REVIEW.md). Iteration 23 adds a privacy-limited mainnet error transport, service probes, a scoped status strip and a verified secondary RPC. Chrome rehearsed a maintenance build and direct recovery. [Operations procedure](../deploy/OPERATIONS.md). Iteration 22 adds two-build CID comparison, two offline recursive pins, served-byte checks and a rollback rehearsal. [Release operations](../deploy/README.md) documents EC2 and Cloudflare DNSLink. Iteration 21 binds the build, wallet and signed writes to the selected network and venue. CI exercises both profiles and rejects mixed mainnet settings. Iteration 13 enforces CSP in the nginx example and IPFS shell, verifies the packaged policy, and ships local fonts. Static IPFS packaging, hash routes, origin isolation, and selected independent archive-node recovery paths exist. | Qualify live alerts, 14-day retention, the secondary RPC and the maintenance drill with Operations (#79). Confirm X1/X2/X4 deployment values and qualify a live mainnet session. Verify the reviewed CID on EC2 and two independently operated isolated origins, record DNSLink convergence and rehearse live rollback (#78). Exercise direct live reads and supported node changes, identity mismatch, CORS/WebSocket restrictions and host loss. Document operator setup and available source choices. Verify recovery portability without copying keys or automatically replaying writes. | Partial |
| FC-16 | Iteration 19 (#73) adds a direct hosted and IPFS exit screen. It checks the finalized gate and ledger root, quotes each unpaid asset and confirms the matching finalized payment. Chrome exercised the published vector with trading offline and a simulated settlement node and wallet. | Run X9 against a halted testnet with the trading gateway unavailable. Record the real-wallet transaction, matching finalized event and balance, and finish independent review. | Partial, halted-testnet drill pending |
| FC-17 | Price alerts are a Phase C goal. | Implement local, opt-in alerts with clear tab-open limitations. Test permission denial, stale prices, market changes and duplicate suppression. Do not introduce a mandatory central push service. | Planned |

The existing roadmap treats card/on-ramp partners and help chat as product
decisions, not agreed features. Stop-limit/OCO depend on venue support (V4).
Record those decisions before expanding this checklist; do not advertise them
as supported. V5's quote-sized buy can replace the current exact IOC-based
implementation later, but is not a prerequisite for the existing Simple flow.

**Independent code review, 2026-12-11.** At 5f255d9 the review of #110
confirmed that FC-06 describes manual collection as a fallback and FC-12
distinguishes local form errors, untrusted diagnostics and informational
zero-fill or unknown outcomes. The review also found that FC-11 can miss
a saved pending send on Home (#61). Live payout and order qualification
remain open. See the Project 1 review in SPRINTS.md for the other checks.

**FC-11 follow-up, iteration 135.** The Home finding above passed independent code review. A saved pending send now suppresses the empty state and links to Send without guessing a match to a live amount. Live wallet qualification and covered market data remain outstanding.

## 3. Preserve decentralization in every row

- Users keep their keys. No recovery or convenience feature may upload a seed,
  private key or reusable signed request to a hosted account service.
- IPFS distributes the frontend and public archives. It does not itself run
  the matching engine, turn any serving node into a verifier, or make a gateway
  report a chain proof. Keep those roles explicit in operator documentation.
- History must remain independently rebuildable and verifiable. An indexer is
  a replaceable cache. No authoritative history may exist only in our database.
- Keep direct gateway/RPC connections and compatible independent hosting.
  Check network and venue identity. A matching identity does not prove a node
  is honest; distinguish node reports from independently verified evidence.
- Origin isolation is mandatory for wallet use. Public recovery-file import
  requires review and fresh checks. A new origin does not inherit keys, pending
  requests or cross-tab locks, and must not silently retry an uncertain write.
- Convenience cannot bypass a review, invent a price or promise funds arrived.
  Optional charts, fiat prices, analytics and alerts must not become trading or
  recovery dependencies.

## 4. Release qualification after feature implementation

Iteration 112 recorded local QUAL-2 evidence for order lookup and history downloads.
Chrome checked keyboard lookup and CSV download at 320 CSS px, file discovery on an
820 CSS px touch viewport, and 200% and 400% text on the two primary actions.
The full device, assistive-technology and performance gates below remain open.

Iteration 114 checked the waiting-order toggle and follow, use and forget controls.
At 320 CSS px, a keyboard user could forget a saved order after its live row
disappeared and continue from the waiting-trades toggle. The two saved-order
actions fit at 200% and 400% text. Physical-device qualification remains open.

Iteration 116 checked entry, Tab and Shift+Tab, Escape and focus return on
the shipping wallet dialog in the local Chrome fixture. The dialog kept keyboard
access while a wallet was pending and after the current setup action disappeared.
Physical wallet and screen-reader sessions remain open.

Iteration 117 checked the Funds and History names in Help and recovery under a
simulated rename. The saved-send link led to withdrawals, and an explicit refusal
showed a balance check. First-time user observations remain open.

Iteration 119 checked wallet setup at 320 CSS px with 100%, 200% and 400%
text and at 820 by 420 in landscape. Local Chrome checked 44 CSS px targets,
recheck and Close with a background notice. Real zoom and device checks remain open.

Iteration 120 checked refused buys and sells, editing without resubmitting,
and missing replies in rendered tests. Live and human checks remain open.

Iteration 121 checked Simple trade, the header wallet action and the open draft picker at 320 CSS px with 200% and 400% text in Chrome. Touch targets and real device checks remain open.

Iteration 122 checked transfer refusal guidance on return from the wallet and after reload. A failed lookup keeps the saved result unresolved. Broader refusal coverage remains open (#56).

Iteration 123 measured Simple trade controls and the open wallet draft at 320, 390 and 768 CSS px with simulated touch. Physical device checks remain open (#89).

Iteration 124 checked guidance after a refused device removal and recovery from a failed linked key lookup. Pending requests stay distinct. Broader refusal coverage remains open (#56).

Iteration 125 checked market search, the favourites filter and mobile tab focus at 320 CSS px with normal, double and quadruple text in Chrome. Physical device checks remain open (#89).

Iteration 126 checked direct exit refusal guidance, rechecking coins and a new dispute. No second submission occurred. Live qualification and the broader copy audit remain open.

Iteration 127 checked both motion settings for Simple trade and wallet setup in Chrome, including Escape and focus return. Loading indicators and physical devices need separate checks.

Iteration 128 checked failed deposits and withdrawals in History and notifications, including saved notices after reload. Unknown outcomes keep their own message. The wider copy audit remains open (#56).

Iteration 129 checked the shared loading indicator in Advanced at first render and after a motion preference change. Physical device and screen reader checks remain open (#89).

Iteration 130 checked missing and failed market lookups in the trading screen. Advanced order refusals and the broader copy audit remain open (#56).

Iteration 131 verified keyboard side selection and focus to and from the Simple amount in Chrome. Broader accessibility and performance qualification remains open (#89).

Iteration 132 verified the Advanced error callback for four confirmed refusals and an ambiguous reply. Broader copy review remains open (#56).

Iteration 133 checked the Simple side selector and its amount panel in Chrome. Actual screen reader and device qualification remains open (#89).

Iteration 134 checked Simple and Advanced refusal guidance and ambiguous write handling. Broader copy review remains open (#56).

Iteration 136 checked zero order price and amount corrections and exact step wording in the placement service. The wider copy audit remains open (#56).

Iteration 137 verified Simple retry editing and per-form guidance locally. Device and screen reader qualification remains open (#89).

Iteration 138 checked Add funds and Send to wallet input corrections locally, including malformed amounts before signing. The journey audit remains open (#56).

Iteration 139 checked Simple result touch targets at 320px and at 390px with double text. Device qualification remains open (#89).

Iteration 140 checked device setup guidance and exact limit correction locally. The wider copy audit remains open (#56).

Iteration 141 checked Simple review keyboard access and reflow at 320, 390 and 640 CSS pixels. Physical device evidence remains open (#89).

Iteration 142 checked missing device setup prerequisites and recovery of saved requests locally. Live wallet evidence remains open.

Iteration 143 checked device setup focus and touch targets locally. Physical qualification and multi-market recovery remain open.

Iteration 144 checked multi-market device recovery with a simulated lost response. Live recovery evidence remains open.

Iteration 145 checked wallet selection, retry and focus locally. Physical wallet evidence remains open.

Iteration 146 checked the distinction between returning to wallets and choosing a shared address. The wider language review remains open.

Iteration 147 checked keyboard selection and return from device key setup locally. Physical device evidence remains open.

Iteration 148 checked key names and backup guidance locally. Live onboarding remains open.

Iteration 149 checked recovery keyboard focus, validation and consent changes locally. Screen reader and physical device evidence remains open.

Iteration 150 checked recovery ownership and failure guidance locally. Live wallet evidence remains open.

Iteration 151 checked backup restoration focus, errors and control sizes in local Chrome. Physical testing remains open.

Iteration 152 checked restore password guidance and progress locally. The wider copy audit remains open.

Iteration 153 checked local backup export access and keyboard validation. Physical testing remains open.

Iteration 154 checked backup export feedback and a development key download in local Chrome. Wider copy review remains open.

Iteration 155 checked local key removal focus, cancellation and control sizes in local Chrome. Device qualification remains open.

Iteration 156 checked local key removal errors, progress and one success notice. Wider copy work remains open.

Iteration 157 checked exchange removal focus, fee descriptions and control classes with simulated data. Device qualification remains open.

Iteration 158 checked private fee errors and uncertain removal results with simulated providers. Wider copy work remains open.

Iteration 159 checked saved removal status descriptions, keyboard retry and request replacement with simulated data. Device qualification remains open.

Iteration 160 checked saved removal lookup and file errors with simulated providers. Wider copy review remains open.

Iteration 161 checked recovery file access in local Chrome at 320 CSS pixels. Physical device qualification remains open.

Iteration 162 checked recovery file downloads, changed public details and uncertain browser results. Wider copy review remains open.

Iteration 163 checked keyboard correction and touch targets for alternate removal nodes at 320 CSS pixels. Device and screen reader qualification remains open.

Iteration 164 checked link error guidance in saved transfer and key removal forms. The broader copy audit remains open.

Iteration 165 checked keyboard correction and touch targets for alternate transfer nodes at 320 CSS pixels. Device and screen reader qualification remains open.

Iteration 166 checked transfer downloads, changed public details and uncertain handoff outcomes. Wider copy review remains open.

Iteration 167 checked transfer file review, keyboard cancellation and touch targets at 320 CSS pixels. Device and screen reader qualification remains open.

Iteration 168 checked transfer import error privacy and explicit retry. Wider copy review remains open.

Iteration 169 checked keyboard focus after transfer file failures and retry. Device and screen reader qualification remains open.

Iteration 170 checked confirmed transfer guidance, status retry and context changes. Wider copy review remains open.

Iteration 171 checked transfer result touch targets and keyboard focus during retry. Device and screen reader qualification remains open.

Iteration 172 checked saved send guidance. Wider copy review remains open.

Iteration 173 checked saved send retry and History access. Device qualification remains open.

Iteration 174 checked transfer error guidance. Wider copy review remains open.

Iteration 175 checked transfer amount descriptions and touch targets. Device qualification remains open.

Iteration 176 checked shared amount and price guidance. Wider copy review remains open.

Iteration 177 checked Advanced price and amount access. Device qualification remains open.

Iteration 178 checked book price announcements. Wider copy review remains open.

Iteration 179 checked book row access. Device qualification remains open.

Iteration 180 checked Advanced shortcut guidance. Wider copy review remains open.

Iteration 181 checked order option access. Device qualification remains open.

Iteration 182 checked order duration guidance. Wider copy review remains open.

Iteration 183 checked Advanced sizing access. Device qualification remains open.

Iteration 184 checked small share guidance. Wider copy review remains open.

Iteration 185 checked Advanced fee access. Device qualification remains open.

Iteration 186 checked Advanced value labels. Wider copy review remains open.

Iteration 187 checked Advanced review access. Device qualification remains open.

Iteration 188 checked market cancellation guidance. Wider copy review remains open.

Iteration 189 checked market cancellation access. Device qualification remains open.

Iteration 190 checked bulk cancellation outcomes. Wider copy review remains open.

Iteration 191 checked account-wide cancellation access. Device qualification remains open.

Iteration 192 checked single cancellation outcomes. Wider copy review remains open.

Iteration 193 checked single cancellation access. Device qualification remains open.

Iteration 194 checked Advanced waiting order details. Wider copy review remains open.

Iteration 195 checked Advanced waiting list access. Device qualification remains open.

Iteration 196 checked Advanced recent trade read states. Wider copy review remains open.

Iteration 197 checked Advanced recent trade access. Device qualification remains open.

Iteration 198 checked Exact recent trade figures. Wider copy review remains open.

Iteration 199 checked Advanced order choice access. Device qualification remains open.

Iteration 200 checked Advanced order wording. Wider copy review remains open.

Iteration 201 checked Advanced field access. Device qualification remains open.

Iteration 202 checked Market summary wording and precision. Wider copy review remains open.

Iteration 203 checked Market bar access. Device qualification remains open.

Iteration 204 checked Markets search and wording. Wider copy review remains open.

Iteration 205 checked Markets list access. Device qualification remains open.

Iteration 206 checked Advanced chart recovery. Wider copy review remains open.

Iteration 207 checked Advanced chart access. Device qualification remains open.

Iteration 208 checked Device signing guidance. Wider copy review remains open.

Iteration 209 checked Unlock dialog access. Physical device qualification remains open.

Iteration 210 checked Wallet discovery guidance. Wider copy review remains open.

Iteration 211 checked Wallet choice access. Physical device qualification remains open.

Iteration 212 checked Test coin request outcomes. Wider copy review remains open.

Iteration 213 checked Test coin form access. Physical device qualification remains open.

Iteration 214 checked Test coin guidance and limits. Wider copy review remains open.

Iteration 215 checked Device key choice access. Device qualification remains open.

Iteration 216 checked Connection and outage guidance. Wider copy review remains open.

Iteration 217 checked Startup recovery access. Device qualification remains open.

Iteration 218 checked Bridge fee guidance. Wider copy review remains open.

Iteration 219 checked Bridge form access. Device qualification remains open.

Iteration 220 checked Bridge balance guidance and transfer scale. Wider copy review remains open.

Iteration 221 checked Bridge fee access. Device qualification remains open.

Iteration 222 checked EVM wallet balances. Live qualification remains open.

Iteration 223 checked bridge wallet prompts. Device qualification remains open.

Iteration 224 checked bridge balance guidance. Live qualification remains open.

Iteration 225 checked Add funds address copying. Device qualification remains open.

Iteration 226 checked transfer reference recovery. Device qualification remains open.

Iteration 227 checked saved transfer search access. Device qualification remains open.

Iteration 228 checked saved result guidance. Live qualification remains open.

Iteration 229 checked transfer progress announcements. Device qualification remains open.

Iteration 230 checked price feed recovery guidance. Device qualification remains open.

Iteration 231 checked transfer retry access. Device qualification remains open.

Iteration 232 checked Max fee recovery. The wider copy audit remains open.

Iteration 233 checked manual collection access. Device qualification remains open.

Iteration 234 checked collection error guidance. The wider copy audit remains open.

Iteration 235 checked saved funding touch targets. Device qualification remains open.

Iteration 236 checked contradictory faucet replies. Live delivery is unverified.

Iteration 237 checked Simple price controls. Device qualification remains open.

Iteration 238 checked Simple price recovery. Device qualification remains open.

Iteration 239 checked wallet draft access. Device qualification remains open.

Iteration 240 checked draft file recovery guidance. The wider copy audit remains open.

Iteration 241 checked order reference access. Physical device qualification remains open.

Iteration 242 checked saved order recovery. The wider copy audit remains open.

Iteration 243 checked order ID access. Device qualification remains open.

Iteration 244 checked past order recovery. The wider copy audit remains open.

Iteration 245 checked order lookup focus. Device qualification remains open.

Iteration 246 checked transfer record guidance. The wider copy audit remains open.

Iteration 247 checked transfer record access. Device qualification remains open.

Iteration 248 checked saved stop recovery. The wider copy audit remains open.

Iteration 249 checked saved stop access. Device qualification remains open.

Iteration 250 checked cancellation storage recovery. The wider copy audit remains open.

Iteration 251 checked stop review keyboard and touch access. Real device qualification remains open.

Iteration 252 checked stop refusal guidance. The wider copy audit remains open.

Iteration 253 checked waiting list navigation and draft warnings. Real device qualification remains open.

Iteration 254 checked single order cancellation recovery. The wider copy audit remains open.

Iteration 255 checked bulk cancellation outcomes. The wider copy audit remains open.

Iteration 256 checked bulk cancellation accessibility. Device qualification remains open.

Iteration 257 checked ambiguous order submissions and confirmed refusal guidance. Wider vocabulary audit remains open.

Iteration 258 checked saved trade recovery accessibility. Device qualification remains open.

Iteration 259 checked conflicting wallet send evidence and duplicate prevention. Wider copy audit remains open.

Iteration 260 checked saved stop keyboard focus. Device qualification remains open.

Iteration 261 checked conflicting cancellation evidence. The broader copy audit remains open.

Iteration 262 checked saved stop updates during unlock. Device qualification remains open.

Iteration 263 checked conflicting execution reports and blocked repeat orders after reopening with local responses. Live qualification remains open.

Iteration 264 checked saved trade read errors and keyboard recovery locally. Physical device and assistive technology checks remain open.

Iteration 265 checked conflicting history and open orders after reopening with local responses. Live qualification remains open.

Iteration 266 checked focus return on saved trade removal and History link sizing classes. Device qualification remains open.

Iteration 267 checked plain language in saved trade and stop actions. Human comprehension checks remain open.

Iteration 268 checked keyboard focus, duplicate activation and stale results during saved stop reads. Device qualification remains open.

Iteration 269 checked recovery server warnings, expiry and who pays for setup without Simple jargon exceptions. Journey review remains open.

1. Run the beginner tasks and pass criteria in UX section 8, including finding
   history and sending funds out. Record time, mistakes and requests for help.
   Automated copy checks alone do not establish CEX-level ease of use.
2. Check keyboard and screen-reader use, focus return, touch targets, contrast,
   zoom and narrow layouts across the supported browsers and wallets.
3. Run the complete journey and failure cases on the release runtime through
   hosted and independent IPFS origins. Include lost replies, paused trading,
   restart, node loss, pruned history and the operator-offline exit drill.
4. Record measurable performance budgets for the roadmap's launch phase, then
   meet them and complete the closed beta. Run preflight and IPFS artifact
   verification for the reviewed commit;
   keep the release CID, configuration and results with that release.

## 5. Next planning decisions

Superseded on 2026-11-18 by [SPRINTS.md](SPRINTS.md) and
[RELEASE-BACKLOG.md](RELEASE-BACKLOG.md), which follow the advice below: the
journey first, FC-09 on the critical path, and new recovery features frozen
until milestone M1. From 2026-11-28 planning is in the GitHub Project,
https://github.com/orgs/Mitrio-Exchange/projects/1. The earlier text is kept for its
reasoning.

The previous planning range was about 20-30 further PR-sized sprints for
features, followed by 4-6 for launch testing and fixes. It is an estimate, not
a calendar promise; dependency work and integration findings can change it.
Use the rows above to revise it as evidence accumulates.

Prioritize the full connect -> fund -> trade -> send to wallet -> recover
journey. Next, make FC-06's request identity/recovery design concrete against
V8, while advancing independently possible FC-02 recovery or FC-09 transfer
history work. Increment 32 saves stop requests and preserves unknown results
across reload; exact lost-receipt recovery still needs stronger evidence. V8 remains unresolved
in the inspected backend, including sponsor branch `07905b6`.
Record an evidenced dependency resolution before
implementing withdrawal-ID inference. Keep V1/D1 and FC-09 on the critical
path rather than postponing history until all UI polish is done.
