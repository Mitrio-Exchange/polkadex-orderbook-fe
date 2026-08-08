# Mitra Markets - Product Requirements Document

v0.1 · 2026-08-06 · Owner: Ajeesh · Status: draft for execution starting 2026-08-07

## 1. What and why

Mitra Markets (MM, domain **mitra.exchange**) is the consumer rebrand of the
Mitra Markets orderbook frontend. It runs on the **same backend infrastructure as the
Polkadex Orderbook Frontend (OFE)**: the Rust GraphQL server
(orderbook-api-test.polkadex.ee), the Polkadex solochain, the Hyperbridge
cross-chain route, and the UDF datafeed gateway.

The rebrand is not cosmetic. Its purpose is a **radical UX simplification**: a
user migrating from a centralized exchange must find MM *smoother than the CEX
they left*. The benchmark is Binance; the measure is clicks, signatures, and
concepts the user is forced to learn.

**Division of roles: OFE is the laboratory, MM is the product.** The OFE on
testnet.polkadex.ee is where backend integration, chain-side changes and UX
mechanics get proven - it never ships to mainnet. MM is the **only** mainnet
frontend. Consequences: every lesson must flow OFE→MM through the core
re-sync (ARCHITECTURE-HL AD-2); OFE's testnet deployment stays alive and
maintained for the duration of the MM build as the integration environment;
and "pro traders keep OFE" is void - MM's Pro terminal must fully stand in.

## 2. The problem, evidenced

