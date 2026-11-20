# Polkadex Orderbook

## Order Matching Engine Whitepaper

**Deterministic matching, independent verification, and chain settlement**

Version 1.0 | 6 November 2026 | Implementation review draft

Backend reviewed: `Mitrio-Exchange/mitra-venue`, commit
`738a2c50efc49c2319563958bbf38217831754b8`.
Frontend context: increment 14, based on merged PR #13 (`679a78f`).

This paper describes the inspected source code, not a certification of a live
deployment. It distinguishes implemented mechanisms, deployment assumptions,
and proposed work. Backend tests were inspected but not executed for this
paper. No throughput, latency, security-audit or production-readiness claim is
made. References [S1]-[S14] identify the primary implementation evidence.

## 1. Executive summary

The Polkadex Orderbook uses an off-chain engine to match buyers and sellers.
It records the inputs in order, calculates trades using fixed rules, and lets
other computers repeat the calculation. Verifiers submit signatures over
matching state summaries to the settlement chain. The chain accepts a summary
when the configured signature threshold is met.

In plain language: one service writes the trade queue; other computers check
the work; the chain records approved results and controls payouts. A fast
trade reply and a settled withdrawal are different steps.

The core applies price priority, then priority by log sequence. Arithmetic
uses integers in each asset's smallest units. Order validation, fill planning,
and balance updates are separate phases. This makes a result reproducible
from the same ordered inputs. [S1, S2]

Decentralization must be assessed by function. The inspected architecture
supports independent replay, verifier participation, chain-enforced settlement,
and independently hosted frontends. It still uses a single active sequencer
for each venue's canonical order log. It does not provide a peer-to-peer
consensus protocol for choosing every incoming order's position. [S3-S5]

IPFS can distribute the frontend and mirror historical engine data. It does
not execute the matching engine, open a live trading connection, or make an
operator set independent. Validators can host a frontend, run a verifier,
maintain an archive mirror, and operate a chain node as separate roles.

The product goal is a simple trading experience while retaining these checks.
The interface should say what a trade did, what funds are ready to trade,
and what remains uncertain. Ease of use must not depend on a central account
server, custody service, or hidden automatic resubmission.

## 2. System roles and trust boundaries

The system separates order processing from verification and settlement.

| Role | Responsibility | Boundary |
|---|---|---|
| Browser and wallet | Prepare requests; hold user keys; show outcomes | A host can serve harmful code; verify the intended release and origin |
| Gateway | Authenticate reads; check and route signed writes; stream current state | A live reply is a service report, not a chain-finality proof |
| Sequencer | Choose log order; append entries; apply the core; propose snapshots | One canonical writer can delay or exclude incoming requests |
| Matching core | Deterministically update books and the ledger | Correctness depends on rules, implementation and valid inputs |
| Verifier | Replay the log; compare chain ingress; sign reproduced snapshots | Independence requires separate control and an independent chain view |
| Settlement pallet | Check signatures and thresholds; control claims and recovery | Runtime rules, governance, chain finality and signer assumptions apply |
| Archive and mirrors | Retain replay data and state images | Availability and completeness must be checked, not inferred from a CID |

The core has no network, clock or random-number input. Its state transition
has the form `apply(state, entry) -> (state, effects)`. The entry supplies
sequence and timestamp information. Ordered collections and canonical
encodings avoid machine-dependent iteration order in state commitments. [S1]

The sequencer follows finalized chain events, writes them into the log, and
uses the same core as verifiers. Its chain client and archive worker perform
network work outside the shared state lock. This design limits the ability
of a slow external service to block unrelated work; it is not a latency
guarantee. [S3]

A verifier must obtain chain information independently of the sequencer.
Pointing every verifier at one operator-controlled RPC creates a shared trust
and availability dependency. Separate machines alone do not establish
independent ownership or failure domains. [S4, S12]

## 3. Orders, prices and exact arithmetic

A market identifies a base asset and a quote asset. Quantity is expressed in
base smallest units. A lot is the allowed quantity step. A price is quote
smallest units **per lot**, not automatically quote units per whole base coin.
Confusing these units can create materially wrong orders. [S2, S8]

