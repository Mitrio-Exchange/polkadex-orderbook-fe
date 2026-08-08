# MM documentation

Codename **MM**. The product name is provisional (DexiFi, then Mitra Markets)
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
| 7 | [SPRINT-01.md](SPRINT-01.md) | What is being built right now, and what "done" means. |
| 8 | [SCAFFOLDING.md](SCAFFOLDING.md) | Handoff notes: what is done, what is next, the error queue. |
| 9 | [DECISIONS.md](DECISIONS.md) | Running log of decisions taken after the architecture docs were written. |
| - | [WORKSPACE-LAYOUT.md](WORKSPACE-LAYOUT.md) | Where every repo lives on disk and why the sync script needs it. |

## A naming clash to be aware of

`BACKLOG.md` uses **S0-S3** for the four stealth *release phases*. This
document set uses **Sprint 1, Sprint 2...** for two-week *delivery sprints*.
They are not the same thing and do not line up one-to-one. Sprint 1 delivers
phase S0.

## Documentation we do NOT have and cannot write ourselves

These are external dependencies. Each one is a place where MM is currently
guessing, and a guess that survives to launch becomes an incident.

1. **The backend GraphQL contract.** MM talks to the same Rust server as OFE.
   What we have is OFE's client code, which is evidence of the contract rather
   than the contract itself. The engine's reply shape already changed once
   under us (the retired Lambda `{is_success, body}` envelope became an opaque
   string, and `JSON.parse` on it produced a live defect). Needed from Harsh:
   the schema, the auth model, and the subscription semantics including
   sequence-number ordering guarantees.
2. **Chain metadata for the pallets MM calls.** `pallet_ocex_lmp`,
   `pallet_hyper_fungible_token`, `pallet_ismp`. Specifically the extrinsic
   signatures and the deposit/withdraw fee model. Needed from Tejas.
3. **Hyperbridge route parameters per chain.** State-machine ids, consensus
   state ids, relayer timeouts and the `deliver_failed` semantics, for every
   chain we intend to list. This is the input to the bridge registry (E5-S1),
   which cannot be written accurately without it.
4. **Whether `pallet_hyperbridge` and `pallet_token_gateway` stay commented
   out** in the runtime. Open question with Tejas as of 2026-08-07.
5. **The `MaxConsumers` ceiling.** Being raised 16 to 64. If the consumer
   reference is per-asset, 64 is a cap on how many assets MM can list, which
   is a product constraint rather than a runtime detail.

## Documents that are stale and should not be trusted

`README.md`, `GETTING_STARTED.md` and `CLOUDFLARE_DEPLOY.md` at the repo root
predate the rebrand and still describe "Polkadex Nova" and "DexiFi". They are
scheduled for rewrite in Sprint 1 (E0). Until then, `docs/` is authoritative.