The funding-account/trading-account split is the product's #1 usability defect.
This is not conjecture: during OFE testing this week, the product owner himself
twice reported "balance not updating" when the number shown was a correct zero
in the *other* account. If the person who runs the company misreads it, every
CEX migrant will. Secondary evidenced problems: errors that render as empty
states, success notifications for failed actions (both fixed in OFE this week,
absent in MM's stale code), gas-token acquisition as a prerequisite to acting,
and multi-step onboarding with repeated signing.

## 3. Personas

**P1 - the CEX migrant (primary).** Has traded on Binance. Owns a wallet but
treats it as a login, not an identity system. Expects: one balance, instant
orders, deposits that "just arrive", no gas-token shopping trip. Tolerates one
signature at onboarding if it's explained.

**P2 - the DEX native (secondary).** Uses Talisman/SubWallet and MetaMask.
Wants self-custody guarantees visible on demand: which key signs what, export,
revoke. Served by the **Advanced** section, never by cluttering P1's path.

**P3 - the pro trader (served by OFE, respected by MM).** MM's Pro terminal
must not regress below OFE's trading surface, but OFE remains their home.

## 4. Product principles (from the approved design package, `design/`)

1. **One account, one balance, zero setup.** Funding/trading split hidden;
   proxy trading key auto-created at connect; single spendable balance.
2. **One explicit consent.** The proxy authorization at connect is a real
   security boundary - signed explicitly, once. Everything after is
   signature-free. Revoke lives in Advanced.
3. **Plain language.** "Bought 200 PDEX", grouped by day - not order records.
4. **Simple + Pro, one data layer.** Amount-only market-order Simple view in
   front of a full Pro terminal; both call the same `useCreateOrder`.
5. **No dead ends.** Every zero, every error names its cause and next action
   (OFE's hard-won error-surfacing discipline is a requirement here, not an
   aspiration).
6. **Hyperbridge everywhere, Thea/XCM nowhere.** Bridging copy and chain
   selectors reflect the Hyperbridge-connected solochain model only.

## 5. Scope

### 5.1 Functional requirements - parity (see PARITY-MATRIX.md for current state)

FR-P1 Trading: market + limit orders, orderbook, recent trades, chart from the
UDF datafeed, open orders, order/trade history, cancel one/all.
FR-P2 Funds: Hyperbridge deposit and withdraw across **every
Hyperbridge-supported chain on mainnet** (EVM: Ethereum, L2s, BSC, Polygon...;
plus the Polkadot ecosystem), single balance display. The chain list is
config/registry-driven, not hardcoded - chains Hyperbridge adds later must be
a config change, not a release. (Faucet exists as a dev-only utility against
the integration backend; it never ships.)
FR-P3 Accounts: Polkadot-family extension connect, trading-key lifecycle
(create/import/export/revoke), optional encrypted Google Drive backup, EVM
wallet connect for bridging.
FR-P4 Information: balances, markets list w/ search, activity feed, notifications
for fills/cancels/deposits.
FR-P5 Compliance: legal pages, disclaimers, excluded-jurisdictions gate
(required before mainnet; PDFs already drafted).
Out of parity scope for v1: LMP/rewards (stub stays), stop-limit, announcements
system (adopt OFE's runtime JSON later).

### 5.2 Functional requirements - the differentiators

FR-D1 **One-signature onboarding.** Connect → single signature → tradable
account. Generation of trading key, on-chain proxy registration, and gas
seeding happen behind one progress screen (see chain-side dependencies §7).
FR-D2 **One-balance model.** Sum of funding+trading shown as one number with
an "available / settling" split; funding→trading hop automated at the moment
it's needed (order placement, bridge-out) with at most one lightweight
confirmation; trading→funding settlement latency surfaced honestly
("settling, ~2-3 min") rather than hidden.
FR-D3 **Auto-gas.** If PDEX < 1.5 on arrival, auto-swap a sliver of the
deposit; surfaced as reassurance ("gas handled - no separate token needed").
FR-D4 **Simple trade.** Buy/sell with amount only; quote preview; zero popups.
FR-D5 **Plain-language activity.** Human sentences, day-grouped, exportable.

### 5.3 Non-functional requirements

NFR-1 Error honesty: a failed read must never render as an empty state; a
failed write must never notify success. (Regression-tested, as in OFE.)
NFR-2 Tests accompany every functionality touched - the standing rule.
NFR-3 Env/config: MM adopts OFE's conventions - reference env file, keyed URLs
never in tracked files, credential build guard, free-first RPC failover.
NFR-4 Observability: Sentry with environment separation from day one.
NFR-5 Performance: first trade screen interactive < 3s on a mid-range laptop;
no >1 MB render-blocking chunk (OFE's 2.49 MB chunk is the anti-pattern).
NFR-6 i18n scaffolding retained (MM already has i18next; keep strings in it).

### 5.4 Build and launch mode: stealth, mainnet-first

There is **no public testnet phase**. The product is built in stealth and
launches directly on mainnet. Operational consequences, treated as
requirements: the repo and all preview/staging URLs stay private
(access-gated); no public branding surfaces (Reown metadata, DNS) go live
before launch day; and because there is no public beta to absorb mistakes,
the internal quality bar substitutes for it - every launch-blocking behaviour
must be provable in the private environments of §8 before cutover.

Stealth does NOT mean untested: the existing Polkadex *testnet backend* is
used privately as the integration environment throughout the build. Stealth
constrains who sees the product, not what it is tested against.

## 6. Success metrics (CEX-migrant bar, measured in private staging)

- Connect → first trade: **≤ 4 user actions, exactly 1 signature** (Binance
  equivalent: register, KYC, deposit, trade ≈ 10+ actions over hours).
- Deposit → tradable: **0 user actions** after the bridge tx (vs 1-2 transfers
  + gas purchase today).
- Order placement: **0 signatures, 0 popups** after onboarding.
- Balances shown to a P1 user: **1**.
- Support-question rate for "where is my money": target zero; every in-flight
  state has an on-screen explanation.

## 7. Dependencies and open questions (blocking, chain-side - owner: Tejas)

D-1 **Auto-forward funding→trading with no signature.** `ocex.deposit` today
requires the *funding* account's signature; the proxy key cannot move funds.
Options: bridge credits trading directly; widened proxy scope; or keep one
lightweight confirmation folded into deposit UX. FR-D2's "no extra tap" claim
is conditional on this answer.
D-2 **Onboarding bootstrap.** Proxy registration costs fees a brand-new account
cannot pay. Confirm whether `ocex` registration is fee-less on the current
runtime; if not, a sponsor/faucet-seeded path is required (testnet: faucet).
D-3 **Trading-pair configs.** 5 of 10 testnet pairs are currently unusable
(P1 raised 2026-08-06). MM QA must use known-good pairs (4-6, 5-6, 3-PDEX,
PDEX-2) until re-registration lands.
D-4 Auto-swap liquidity: FR-D3 requires a PDEX pool with depth; define the
fallback copy when liquidity is insufficient.
D-5 **Mainnet readiness (largest external dependency, layered).** The mainnet
chain has **not yet been upgraded to the Hyperbridge pallets** (ISMP +
pallet-hyperbridge + ismp-grandpa) - the runtime upgrade is the root
dependency beneath everything else. On top of it: the Rust GraphQL server +
engine running for mainnet (today's deployment is testnet-only), Hyperbridge
mainnet routes with HFT contracts deployed per chain per token, relayers, and
mainnet trading pairs registered. Owner: Tejas/Harsh. Consequence for MM: ALL
integration testing happens against the **current Polkadex testnet nodes**
for the entire build - the frontend must be strictly environment-agnostic
(registry + env only, zero testnet assumptions in code), so that mainnet
cutover is configuration, not surgery. The S2 dress rehearsal can only begin
after the runtime upgrade lands.
D-6 **Trading-pair registration checklist.** 5 of 10 testnet pairs are
unusable because of registration-time parameter errors (step size, precision,
volume caps - P1 of 2026-08-06). With no public testnet to catch this, every
mainnet pair must pass a scripted config sanity check (mutually satisfiable
min/max volume, step, tick, precision vs token decimals) BEFORE listing.

## 8. Release plan (stealth phases - no public testnet)

S0 (private build): core re-sync + full trading loop against the testnet
backend as integration environment; known-good pairs.
S1 (private alpha): flagship UX (one-signature onboarding, one-balance,
multi-chain add-money) complete; access-gated staging; team + invited wallets
only.
S2 (mainnet dress rehearsal): same build pointed at the mainnet backend
behind access gating; real-money smoke tests with small amounts by the team;
compliance gate live; D-5/D-6 checklists signed off.
S3 (launch): DNS cutover to mitra.exchange, access gate removed. Gates: D-1,
D-2, D-5, D-6 resolved + security review of proxy-key handling.