For quantity `q`, base lot size `L`, and wire price `p`:

- `lots = q / L`, with `q > 0` and `q mod L = 0`.
- `quote amount = p * lots`.
- `base amount = L * lots`.

The price must be positive and align to the market's tick. Limit-order
notional is checked against the configured minimum. Asset quantities,
prices and intermediate amounts use checked integer arithmetic; they are
not binary floating-point trading values. API amount fields are decimal
strings. Browser code must preserve that precision until display formatting.

The order book uses ordered maps. Asks sort by ascending price and then
ascending log sequence. Bids sort by descending price and then ascending
log sequence. Matching therefore chooses the best available price first,
then the earliest logged order at that price. Trades execute at the resting
order's price. An order's identity is the sequence of its creating entry.
[S2, S13]

This is price-time priority where time means log order. It is not proof of
which trader clicked first, whose packet reached another node first, or
whether the sequencer delayed a request before recording it. Replaying the
book can check compliance with the recorded order, not reconstruct unrecorded
network arrival times.

The backend market-order request carries a base quantity. It does not expose
a native quote-budget buy in this request type. The frontend's Simple buy
therefore computes a quantity and submits a price-capped limit IOC using
current market information. The estimate can change before execution.

## 4. Matching and order lifecycle

The matching path is divided into admission, planning and application. [S2]

**Admission.** The engine checks the request signature, registered trading key,
nonce, venue state, market state, expiry, lot/tick rules and available funds.
Scoped keys also face market permissions, block-based expiry and configured
notional limits. Limits must be read from the deployed configuration rather
than assumed by the UI.

**Planning.** The engine walks the opposite book without applying fills. It
computes quantities, credits, fees, remaining quantity and required reserves.
It checks arithmetic and aggregate credits before committing the plan. A
buy is limited by its reserved quote budget as well as its requested quantity.

**Application.** The engine updates the accepted trading nonce, reserves funds,
applies fills and self-trade cancellations, returns unused funds, and either
rests or closes the remainder. A refused request does not consume a trading
nonce as an accepted order would. A refusal can still be a logged event.

| Instruction | Implemented behavior |
|---|---|
| Limit GTC | Match at acceptable prices; place an eligible remainder on the book |
| Limit IOC | Match immediately within the limit; close any remainder |
| Limit FOK | Apply the planned trade only if the whole quantity can be filled |
| Post-only | Refuse an order that would cross; do not silently reprice it |
| Market | Use IOC behavior without a limit price; quantity remains base-denominated |
| Cancel | Remove an authorized resting order and release its reservation |
| Expiry | Reject already-expired arrivals; process resting expiry through logged ticks |

Self-trade handling compares the main accounts, not just device keys. When
the incoming order meets a resting order of the same main account, the plan
cancels that resting order and continues. This is not a self-fill. An
unfillable FOK rejects the whole plan, including its proposed self-trade
cancellations. Post-only crossing is checked before that matching walk.

There are two distinct refusal locations. Gateway admission can reject a
request before it enters the log. A request admitted to the log can then be
refused by core trading rules. Client copy and recovery logic must preserve
the distinction. A transport error alone proves neither refusal nor success.
[S3, S7]

## 5. Ledger, reservations and fees

The ledger keeps `free` and `reserved` balances for each account and asset.
Free funds are available to spend. Reserved funds back waiting orders. A
limit buy reserves its limit price times its lot count in quote; a sell
reserves base quantity. A market buy initially reserves available quote and
returns what the match does not spend. [S1, S2]

Every fill credits the buyer in base and the seller in quote, less each
party's applicable fee. Maker and taker rates can differ and may have account
or market overrides. For the received amount `a` and rate `b` basis points:

`fee = floor(a * b / 10000)`

The implementation avoids unsafe multiplication and checks bounds. Fees are
rounded per fill, so splitting one trade across resting orders can change
rounding relative to applying one percentage to an aggregate amount.

