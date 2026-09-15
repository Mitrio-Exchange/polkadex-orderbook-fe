# Workspace layout (as of 2026-09-15)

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
├── Mitrio/                            renamed from Mitra/ 2026-09-15
│   ├── mitrio-exchange-fe             MM - the mainnet product (this repo)
│   ├── mitrio-exchange-site           mitrio.exchange marketing site
│   ├── mitrio-ts                      @mitrabook/ux component kit
│   └── UX-LEARNINGS-FROM-TESTNET.md   the maintained copy
├── Aksum/
│   ├── aksumite-ts                    @aksumite/* packages
│   └── aksum.network                  aksum / adulis / varuna sites
└── Kylix/
    ├── kylix-finance-frontend
    └── kylix-finance-substrate
```

## What is named for the brand, and what is not

`mitrio-ts` is the FOLDER. The packages inside it are still published as
`@mitrabook/ux` and `@mitrabook/react-hooks`, and they stay that way: they are on
the public npm registry, imported by 242 files in OFE and depended on by
`@aksumite/react-providers`. Renaming a published scope is a coordinated
breaking change, not a side effect of tidying a directory.

The Sentry project is still `mitra-markets-fe` (`docs/BACKLOG.md`). It is an
external identifier, the same class as the `POLKADEX_*` env keys and the
`*.polkadex.ee` hostnames: it moves when the Sentry project moves, not when the
brand does. See `docs/README.md`, "Naming in these documents".

## Consequences for tooling

**Repos are no longer siblings.** `scripts/sync-core.sh` previously defaulted to
`../Orderbook-Frontend`; it now defaults to `../../Polkadex/Orderbook-Frontend`
and honours `MM_OFE_PATH` / `--from`. That relative path is unchanged by the
2026-09-15 rename: `Mitrio/mitrio-exchange-fe` is the same depth as
`Mitra/mitra-markets-fe` was.

**The marketing site IS a sibling, and deliberately so.** It was
`Aksum/aksum.network/sites/mitrio` inside a four-site monorepo;
`scripts/check-brand-assets.sh` reached into it at `../../Aksum/...` to compare
the logo geometry. It is now `../mitrio-exchange-site`. The check is optional on
that path, so this repo still builds without that checkout.

**The env reference lives in `Polkadex/`.** `sync-env.sh` on the VPS is
unaffected (its reference path is passed explicitly), but any local invocation
needs the full path now.

**Cross-brand dependency:** MM's data layer is a vendored copy of OFE's
`packages/core` + `packages/format`. The sync script is the only sanctioned way
to update it, and `--check` is the drift guard. That coupling crosses brand
folders by design - MM ships on the same backend OFE tests against.
