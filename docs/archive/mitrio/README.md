# MM documentation

Codename **MM**. The product name is provisional (DexiFi, then Mitrio)
and lives in exactly one file, `src/config/brand.ts`. Documents here use "MM"
so a rebrand does not invalidate them.

## Reading order

New to the project, read in this order. Each one assumes the ones above it.

| # | Document | What it answers |
|---|----------|-----------------|
| 1 | [PRD.md](PRD.md) | What we are building and for whom. The CEX-migrant thesis. |
| 2 | [PARITY-MATRIX.md](PARITY-MATRIX.md) | Every OFE feature and MM's status against it. Parity is the floor. |
| 3 | [ARCHITECTURE-HL.md](ARCHITECTURE-HL.md) | System shape and the five architecture decisions (AD-1..5). |
| 4 | [ARCHITECTURE-LL.md](ARCHITECTURE-LL.md) | Module-level specs: env layer, bridge registry, state machines. |
| 5 | [ENGINEERING-RULES.md](ENGINEERING-RULES.md) | The rules that are not yours to change, and why each exists. |
| 6 | [BACKLOG.md](BACKLOG.md) | Epics E0-E9, user stories, sizes, acceptance criteria. |
| 7 | [SPRINT-03.md](SPRINT-03.md) | What is being built right now, and what "done" means. |
| - | [SPRINT-02.md](SPRINT-02.md) | Closed 2026-08-07, mostly met. |
| - | [SPRINT-01.md](SPRINT-01.md) | Closed 2026-08-07, partially met. |
| 8 | [SCAFFOLDING.md](SCAFFOLDING.md) | Handoff notes: what is done, what is next, the error queue. |
| 9 | [UX-PATTERNS.md](UX-PATTERNS.md) | Which pattern from the design bundle won, and why. Read before building any screen. |
| 10 | [DECISIONS.md](DECISIONS.md) | Running log of decisions taken after the architecture docs were written. |
| - | [WORKSPACE-LAYOUT.md](WORKSPACE-LAYOUT.md) | Where every repo lives on disk and why the sync script needs it. |

## A naming clash to be aware of

`BACKLOG.md` uses **S0-S3** for the four stealth *release phases*. This
document set uses **Sprint 1, Sprint 2...** for two-week *delivery sprints*.
They are not the same thing and do not line up one-to-one. Sprint 1 delivers
phase S0.

## Where the backend contract lives (answered 2026-08-07)

**MM uses the same backend infrastructure as OFE, with the same keys.** This is
a rebrand aimed at a better user experience, not a new system. Three
consequences follow, and they replace what used to be listed here as missing
documentation:

1. **The contract is the data layer in `src/core`, forked from OFE on
   2026-08-07 and MM's own code since (FORK.md).** There is no separate spec to
   obtain because there is no separate integration. There is no sync script any
   more: while OFE is still the live testnet lab, a backend-contract fix may be
   discovered there first, and `scripts/check-upstream.sh` reports what moved so
   it can be read and applied by hand. Learnings 8.5 is the worked example: OFE
   fixed its Apollo 4 error link, and MM applied the essential part, adapted.
2. **The env reference is OFE's file, used verbatim.** `src/config/envKeys.ts`
   resolves every key under `VITE_`, bare, and `NEXT_PUBLIC_` spellings, so
   `~/Projects/Polkadex/orderbook-fe.env.testnet` (68 keys) satisfies MM with
   zero edits. Verified: no required key missing. Two apps maintaining two
   spellings of the same bridge address is a defect waiting for a transfer.
3. **Same backend means the same lab.** OFE is deployed against the testnet
   backend continuously, so a backend change lands in MM without warning and a
   red loop is not automatically an MM defect.

### What "same keys" does NOT cover

Three of the shared credentials are restricted **per origin**. They will fail
on MM's domain until it is added, and the failure is silent-ish - it looks like
a broken feature rather than a config problem.

- **Reown / WalletConnect (`PROJECT_ID`)** has a domain allowlist. An
  unlisted origin produces "The source https://... has not been authorized
  yet", which is exactly the error that was OFE's largest Sentry issue by
  volume. MM's origin must be added before wallet connection will work.
- **The Google RPC key** is restricted by HTTP referrer to `*.polkadex.ee` and
  localhost. MM's domain is not covered, so the paid Sepolia fallback will be
  rejected. Free endpoints are first in the failover list, so this degrades
  rather than breaks - but it degrades silently.
- **Sentry** shares a DSN, which merges MM and OFE issues into one project and
  destroys the ability to tell which app broke. At minimum set a distinct
  `SENTRY_ENVIRONMENT`; a separate project is better, and also keeps MM's URLs
  out of a dashboard during a stealth build.

## Still needed from the chain team

1. **Whether `pallet_hyperbridge` and `pallet_token_gateway` stay commented
   out** in the runtime. Open with Tejas as of 2026-08-07.
2. **The `MaxConsumers` ceiling.** Being raised 16 to 64. If the consumer
   reference is per-asset, 64 caps how many assets MM can list, which is a
   product constraint rather than a runtime detail.
3. **The mainnet runtime upgrade** to the Hyperbridge pallets. Root dependency
   for launch; does not block Sprints 1 or 2.

## Root documents - current as of 2026-08-07

`README.md` and `GETTING_STARTED.md` have been rewritten for MM.
`CLOUDFLARE_DEPLOY.md` is deleted: MM deploys to a VPS (AD-14), and a second,
wrong deploy document is worse than none.

## Naming in these documents

Two renames are in flight and the documents here do not all say the same thing,
on purpose.

**Current-state documents** describe how the system is now, and carry the current
names: the product, and **Aksum Network** for the settlement chain.

**Records keep their original wording.** `BACKLOG.md`, `DECISIONS.md`,
`QUESTIONS-FOR-TEJAS.md`, the sprint logs and the synced handover documents say
what was decided, asked and observed at the time. Rewriting a decision from
August so it uses September's names would falsify the record, and the questions
put to Tejas were asked in the words that are written there.

**Four kinds of reference are NOT the brand or the chain and never change:**

- `Polkadex Orderbook` in `UX-PATTERNS.md` is the name of a design prototype
  being compared against. It is a proper noun for an artifact.
- `~/Projects/Polkadex/...` are real directory paths.
- `*.polkadex.ee` hostnames, the `POLKADEX_*` env keys, `SUBSTRATE-PDEX` and the
  `PDEX` asset id are wire values. They move when DNS and the runtime move, not
  when the brand does. `.env.example` says so at the point of use.
- **Filenames under `design/`** keep the name they were exported under:
  `design/Mitra Markets Brand Guide.dc.html`, `design/DexiFi Trade.dc.html`,
  `design/Polkadex Orderbook.dc.html`. These are the artefacts as handed over,
  and `check-dashes.sh` skips the whole directory for the same reason.

That last one has already been got wrong once. A brand sweep rewrote the brand
guide's filename to the new product name in two architecture documents, while
the export on disk kept the old one. Nothing resolves a path written in prose,
so both documents silently pointed at a file that does not exist and every
check still passed. **Before renaming a proper noun in these docs, ask whether
it is also a path** - and if it is, check that the thing on disk moved too.
`scripts/check-doc-paths.sh` now enforces this, which is why the broken path is
described above rather than quoted: the guard would flag the example.

The app displays the new names through `CHAIN` in `src/config/brand.ts` while
continuing to transmit the old identifiers. `docs/BRAND.md` has the detail.