The accounting invariant for each asset is:

`sum(account free + account reserved) + fee pool = total deposited - total withdrawn`

Here withdrawn refers to the engine's withdrawal accounting; a pending
withdrawal is represented separately from spendable trading funds. The
invariant is not a statement that a gateway reply proves the current chain
pool or guarantees immediate payout. Verifiers check the engine invariant
after every entry. [S1, S4]

On an accepted snapshot, the core distributes the fee pool captured for the
matching proposal. Configured roles include the network treasury, engine
licensor, venue operator and verifiers. The verifier portion is divided among
the recorded signers, using configured payees under the current rules.
Rounding remainders stay in the pool. The paper specifies no live percentage
or commercial fee schedule. [S9]

Since venue ruling 84 (venue d36488f, merged here in PR #33 on 2026-11-19) a
fee split names the network treasury and the verifiers only; there is no fee
account and no treasury share setting, and a fee override is governance's
alone (`src/venue/README.md`). [S9] cites the earlier commit.

The interface should show ready and reserved funds separately. Neither is
the external wallet balance. It should not reconstruct either by subtracting
the latest trade from an old browser value: concurrent trades, fees,
withdrawals and other device activity can change the result.

## 6. Worked matching example

This illustrative example uses invented market settings, not live PDEX
parameters. Both assets have two decimal places. One lot is 100 base smallest
units, or one base coin. The tick is one quote smallest unit per lot. The
minimum is satisfied. Maker fee is 10 basis points; taker fee is 20.

| Resting sell | Log sequence | Price per lot | Quantity |
|---|---|---|---|
| A | 100 | 250 quote units = 2.50 quote coins | 3 base coins |
| B | 101 | 250 quote units = 2.50 quote coins | 4 base coins |

A different trader submits a limit IOC buy for five base coins at 2.60 quote
coins per lot. Its wire quantity is 500 and its wire price is 260.

1. The buyer reserves `260 * 5 = 1300` quote units, or 13.00 coins.
2. A is earlier at the same price. It sells three lots for 750 quote units.
3. B sells the remaining two lots for 500 quote units.
4. Total gross exchange is 500 base units for 1250 quote units.
5. The buyer receives a 50-unit quote refund, or 0.50 coins.
6. B retains a two-lot sell order, backed by two reserved base coins.

Fees are calculated separately for the two fills. The buyer's fees are
`floor(300 * 20 / 10000) = 0` and `floor(200 * 20 / 10000) = 0` base units.
The sellers' fees are also zero after rounding: `floor(750 * 10 / 10000)`
and `floor(500 * 10 / 10000)`. These small example fills demonstrate the
rounding rule, not a promise of fee-free trading. For comparison, receiving
10,000 smallest units at 20 basis points incurs 20 smallest units.

If B had only one lot, the IOC would buy four coins and close its remainder.
The same five-coin instruction as FOK would reject without applying the
partial plan. As GTC, an eligible remaining buy would rest at the limit
price with the corresponding quote reservation. These outcomes must be
explained differently in the frontend.

## 7. Keys, authorization and replay protection

The current request model separates the main wallet from its trading keys.
Orders and cancellations are authorized by registered trading keys. Version 2
withdrawal requests are signed by the main wallet. Scoped trading keys can
have market restrictions, expiry, a per-order notional cap and a rolling
notional cap. Registration alone must not imply unlimited permission. [S2, S8]

Version 2 request signatures bind the request to an operation domain, the
chain genesis hash and the venue ID. Snapshot signatures use their own domain
and the same chain/venue binding. Distinct bindings prevent a valid message
from being treated as permission for another operation or deployment, under
the implemented signature checks. [S5, S8]

Trading requests and withdrawal requests use separate nonce spaces. A new
version 2 nonce must exceed the last accepted nonce in its space and be no
more than `2^32` greater. A nonce is a replay-control value, not a guarantee
that one browser knows all activity from another device.

The gateway also uses a challenge and a signed session grant for private
reads. A read session is not permission to create a new order. Cached sessions
can avoid repeated unlocks; expiry or refusal can require a fresh challenge.
Unlocking to read balances must never replay a trade. [S7]

The product retains user-controlled keys and avoids an exchange-held signing
key for routine trades. That does not mean funds remain entirely in the
external wallet: deposits move assets into the settlement pallet's pool.
Trading and withdrawal rights then depend on the pallet's rules, accepted
state and verifier assumptions. "Self-custody" should describe these control
boundaries honestly, not imply an absence of protocol or governance risk.

## 8. Durable history and independently checkable state

The sequencer appends inputs to a segmented, hash-chained log. Records carry
contiguous sequence numbers. Recovery checks existing data and can discard
an incomplete trailing record; it must not silently treat a missing segment
as an empty history. Client acknowledgments require the relevant log sync.
Internal entries may share a configured group-commit window. [S6]

These are implementation-level durability mechanisms. Deployment still needs
working storage, appropriate filesystem behavior, backups and recovery drills.
A local durable acknowledgment is not settlement-chain acceptance.

Snapshots commit to several different facts:

| Commitment | What it covers |
|---|---|
| `balance_root` | Canonically ordered ledger leaves |
| `order_log_hash` | The recorded log prefix |
| `withdrawals_root` and count | The withdrawal leaves covered by the snapshot |
| `state_root` and version | The canonical full-state image under the current format |
| Ingress nonce, block, snapshot and set IDs | Chain progress and snapshot context |

A checkpoint reduces the work needed to resume replay. Its image must match
the committed state root and the appropriate accepted chain record. A file
named checkpoint is not intrinsically authoritative. Older formats require
their historical decoding rules and must not be upgraded by changing labels.
[S1, S5, S8]

Archive verification checks manifest signatures, file hashes, sequence
continuity, replayed commitments and recorded operator signatures. Checking
against an independent chain RPC additionally binds these claims to chain
records and checks for omitted accepted snapshots. It inherits the trust
model of that chain connection. Without this binding, an internally consistent
archive does not establish that any chain accepted it. [S10]

At the reviewed commit, the archive format constant is version 5. Some older
prose still describes earlier supported versions. The `--proof` acceptance
path is explicitly unimplemented and fails; it is not a working offline
storage-proof verifier. This paper follows executable code where that prose
has drifted. Independent cryptographic finality/proof verification is not
claimed for the browser or that stub.

## 9. Verifier agreement and chain settlement

A verifier re-executes the canonical log with the same core. Before signing
a marker it checks logged ingress against independently observed finalized
chain events, checks ledger invariants, recomputes the summary and full-state
root, and enforces the interval entry budget. It must hold an eligible key
in the marker's operator set. [S4]

Verifiers submit their own `sign_snapshot` extrinsics. The pallet validates
each signature and accepts when the required count is reached. A separate
`submit_snapshot` path supports a bundled set of signatures. Submitting a
bundle does not grant the submitter authority to invent a valid state. [S5]

For a nonempty set of size `n`, the implemented threshold is:

`threshold(n) = n - floor((n - 1) / 3)`

| Set size | Signatures required | Missing signatures tolerated |
|---|---|---|
| 4 | 3 | 1 |
| 5 | 4 | 1 |
| 7 | 5 | 2 |

Under the validator-derived operator source, the threshold uses the recorded
whole active validator count, never less than the keyed count. Validators
without a running verifier count as absent; omitting them does not lower
the threshold. Empty operator sets accept no snapshot. [S5]

The deployment guide describes an initial five-key configuration, four held
by the venue operator and one by the licensor, on separate hosts. Four keys
can meet its threshold. This configuration offers host redundancy but cannot
be represented as five independent controlling organizations. The code also
supports validator-derived participation; the actual deployed source, key
distribution and governance configuration must be disclosed. [S12]

Threshold checking does not execute every fill on-chain. Correctness depends
on enough independent verifiers performing the intended replay and on chain
rules being enforced. A common implementation bug or a threshold controlled
by one party remains material. A watcher can check the same history without
becoming an authorized snapshot signer.

## 10. Withdrawals, pauses and recovery

A normal withdrawal spans several stages: wallet authorization, engine
processing, inclusion in an accepted snapshot, proof availability, and a
claim paid by the settlement pallet. A claim caller does not gain the right
to redirect a standard leaf: the payout goes to the leaf's account. The
backend includes verifier-assisted unsigned claims as well as signed claim
paths. [S4, S5]

The pallet applies per-asset fast-lane limits and delayed slow-lane rules.
The delay and caps are runtime configuration. Disputed and revoked snapshots
have different payout restrictions. The UI must read actual claim status
and eligibility rather than promise a fixed completion time.

The sequencer closes new order entry when defined conditions prevent it from
making acceptable progress, including its snapshot liveness floor, chain
freshness problems and fatal state errors. Cancellation behavior is separate:
a pause is not interchangeable with a fatal stop. Preserve the backend's
operation-specific gates instead of treating one health flag as blanket
permission for every action. [S3, S7]

The settlement pallet provides a halted-venue exit against the highest live
accepted operator snapshot. A valid ledger proof can claim the leaf's free
plus reserved amounts; qualifying later deposits are accounted for separately.
Already represented withdrawals remain subject to their claim path. The
checks prevent repeatedly paying the same entitlement. [S5]

This exit is meaningful only when the required snapshot, proofs, chain access
and protocol conditions are available. It is not a guarantee that every
unsettled fill becomes withdrawable after an outage. Governance recovery,
disputes and exits must be tested as operational workflows before launch.
Distributing verified archive data and proof tools across operators makes
those workflows less dependent on the trading website.

## 11. IPFS and validator-operated infrastructure

There are two different IPFS uses.

**Frontend distribution.** The frontend builds a static directory with relative
assets and hash routes. Independent operators can pin and serve the same
release. Browsers still connect to configured HTTPS/WSS gateway and chain
endpoints. IPFS hosts files; it does not run the Rust engine. [S14]

**Historical data distribution.** The backend implements IPFS archive mirroring
and CID-based archive reading. The inspected archive store intentionally
refuses IPFS as its primary write store. Filesystem or S3-compatible storage
remains primary; IPFS is a mirror. Thus "IPFS compatible" is supported for
these defined roles, not as a claim that the complete live system runs solely
from IPFS. [S10, S11]

Live verification still requires new log data. The verifier supports a local
log directory or a remote archive plus the sequencer's signed open-log tail.
Historical content addressing does not replace the tail or its availability.
A validator may replay the orderbook state without gaining authority to accept
an alternate canonical order stream.

Recommended deployment instructions:

1. Publish the reviewed source commit, build configuration identity and release
   CID. Keep secrets and private sessions out of the static package.
2. Pin frontend and archive releases on independently controlled nodes. Test
   retrieval while one provider is unavailable; a CID is not a retention SLA.
3. Use an isolated HTTPS origin for wallet access. Avoid shared path gateways
   where unrelated applications share browser storage and keys.
4. Configure gateway HTTP CORS and WebSocket origin policy separately. The
   backend's WebSocket allowlist does not interpret `*` as HTTP CORS does.
5. Give verifiers independent chain access and verify the intended genesis,
   venue, signer set and active sequencer key.
6. Monitor tail progress, archive lag, signer participation and chain freshness.
   Display pauses honestly; never silently switch to an unverified venue.
7. Preserve access to the old frontend origin during release migration.
   Device keys, browser locks and unresolved requests do not automatically
   move between origins, CIDs or devices.
8. Keep frontend hosting, archive mirroring, verification and sequencing as
   separately documented operator roles with separate key requirements.

## 12. Threat model and remaining limits

| Risk | Present mechanism | Remaining limitation or next qualification |
|---|---|---|
| Fabricated state | Deterministic replay and threshold-signed summaries | Signer independence and implementation correctness remain assumptions |
| Forged chain ingress | Verifier compares complete events with its own chain view | A shared compromised RPC weakens independence |
| Ordering manipulation or censorship | Public recorded order; replay checks matching priority | No guaranteed pre-log arrival fairness or forced inclusion is established |
| Sequencer outage | Gates, durable recovery, chain liveness and exit mechanisms | No automatic multi-sequencer consensus is shown |
| Lost trade reply | Frontend journals the exact request and checks history | Bounded history can leave an outcome unresolved; do not blindly resend |
| False or stale balance | Strict response parsing, wallet and sequence checks | A gateway balance response is not a cryptographic settlement proof |
| Missing archive data | Hash checks, replay, chain comparison and mirrors | Availability still depends on retention, providers and monitoring |
| Malicious frontend | Identifiable release bytes and isolated origins | A CID alone does not establish publisher identity or harmless code |
| Key compromise | User-held keys, scopes and revocation | Browser security and prompt revocation still matter |
| Correlated verifier failure | Multiple replay processes and configurable signer sources | Separate hosts under one controller are not independent authorities |

No claim of MEV elimination follows from deterministic matching. The
sequencer controls admission order before the committed log. Investigating
forced inclusion, accountable ordering or a multi-party sequencing protocol
would be additional protocol work, with its own safety and liveness analysis.

Likewise, this paper does not claim zero-knowledge execution proofs, fully
on-chain matching, a permissionless right to sign snapshots, or trustless
browser verification of live balances. Those properties require mechanisms
beyond the ones established here.

Public archive availability also has a privacy implication: signed orders
and account-linked activity are not confidential merely because private
gateway reads require authentication. Hosting and analytics policies should
avoid adding unnecessary identity linkage.

## 13. Frontend contract and development priorities

The frontend should hide avoidable complexity while retaining meaningful
choices and truthful evidence. Use short sentences, familiar actions and a
single clear next step. Do not present every protocol concept during a buy.

For a known Simple trade outcome, increment 14 adds a separate balance panel:
**Your trading funds**, with **Ready to trade** and **In waiting trades** for
both traded coins. Its observation comes from authenticated `GET /v1/balances`.
The main wallet must match and the returned sequence must be at least the
accepted order's sequence. It never derives the balance from fill arithmetic.

The panel labels amounts **At the last check** and distinguishes them from
external wallet coins. A timeout, stale sequence or locked key leaves the
trade result intact and offers a balance-only check. A lost order response
continues through uncertain-result recovery. Unlocking or refreshing the
panel never submits a trade. These are gateway observation checks, not proof
of settlement finality. [S7, S14]

| Priority | Instruction | Completion evidence |
|---|---|---|
| P0 | Disclose active signer source, threshold and control distribution | Deployment record checked against chain state |
| P0 | Qualify independent frontend, verifier and archive operators | Outage and restore drills with separate failure domains |
| P0 | Test withdrawal, dispute and halted exit paths | Funded testnet evidence and verified proof availability |
| P0 | Preserve exact units and uncertain-result handling | Real payload tests, precision boundaries and lost-reply cases |
| P1 | Benchmark matching, durable acknowledgment and settlement separately | Reproducible workload, hardware, percentiles and error counts |
| P1 | Complete chain-proof verification if offline trust minimization is required | Verified proof fixtures and explicit negative cases; remove stub only then |
| P1 | Test the Simple flow with first-time users | Completion rate, mistakes, time and recovery without coaching |
| P2 | Evaluate sequencing decentralization | Defined fault model and protocol review before a fairness claim |

Matching latency, gateway acknowledgment latency, snapshot acceptance latency
and withdrawal completion time are separate measurements. A single "TPS"
number or fast demo cannot substantiate all of them. Repository performance
tests are a starting point, not production evidence.

## 14. Evidence, status and source index

This paper was prepared from local source inspection at the pinned backend
commit and the frontend documentation and implementation. No live operator
configuration was established. Backend test names show intended coverage;
their presence does not prove a successful run or an independent audit.

| Capability | Status established by this review |
|---|---|
| Integer price/sequence matching, IOC/FOK/GTC, fees and reservations | Implemented in the inspected core |
| Replay, snapshots, verifier signatures and settlement claims | Implemented; operational qualification still required |
| Validator-derived signer source | Implemented option; current production selection not established |
| Static IPFS frontend and archive mirrors | Implemented for defined roles; deployment qualification required |
| IPFS as primary engine archive write store | Explicitly refused by the inspected store implementation |
| Multi-sequencer ordering consensus | Not established in the inspected architecture |
| Offline archive acceptance via `--proof` | Unimplemented; explicit failure in current code |
| Production throughput and end-user ease-of-use parity | Not demonstrated by this source review |

For release qualification, first record the runtime version, chain genesis,
venue ID, active sequencer key and operator-source configuration. Then replay
the published fixture and a representative deployment archive using the
reviewed binaries. Compare roots with independent chain records, not only
with the archive's own manifest. Record the commands, outputs and failures.

Next, exercise missing segments, a modified state image, an invalid signature,
an unavailable tail, an expired trading key and a lost gateway reply. Complete
a withdrawal and a halted-exit drill on the intended test network. These
checks produce evidence that source inspection alone cannot provide. Keep
their results separate from frontend unit tests and static-package checks.

## 15. Source index

Backend source links are pinned to the reviewed commit. Symbols identify the
relevant behavior even where files contain multiple historical versions.

- [S1 Core and state](https://github.com/Mitrio-Exchange/mitra-venue/tree/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-core/src): `lib.rs`, `state.rs::apply`, `state/image.rs`, `ledger.rs` and `tree.rs`.
- [S2 Matching rules](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-core/src/matching.rs): `validate`, `plan`, `check_post_only`, `plan_order`, `commit_order`; ordering in adjacent `book.rs`.
- [S3 Sequencer](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-engine/src/sequencer.rs): canonical log writer, chain follower, gates, archive worker and marker handling.
- [S4 Verifier](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-verifier/src/verifier.rs): ingress comparison, replay, signing, disputes and claims; source transport in adjacent `source.rs`.
- [S5 Settlement pallet](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/pallets/venue-settlement/src/lib.rs): `sign_snapshot`, `submit_snapshot`, `threshold_for`, `claim_withdrawal`, `exit` and governance paths.
- [S6 Durable log writer](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-log/src/writer.rs): `LogWriter`, acknowledgment sync, segment recovery and directory persistence.
- [S7 Gateway](https://github.com/Mitrio-Exchange/mitra-venue/tree/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-engine/src/gateway): `mod.rs::account_balances`, `stream.rs::balances`, authentication, admission and wire response types.
- [S8 Formats](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/docs/engine/formats.md): units, request and snapshot encodings; interpreted alongside current executable code.
- [S9 Fee distribution](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-core/src/fees.rs): marked fee pools, configured recipients, signer payees and rounding.
- [S10 Archive verification](https://github.com/Mitrio-Exchange/mitra-venue/tree/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-verifier/src/archive): `verify.rs`, chain-binding warnings and proof failure; `manifest.rs::ARCHIVE_VERSION`.
- [S11 Archive storage and IPFS](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/engine/venue-verifier/src/archive/store.rs): `IpfsMirror`, `IpfsReadStore`, rejected primary `IpfsStore`.
- [S12 Deployment roles](https://github.com/Mitrio-Exchange/mitra-venue/blob/738a2c50efc49c2319563958bbf38217831754b8/docs/engine/deployment.md): initial topology, key ownership, independent chain access and embedded validator verification.
- [S13 Engine tests](https://github.com/Mitrio-Exchange/mitra-venue/tree/738a2c50efc49c2319563958bbf38217831754b8/engine): `venue-core/tests/matching.rs`; `venue-engine/tests/determinism.rs`, `property.rs`, `crash.rs`, `archive.rs` and `exit_proof.rs`. Inspect and run the relevant suite for each proposed release.
- S14 Frontend companion documents: [IPFS.md](IPFS.md), [UX.md](UX.md), [UX-IMPLEMENTATION-14.md](UX-IMPLEMENTATION-14.md). These describe the frontend release and its remaining qualification, not backend consensus guarantees.
