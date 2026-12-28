# The indexer the app reads

The frontend indexer client targets SubQuery at `INDEXER_URL`. This document
describes the proposed GraphQL entities and the queries the client sends.
Wallet History can read recent exchange records and indexed date ranges.

The indexer rebuilds from finalised chain events and the public archive files
those events commit to. The signed data must be independently reproducible.

---

## 1. Source events

The mainnet indexer that is live today (`orderbook-addons/subquery-indexer`)
indexes the retired `ocex` pallet. It gives the new app nothing until it has
handlers for the venue settlement pallet, and the venue pallet is not on
mainnet yet (open question Q2). The testnet indexer is the first one that
matters.

**Start block.** The venue pallet's arrival on mainnet is not fixed yet: the
earliest is the release after spec 393, staged on the testnet first, and the
venue team posts the block when it enacts. Start the mainnet indexer at the
first block whose metadata has the pallet (open question Q2).

From the venue settlement pallet (`VENUE_PALLET`, `VenueSettlement` on the
testnet). The September specification is the only written list here and the
pallet has grown since (disputes, revoked snapshots, device limits, deposits on
someone else's behalf, claims to another account, governance snapshots), so the
handler author works from the current pallet's event list, not this table:

| Event (current pallet name to confirm) | Becomes |
|---|---|
| account registered | `VenueAccount` |
| device key added, removed, limits set | `VenueDevice` |
| deposited (including deposits for another account and bridge arrivals, which have no extrinsic hash of their own) | `VenueDeposit` |
| withdrawal claimed (to self or to another account) | `VenueWithdrawal` |
| market configured | `VenueMarket` |
| snapshot accepted, governance snapshot accepted, snapshot revoked | `VenueSnapshot` |
| dispute opened, resolved | `VenueDispute` |
| halted, resumed | `VenueStatus` |
| each accepted snapshot's `outcomes.scale`, from the archive, checked against the summary's `outcomes_root` (`ARCHITECTURE.md` 3.2) | `VenueTrade`, `VenueOrder` |

A snapshot event does not carry the summary's fields: the handler reads
`Snapshots(id)` (or the call's arguments) for `last_block`, `order_log_hash`
and `outcomes_root`.

**The outcomes file** (venue ruling 79, in this repository since venue PR #33,
merged 2026-11-19; `src/venue/README.md`, "The venue at d36488f"):

| | |
|---|---|
| File | `snapshots/<id>/outcomes.scale` in the archive, next to that snapshot's `ledger.scale` (`VenueEndpoints.archive_url`, or an IPFS mirror) |
| Format | `SCALE(Vec<OutcomeRecord>)`, defined in the venue repository's `formats.md` section 10 |
| Root | `outcomes_root`, the last field of the snapshot summary: 198 bytes (four `u64`, three `H256`, a `u32`, a `u16`, `state_root`, `outcomes_root`), 247 bytes of signing preimage. `src/venue/codec.ts` `encodeSummary` and `decodeSummary` are its codec, replayed against `src/venue/fixtures/signing-vectors.json`. On chain it is `Snapshots(id).summary.outcomesRoot` as polkadot.js names it |
| Rule | Index a snapshot's file only when the root of its tree equals `Snapshots(id).summary.outcomes_root`. A file that does not match is never indexed; the snapshot is retried from another mirror. A revoked snapshot's rows are marked, not deleted |
| Test window | `src/venue/fixtures/outcomes-vectors.json` is the byte-for-byte venue vector from `d36488f`. It contains 24 records and two fills. |

Read the operator summary at a finalised block and retain the block where the
snapshot was accepted. Hash each complete SCALE record with BLAKE2b-256.
Hash each ordered pair of hashes, duplicating the last hash at an odd level.
An empty operator window has the zero root. A governance recovery has no
outcomes file. The handler retries a mismatched file from a different mirror.
A matching root establishes inclusion. The chain can subsequently revoke
the snapshot. [Venue formats, sections 3 and 10](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/docs/engine/formats.md)

The frontend verifier (`src/lib/indexer/outcomes.ts`) consumes the entire
file and returns the records only after the supplied chain root matches.
The trade merge requires an exact signed fill match, its snapshot and
acceptance block, and a fresh revocation check before it reports proof.
It keeps revoked rows and their mark. A cached row alone carries no proof.

Wallet Trade History can read the operator commitment for a selected indexed
fill. The adapter checks the configured genesis and venue, then reads the
snapshot and height at one finalized head. The stored summary ID and acceptance
height must match the indexed reference. The receipt shows the root and the
finalized observation for accepted and disputed windows, and identifies an
empty operator window. A revoked record marks dated rows and downloads while
its chain-scoped observation is cached. A failed lookup can be retried.
For an accepted, nonempty operator window, **Check trade file** reads the
archive directory from finalized venue storage and fetches
`snapshots/<id>/outcomes.scale`. The request omits credentials and referrer,
refuses redirects, and bounds the download to 8 MiB and 15 seconds. The
browser decodes the complete file and rebuilds its committed Merkle root.
After the download it reads the snapshot again. The commitment must agree
at the same finalized block or at a higher finalized height. A different
block at the same height, inconsistent status at the same block, or a failed
read leaves inclusion unresolved. A newly disputed or withdrawn snapshot
cannot confer inclusion. The receipt and both dated trade exports show each fill's
own result, including a match, mismatch, dispute or withdrawal. The height
and hash identify the finalized observation that supports that result. They
remain blank during pending or failed checks and for an index-only
withdrawal. A later index withdrawal clears evidence of an earlier match.
Each retry checks consistency with the last valid observation, including
the head read after a download. A new range read clears the file check.

On Wallet > History > Trades, enter the network record number to read that
snapshot directly with the selected funding wallet. The finalized record
supplies the acceptance block. The app checks it again after reading the file.
The list includes fills where that wallet was on either side within the chosen
dates. A self-trade appears once. The download includes both wallets, the
selected wallet and role, exact amounts and fees, network genesis, acceptance
block, finalized observation and outcomes root. The index can be offline or
unconfigured. A completed index read adds its UTC read time and last height.
Once that height reaches the acceptance block, the app can distinguish a
missing row from conflicting terms or an exact match. A known withdrawal hides
the rebuilt download and keeps the withdrawn status visible on indexed rows.
An empty result describes only this wallet, date range and file.

Only finalised blocks: `unfinalizedBlocks: false` in the project, so a reorg
never shows a deposit that did not happen.

Accounts are stored as hex public keys, not addresses. The gateway writes
addresses with the generic prefix (42) and Polkadex renders them with its own
(88); a text match between the two fails. The app sends the hex key.

The existing transfer, asset and staking handlers can stay.

---

## 2. Entities (schema.graphql)

Amounts are strings of the chain's integer units. Prices are the venue's raw
price (quote smallest units per lot) and quantities are lots; the app applies
the market's terms. Ids are stable so a re-index produces the same rows.

**Not yet confirmed by the indexer.** The GraphQL projection below still
needs a real handler response. The signed file format is published. Every record carries
the producing entry's `seq` and `ts_ms`. The five tags are Accepted, Resting,
Closed, Filled and Refused. A Filled record carries both accounts and order
ids, the market, maker side, price, lots, base and quote amounts, and both
fees. The fill ordinal counts only fills within that entry, starting at zero.
A duplicate trade id cannot identify a unique fill and is refused.

An accepted order's id is its entry sequence. Resting and Closed instead name
the affected order id. Aggregate order state needs the accepted terms, fills
and later effects, potentially across multiple windows. Refused identifies
the account, request kind and reason. A refused cancel or bulk cancel is
not an accepted order. The handler must agree how to project these records,
including partial fills and revocations, before the frontend enables indexed
past orders. The schema on the public indexer's default branch still lacks
the venue entities. [Indexer schema at e290c9f](https://github.com/Polkadex-Substrate/orderbook-addons/blob/e290c9f36c6dd9599250c2f032ff8ec53e0f32bb/subquery-indexer/schema.graphql)

```graphql
type VenueTrade @entity {
  id: ID!                    # "<seq>:<makerOrder>:<takerOrder>", the app's trade id
  seq: BigInt! @index        # order log position of the taker entry
  fill: Int!                 # position of this fill within that entry
  snapshotId: BigInt! @index
  blockNumber: BigInt! @index   # where it became visible on chain
  tsMs: BigInt! @index       # when it traded (the order log's time)
  market: String! @index     # the venue's market id text, e.g. "native_local:7"
  price: String!
  lots: String!
  quoteAmount: String!
  makerSide: String!         # "buy" | "sell"
  maker: String! @index      # hex public key
  makerOrder: BigInt!
  makerFee: String!          # in the asset the maker received
  taker: String! @index
  takerOrder: BigInt!
  takerFee: String!          # in the asset the taker received
  revoked: Boolean!          # the snapshot that reported it was revoked later (proposed, sprint 3)
}

type VenueOrder @entity {
  id: ID!                    # the order's id: the seq of the entry that accepted it
  snapshotId: BigInt! @index # the snapshot whose file reported this outcome
  account: String! @index    # hex public key of the main account
  market: String! @index
  side: String!              # "buy" | "sell"
  type: String!              # "limit" | "market"
  price: String              # raw, limit orders only
  lots: String!
  filledLots: String!
  outcome: String!           # "resting" | "filled" | "cancelled" | "closed" | "rejected", proposed aggregate states
  reason: String             # why it closed, when it did ("" is read as none)
  revoked: Boolean!          # as on VenueTrade (proposed, sprint 3)
  tsMs: BigInt! @index       # when the outcome happened (the order log's time)
}

type VenueDeposit @entity {
  id: ID!                    # "<blockNumber>-<eventIndex>"
  blockNumber: BigInt! @index
  timestamp: Date! @index
  extrinsicHash: String      # empty for bridge arrivals
  account: String! @index    # hex public key
  asset: String! @index      # "native" or "local:<id>", as the gateway writes it
  amount: String!
}

type VenueWithdrawal @entity {
  id: ID!                    # "<snapshotId>-<index>"
  snapshotId: BigInt! @index
  index: Int!
  blockNumber: BigInt! @index   # where it was claimed
  timestamp: Date! @index
  extrinsicHash: String
  account: String! @index       # whose withdrawal it was
  recipient: String!            # where it went
  asset: String! @index
  amount: String!
}

type VenueMarket @entity {
  id: ID!                    # the venue's market id text
  base: String!
  quote: String!
  blockNumber: BigInt!
}

type VenueSnapshot @entity {
  id: ID!                    # snapshot id
  blockNumber: BigInt! @index
  timestamp: Date! @index
  lastBlock: BigInt!
  orderLogHash: String!
  outcomesRoot: String!      # the summary's outcomes_root (ruling 79); the outcomes file is checked against it
  withdrawalCount: Int!
  revoked: Boolean!
}
```

Withdrawal requests and their returns to the balance happen off chain, so the
indexer cannot show them; the app shows in-flight withdrawals from the gateway.

---

## 3. Queries the app sends

Trades page by log position with GraphQL cursors, because one snapshot's fills
share a block and a block cursor would skip rows. Transfers page by block,
which is safe because each event has its own index.

**My trades** (both sides of the book):

```graphql
query MyTrades($account: String!, $after: Cursor, $first: Int!) {
  venueTrades(
    first: $first
    after: $after
    orderBy: [SEQ_ASC, FILL_ASC]
    filter: { or: [{ maker: { equalTo: $account } }, { taker: { equalTo: $account } }] }
  ) {
    nodes { id seq fill snapshotId blockNumber tsMs market price lots quoteAmount
            makerSide maker makerOrder makerFee taker takerOrder takerFee }
    pageInfo { hasNextPage endCursor }
  }
}
```

**Trade export for a date range.** The History page requests `TradeRange` for
the connected funding wallet. It sends both the maker/taker filter above and
`tsMs: { greaterThanOrEqualTo: $fromMs, lessThanOrEqualTo: $throughMs }`.
Both bounds are UTC millisecond strings of GraphQL type `BigFloat!` and are
inclusive. Each page returns the trade fields, including `revoked`, and the
same metadata as the health query. Each read checks the genesis and deployment
before sending the account and checks both again in the page response.

The download becomes available when the last page arrives. Reads pause after
20 pages and resume at the saved cursor. The file records the requested dates
and read time. It reports the source's view of revocations. The file has one
row per wallet side, with size and quote volume recorded once per trade ID.
Fees are in the smallest units of the coin received. Sell proceeds are the
reported quote amount less the wallet's fee. The proposed projection omits
the historical base amount. A buy can show gross and net in base-coin units
when a recent exchange receipt for the same wallet side supplies both. The
screen and CSV name the receipt as the source. The match checks trade ID,
time, market, coin IDs, executed base, quote amount, fee and net arithmetic.
New gateway records also carry the wallet role, original price per lot and lot
count. Consistent repeat receipts agree in smallest units.

After a successful trade file check, History can also use the matching
record's exact `base_amount` for the buy side. Gross is in base-coin units
at the smallest denomination. Net subtracts the fee of the wallet's side.
A self-trade keeps separate base and quote receipts. The screen and both
dated trade CSVs name the file and share the same values. A fee equal to
gross yields a known zero net. A fee greater than gross, or a different
gross in a validated exchange receipt, leaves both totals blank and names
the reason. A missing or incomplete exchange receipt alone cannot invalidate
a checked file. A fresh range read or a withdrawn record removes the file
as an amount source. A separately matched exchange receipt can still supply
its own figures. If the exchange has no record of the trade, the record is not
withdrawn and no check of it was made, the size comes from the lot size in the
current market list, and a note says so. Otherwise the totals remain unknown.
Whole coin amounts, the size and the price in the files use the same source.

The completed range also appears on the Trade History screen, newest trade
first. A shared timestamp is ordered by exact sequence and fill position. A
self-trade has one entry with both wallet receipts. The screen shows ten fills
per page. Paging through those fills makes no further account request. The
download still includes every wallet side in its original source order.

With a device trading key, the screen combines the selected wallet's recent
exchange fills with the completed index range. Equal trade IDs
(`seq:makerOrder:takerOrder`) use the index record and its wallet receipts.
A withdrawn record stays visible. The combined list uses the fill time for
ordering and labels the source of each row. An unsuccessful index read leaves
the recent trades available. Recent records that cannot be matched by ID and
time remain separately visible when the exchange returns them. A combined CSV includes every reconciled trade across the displayed
pages, newest first. The two source CSVs are also available. The combined
file retains both wallet receipts for a self-trade. Its size and quote sum
occur on one row. Raw indexed amounts and decimal exchange amounts have
separate columns. Each row includes source coverage, UTC bounds, both available
read times, the final index page heights and the withdrawal lookup outcome.
An empty successful source can contribute zero rows. A failed or loading source
cannot supply a combined download. A conflicting recent-only trade ID requires
checking the recent CSV. That file retains rows with unusable IDs. The combined
file discloses the omission. Signing evidence requires an independently
anchored outcomes file and current revocations.

**My past orders:** `venueOrders` filtered by `account`, ordered by
`[SNAPSHOT_ID_ASC, ID_ASC]`, with the same cursor paging. An order can appear in more
than one snapshot's file as it changes; the newest row wins. Orders page by
snapshot, not by time: a newly indexed row always belongs to a later snapshot
than every row already read, so it always comes after the cursor, while a row
sharing the cursor's time could sort before it and be skipped.

**Recent-only empty ranges.** Save recent read details is available in Order
History and Trade History when the dated exchange read succeeded, the tab has
zero matching rows, and the index is unset or its range read failed. The file
records both requested UTC bounds, wallet and genesis, the exchange read time
and the earliest and latest observed records when available. The recent count
is zero. The full count and index fields stay blank. The coverage text names
the missing source, undated omissions and the tab's exclusions. A later
successful index read supplies its own coverage. Pending, failed and untimed
recent reads cannot supply a recent-only download.

**Check past order in Simple.** The OrderRecord query verifies the deployment
and genesis before sending the funding wallet, pair and exact order ID. It reads
at most two revisions by descending snapshot ID, checks identity and immutable
terms, and uses the newest record. Under the same deployment a repeated check
in the open panel rejects a lower height, an older snapshot or a missing order
that the index had already returned. Each result shows the index height and lag.

The app checks the selected snapshot's archive against its finalized root,
rechecks the finalized record and compares the order terms and outcome. A
withdrawal learned by Simple or Wallet History removes the receipt. The lots
refer to that file's point in time. The open waiting list supplies current
held funds. A signed order closure cannot identify the particular stop request
that caused it. The deployed GraphQL filter and venue runtime still need
qualification together.

In Simple, Follow order saves a single order ID for the funding wallet and
pair in the current tab. The key includes the genesis, pallet, venue and
canonical funding account. Reopening the panel or reloading the tab restores
the ID. Checking the index is an explicit action. The app stores no signature,
balance, order terms or outcome in that reference. Forget order also clears a
damaged reference and preserves unrelated manual checks and stop requests.

A Simple lookup that finds an outcome without its original order terms also
offers **Read earlier order terms**. The entered record must precede the
outcome. Together the files must tie the order to the funding account and pair.
Their finalized observations must be compatible. Simple rechecks the closing
file once if the terms were observed at a newer finalized head. A stale or
withdrawn result cannot supply the outcome. Known fills, lifetime lots traded
and receipts have separate evidence requirements. The two file identities
stay visible, and editing the earlier record clears the previous result.

**Order export for a date range.** `OrderRange` adds the same inclusive UTC
millisecond filter as `TradeRange` to the account filter and uses the past-order
cursor order above. The client verifies genesis and deployment before sending
the account, then verifies them again on each data page. The download opens
after the last page. Each order appears once, with its latest outcome in the
requested range (outcome time, then snapshot ID). An exact repeat is harmless.
Conflicting terms across revisions or different facts for one order in one
snapshot require a new read. Market orders have no limit price. Size and traded
lots remain exact. Index rows alone leave receipt amounts blank. Checking a
matching finalized file supplies the received coin, fee, gross and net when
every executed lot is accounted for. Buy proceeds use the signed base amount.
Sell proceeds use the signed quote amount. Each order pays its own maker or
taker fee. An invalid execution with zero lots, zero units on either side,
or a fee above that leg's proceeds leaves the receipt unknown. Reading a
withdrawal clears previously checked indexed receipt amounts.

The independently reconstructed order uses the same receipt calculation. Two
checked windows can contribute when their observed executions cover the full
traded size. A closed order with missing executions can have a known filled
size and unknown proceeds. A checked unfilled order with signed terms and an
outcome can have a known zero fee, gross and net in its received coin.

Order History uses the same completed range for the on-screen list. Each page
shows up to ten orders, newest first. Changing pages reads from the completed
result. A download includes every order in that range. The last-read time
and age reflect when the app received the index response.

The combined order download follows a completed read from both sources. It
retains one record per venue order ID, using the latest indexed outcome for
shared IDs. Index fields describe lots. Exchange fields give requested and
traded amounts in the named coins. Each row records its source, both read
times when known, the requested UTC dates, index lag and withdrawn-record
coverage. Exchange records without a venue ID or date are excluded with a
coverage note. The recent CSV keeps the exchange rows that can be displayed.
Conflicting shared terms or incompatible exchange-only repeats leave the
separate source files available. A wallet with no device trading key can
still download its indexed orders.

**Check order file** reads the finalized operator record by snapshot ID,
downloads the complete outcomes file, verifies its root and rereads the
finalized record with the discovered acceptance height. Order History and both
order CSVs carry the result with the acceptance height, finalized height and
hash, and file root. A failed or pending retry clears earlier proof. A
withdrawal learned from the index preserves the row and removes any superseded
anchor. The signed observation and its height remain available when the
finalized chain read itself reports a dispute or withdrawal.

For a full match, the window must identify the original order by its accepted
entry sequence. The wallet compares owner, market, side, order type, price,
original lots, total traded lots, final outcome and its UTC time. It sums fills
for both sides by order ID using exact integers. A resting effect records the
remaining lots, and later fills reduce them. A closed effect can precede its
last fill within the same entry. Filled and Cancelled map to their specific
aggregate states. Other close reasons use Closed and the exact signed reason.
An omitted reason is accepted for Filled and Cancelled because their aggregate
states convey the reason.

A window without the original acceptance may still disprove a claimed outcome,
time, wallet, side, market or quantity. When the known facts agree, the user is
told that an earlier file is needed for the terms. A matching refused order
reports only the refusal. Refused cancels and bulk cancels do not create past
orders. The proposed aggregate mapping still requires a real handler response.

**Find network records** in Order History and Trade History reads the venue's
`SnapshotNonce` at a finalized block. Starting at that ID, it checks at most
eight `Snapshots` entries down to ID 1 at that same head. **Find older records**
starts immediately below the last ID that was scanned. The range, height and
block hash describe each individual page. An empty counter, an empty range
and a failed read have different results. A retry repeats the failed range.
IDs and boundaries stay exact through the full u64 range.

Missing and governance entries have no operator file to select. A dispute,
withdrawal or empty outcomes root makes an operator file unavailable. The
list uses no wallet address or index. Opening a choice checks the operator
record again, validates the archive root and rechecks finalized state before
showing wallet data. A later change to status or conflicting proof updates
the existing wallet result. Finding a record alone cannot establish that a
wallet traded, nor establish complete date-range coverage.

In Order History, **Read orders from this record** checks the full operator
file directly against the finalized venue record before and after download.
The order projection tracks both sides of each fill by order ID. An accepted
order names its owner. A fill can identify an owner, side and market even when
the original terms predate the file. A refused order supplies its own wallet
and reason. A refused cancellation or an unattributed close alone supplies
no wallet order. The date filter applies to the latest effect on each order
in the selected file.

**Read earlier order terms** can supply ownership, original size and price.
The source must have an earlier ID and an acceptance block no later than the
selected record. Both files need accepted observations. Equal finalized
heights and hashes must agree. Known earlier executions count toward the
minimum filled quantity. An inverted or overlapping execution range or an
impossible remaining size excludes the conflicting reconstruction. A signed
full close or exact remaining quantity can establish the lifetime fill with
the original size. Otherwise the lifetime field stays blank when a gap could
contain other executions. The receipt distinguishes the fills actually seen
from the lifetime total. A withdrawn earlier file loses its attribution; a
withdrawn primary file retains the withdrawal notice and loses its export.

When the terms were read at a newer finalized height, Wallet History rechecks
the outcome against the network and verifies its file again. Wallet rows and
their download wait for that confirmation. **Check the outcome file once more** in
Wallet History or Simple retries a still-older outcome with the selected terms.
Choosing a record from discovery fills in its number. Editing either selected
number clears the results that depended on that selection.

The independent CSV includes the wallet, chain genesis, dates, source record,
root and finalized observation, and the terms source where used. An index
comparison needs a completed date range covering the acceptance block.
Unavailable, behind, missing, matching, conflicting and different-snapshot
results stay distinct. A fresh range read clears earlier file evidence.

When a completed order or trade range has zero indexed records, Wallet
History can save a coverage CSV. The row names the wallet, network, UTC
bounds, final page observation time, processed and target heights and
their difference. The timestamp belongs to the data page itself. A cache
update or a later withdrawal lookup does not advance it.

If the recent exchange read also returned no dated matches, the report
includes its read time, available earliest and latest observed record times,
and the recent-window and undated-record disclosures. If only the index
was available, the report says so and leaves exchange times blank. A failed
exchange read retains its failure disclosure. An index failure, incomplete
read or legacy page lacking a source or timestamp cannot produce this
report. When there are dated matches, the ordinary row downloads remain
available.

Both range exports include the final data page's processed height, target and
reported gap. These readings describe that page. The index can advance between
pages, and the selected dates need not cover the order's entire lifetime.

For each completed, nonempty order or trade date range, History reads
`venueSnapshots` with the `revoked: { equalTo: true }` filter and
`[ID_ASC]` order. Each page includes `_metadata`. The genesis and deployment
must match the final account page. The processed height must cover that page
and remain constant across the withdrawal lookup so pagination cannot skip
a newly withdrawn record behind its cursor. Duplicate IDs, repeated cursors,
a failed page or exhausting the page budget leave the check incomplete.

A withdrawal reported by an account row or by a complete lookup applies to
other rows from the same snapshot. While cached, these marks are shared across
date ranges for the same index URL, genesis and deployment. A failed lookup
discards its partial list. History and its dated CSV retain the account records,
keep known marks and disclose the gap. This lookup does not establish inclusion
in the signed outcomes file.

**My transfers:** `venueDeposits` and `venueWithdrawals` filtered by `account`,
ordered by `[BLOCK_NUMBER_ASC, ID_ASC]`, with the same cursor paging. History
reads the same connections as `NewestDeposits` and `NewestWithdrawals`, ordered
by `[BLOCK_NUMBER_DESC, ID_DESC]`, so that the newest rows load first. While the
index is more than 5 blocks behind its target, History does not call the list
complete and offers no file with zero matches.

Both transfer tabs report the time this browser received the first page, which
holds the newest rows, and the gap between that page's processed and target
heights. The CSV
includes those heights as exact decimal strings, their gap and the index read
time in UTC. A failed next page retains the earlier observation and the
partial-read message. Clearing
dates keeps the source details visible. Changing wallets or detecting a
deployment change clears the old observation from the view. A cached page
without metadata shows unknown coverage and exports blank index cells. The
existing recent-source UTC column still applies only to rows read there.

When a selected date range has zero matching transfers, **Save details for
these dates** downloads a single coverage row. It identifies the transfer
list, selected wallet and network genesis. It carries the inclusive UTC
bounds, matching count, recent and index read times, last processed and target
heights, and exact gap. Undated records excluded from the range are disclosed.
The report requires a successful recent list and a completed index traversal,
including resolved overlaps and known read times. Nonempty ranges use the
existing row export. Clearing dates removes the range report.

**Save recent read details** is available on either transfer tab after a
successful timestamped recent read with zero dated matches, if no index is
configured or the attempted index read failed. The CSV identifies the recent
list, wallet, genesis, selected dates, read time and observed date bounds.
Undated records are disclosed. The full count and index fields stay blank,
including when earlier index pages remain on screen. A successful complete
retry uses the completed range report or the matching row export.

**Save index read details** records zero dated index matches after a complete
transfer-page read when the recent list is unavailable. It works for collected
sends even without a trading key. The report carries the observation of the first page, which holds the newest rows,
including the exact heights and gap, and leaves recent read time and full
count blank. A pending or failed index request withholds the report. An index
retry paused for connectivity resumes on reconnect. A first recent request
paused offline is still pending. An earlier successful recent read retains
its original timestamp when a background refresh waits.

In Funds added, the funding wallet can read deposit pages even if the recent
log is empty or unavailable. Each page checks genesis and deployment before
and after the account query. Dates, event IDs, optional transaction IDs and
smallest-unit amounts are available for the loaded rows. A deposit event
establishes network receipt. The recent log supplies the trading-credit status.

The indexer gives a deposit's block and event index. To reconcile a possible
overlap with the recent log, the user can ask the venue RPC for that finalized
event. The client checks the historical pallet, venue, timestamp, event,
account, asset, amount and any transaction hash, then reads the event's u64
ingress nonce. Equal amounts alone cannot identify an overlap. Until a match
can be resolved, the recent row stays visible and the possible duplicate is
withheld from the list and CSV. An RPC failure can be retried.

With dates applied, one action reads the remaining deposit pages. The shared
reader stops after 20 pages, on a failed page, or when the user stops it or
changes the range. A later read resumes at the saved cursor. The CSV uses
the selected local dates and retains the event timestamps in UTC. It can
report that all pages from this source were read once the final page has
arrived and any potential duplicates have been resolved. These checks
have been exercised with contract fixtures.

In Sends to wallet, a funding wallet can load collection records one page at a
time. Each page checks the source genesis before sending the account and again
in the page response. The client validates ownership, row order and cursor
progress. A failed next page leaves the previous pages visible and retriable.
A leaf joins a recent send only when its reference, coin and exact smallest-unit
amount agree. Repeated or conflicting references are disclosed. For a coin
without known decimals, the row and CSV retain the raw units. Indexed collection
rows never carry the gateway list's read time unless they also match a recent
row. Date filters and CSV use the pages loaded so far. With dates applied, the
user can follow all remaining pages in batches of 20 and stop or resume the
read. Completion applies to pages returned by this source. The source reports
its deployment in preflight and page metadata. If it changes during traversal,
the old pages are withheld and the next read restarts from the first page. A
source can consistently omit the optional deployment name. The venue handler
still needs live qualification.

**Network record links.** Each indexed deposit and collection links to a
read-only page on the same app. Its URL holds the genesis, venue, pallet, kind,
block number and public record ID. The page checks the configured chain and
historical venue, resolves the finalized block, and reads its events through
the configured RPC. A deposit ID selects the event position. A withdrawal ID
selects the unique WithdrawalClaimed event for that snapshot and leaf. The
page displays the chain's exact units, account, UTC time, transfer reference
and transaction hash when one exists. Historical RPC data is required. The
pallet definitions are in the [pinned venue source](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f/pallets/venue-settlement/src/lib.rs#L1135).

**One collected withdrawal.** In Sends to wallet, a user can check a collected
row by its account, snapshot and leaf index. The client checks the genesis in
a health read before sending account details. The second query reads the
network metadata and at most one withdrawal in the same response. It uses
`account: String!`, `snapshotId: BigFloat!` and `index: Int!` as equality
filters. The returned network, account, snapshot, index, asset and amount in
smallest units must match. A matching result supplies the collection time,
block number and optional transaction hash. An empty response describes that
lookup only. This contract still needs verification against the venue handlers.

**A market's trades:** `venueTrades` filtered by `market` and
`tsMs: { greaterThanOrEqualTo: $fromMs }`, ordered by `[SEQ_ASC, FILL_ASC]`. `$fromMs` is declared `BigFloat!`: SubQuery stores a `BigInt` field as Postgres `numeric`, which PostGraphile exposes as `BigFloat`, so a `BigInt!` variable fails validation.

**Health:** `_metadata { lastProcessedHeight targetHeight genesisHash deployments }`, which
the app uses to say "History is up to date" or "History is catching up".
`genesisHash` and `deployments` are SubQuery's own fields (added in sprint 3).
The app compares `genesisHash` with `VENUE_GENESIS_HASH` and stores and shows
nothing from an indexer of another chain, or from one that leaves it null,
because the same hex key is the same account on every chain. `deployments`
(start height to deployment id) is kept beside each cached list; when it
changes, the indexer was rebuilt or redeployed and the list is read again from
the start. A stored cursor the indexer refuses is also read once from the start.

`revoked` on `VenueTrade` and `VenueOrder` is a proposal of this contract
(sprint 3): when a snapshot is revoked, the handler sets it on that snapshot's
rows instead of deleting them, so the app can keep showing them as not proven.

The query service is public and has no rate limit of its own; put it behind the
same proxy limits as the gateway.

---

## 4. Standing one up for the testnet

1. On the testnet host, beside the node (`ws://127.0.0.1:9944`).
2. Add the venue handlers to `orderbook-addons/subquery-indexer` (or a new
   project beside it), with the chain's genesis hash and the block the venue
   pallet was added as the start block.
3. Serve the query service over HTTPS with CORS open to the app's origin (or
   any origin, as the gateway does).
4. Put the URL in the app's `.env` as `INDEXER_URL`.

Until there is a testnet indexer, leave `INDEXER_URL` empty. History then shows
the gateway's recent window and says so.

---

## 5. What the app's client holds the indexer to (sprint 3)

`src/lib/indexer` reads the queries above and checks every row before it is
used. These details are fixed by the implementation; an indexer that differs
is refused, not worked around.

| | |
|---|---|
| Transport | One HTTPS `POST` of `{ query, variables }` per page, `Content-Type: application/json`. A non-2xx status, a reply that is not JSON, an `errors` list (even beside partial `data`) or a missing `data` is a failure, classified as http, malformed or graphql |
| `BigInt` fields | JSON strings of decimal digits (`"4810"`), as PostGraphile writes them. A number, a sign, a leading zero or an exponent is malformed. `tsMs` must be a safe integer of milliseconds |
| `Int` fields | JSON numbers (`fill`, `index`) |
| `Date` fields | ISO 8601. SubQuery stores `Date` as Postgres `timestamp` without time zone, written in UTC, so a reply usually has no zone (`2026-11-18T09:54:00.000`): the app reads it as UTC, never in the browser's local zone. A value with a zone (`Z` or an offset) is read with it. Anything else is malformed |
| Accounts | `maker`, `taker`, `account` and `recipient` are 32-byte hex keys, lowercase or not. An SS58 address there is malformed |
| Ids | `VenueTrade.id` must equal `<seq>:<makerOrder>:<takerOrder>`, `VenueDeposit.id` `<blockNumber>-<eventIndex>`, `VenueWithdrawal.id` `<snapshotId>-<index>` |
| Outcomes | `VenueOrder.outcome` is one of `resting`, `filled`, `cancelled`, `closed`, `rejected` (the proposed aggregate states); a limit order has a `price` |
| Rows | Every row of "my" lists belongs to the account asked for (maker or taker for trades). Rows arrive in the stated order, after the cursor the app resumes from: trades strictly by `(seq, fill)`, orders by `snapshotId`, transfers by `blockNumber` (falling in the two `Newest` queries) |
| Paging | `first` is 100 (at most 500); a refresh reads at most 20 pages and resumes from its cursor next time. `hasNextPage: true` needs an `endCursor`; each nonempty account-history page must supply a cursor distinct from the starting cursor and all previous page cursors in that read. An empty final page keeps the previous cursor |
| A bad page | Refused whole, with the field that failed. The list's cursor stays before it, so the app never skips past a row it could not read |

**The fixtures are hand-written from this contract, not recorded from a live
indexer.** `src/lib/indexer/fixtures/*.json` are one reply per query, written
from sections 2 and 3, because there is no testnet indexer yet (question Q3).
`contract.test.ts` checks that each fixture row has exactly the fields of its
entity in section 2. When a testnet indexer runs, record its replies over them.
The trade and order GraphQL projections still require the handler's real
responses. The signed outcomes fixture is separate and comes directly from
the venue. [Official outcome vector](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/docs/outcomes-vectors.json)
