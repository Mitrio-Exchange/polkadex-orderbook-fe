# Workspace layout (as of 2026-08-07)

Projects are segregated by brand under `~/Projects/`. This replaced the single
Google-Drive-synced `mainnet/` folder, which actively corrupted repositories
(see `INCIDENT-2026-08-06-drive-sync` notes: symlinks flattened to text stubs,
exec bits stripped, committed files deleted, dependencies rolled back
mid-session, git object store corrupted).

```
~/Projects/
├── Polkadex/                          17 repos + loose operational files
│   ├── Orderbook-Frontend             OFE - the testnet laboratory
│   ├── Orderbook-Backend              Rust engine (remote: .../orderbook)
│   ├── Orderbook-Mobile               Flutter
│   ├── Orderbook-Fe-Redesign          RECOMMENDATIONS.md + prototype (no git)
│   ├── polkadex-node                  Substrate node
│   ├── polkadex-testnet-faucet
│   ├── polkadex-ts / polkadex.js / polkadexjs
│   ├── pdexplorer / buypdex / polkadex-business-website
│   ├── Polkadex-UI / polkadex-wallet / polkadex-nova (empty)
│   ├── hft-decimals-fix               HANDOFF / RUNBOOK / TRADING-PAIR-PARAMS (no git)
│   └── orderbook-fe.env.testnet       env reference, 68 keys, md5 54da0a69
├── Mitra/
│   ├── mitra-markets-fe               MM - the mainnet product
│   └── mitrabook-ts                   @mitrabook/ux component kit
├── Aksum/
│   ├── aksumite-ts                    @aksumite/* packages
│   └── aksum.network
└── Kylix/
    ├── kylix-finance-frontend
    └── kylix-finance-substrate
```

## Consequences for tooling

**Repos are no longer siblings.** `scripts/sync-core.sh` previously defaulted to
`../Orderbook-Frontend`; it now defaults to `../../Polkadex/Orderbook-Frontend`
and honours `MM_OFE_PATH` / `--from`. Verified resolving from
`Mitra/mitra-markets-fe` on 2026-08-07.

**The env reference lives in `Polkadex/`.** `sync-env.sh` on the VPS is
unaffected (its reference path is passed explicitly), but any local invocation
needs the full path now.

**Cross-brand dependency:** MM's data layer is a vendored copy of OFE's
`packages/core` + `packages/format`. The sync script is the only sanctioned way
to update it, and `--check` is the drift guard. That coupling crosses brand
folders by design - MM ships on the same backend OFE tests against.
