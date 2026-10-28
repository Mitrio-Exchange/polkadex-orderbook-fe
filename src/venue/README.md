# The venue API layer

`src/venue/` is the app's client of the venue: the gateway under `/v1`, REST and WebSocket, and the settlement pallet's reads behind withdrawals' claims and the forced exit. The backend team maintains it and sends every API change to it as a pull request; screens reach it through hooks or an adapter, not directly. The contract is the venue repository's `docs/engine/api-guide-for-frontend.md` and `docs/engine/api.md`.

| Module | Provides |
|---|---|
| `scale.ts` | SCALE integers, `Option`, and a reader that consumes every byte, with a `Vec`'s compact length |
| `codec.ts` | the text forms, the requests' SCALE, the domains, `signingMessage`, the withdrawal leaf and the ledger leaf |
| `signer.ts` | the signed bodies; `keyFromPair` for a trading key, `walletKey` for the funding wallet, which signs wrapped |
| `errors.ts`, `wire.ts`, `rest.ts` | refusals by status and sentence, total readers of every reply, a typed client of every endpoint |
| `session.ts`, `stream.ts` | sessions, and the six streams with their sequence and reconnect rules |
| `nonce.ts` | `nonceKeepers`, the two counters; `nonceKeeper` and `withNonce` |
| `claims.ts`, `chain.ts` | a withdrawal leaf's claim state, and the pallet reads behind it and the exit |
| `exit.ts` | the forced exit's arguments from the published ledger |
| `sponsor.ts` | sponsored registration, behind `VENUE_SPONSORED_REGISTRATION` |
| `config.ts` | the `VENUE_*` settings, each problem named by its key |

`chain.ts` takes the app's own polkadot.js `ApiPromise`, connected to `VENUE_RPC_URL`; the layer imports only its type.

## The venue at 738a2c5 (rulings 73 to 77)

**Two nonce counters** (ruling 73). `GET /v1/orders` reports `nonce`, the trading counter, and `withdrawal_nonce`; `AccountOrders` carries both (a gateway from before the ruling sends one, and then `withdrawal_nonce` is `nonce`). Keep `nonceKeepers(() => rest.orders(token))`: orders, cancels and bulk cancels take `keepers.trading`, withdrawals `keepers.withdrawal`, each through `withNonce`, which retries a stale nonce once on that counter alone. Every read of `GET /v1/orders` may be passed to `keepers.observe`.

**Withdrawals claimed for the user** (ruling 74). For each leaf of the withdrawals stream, `claimState(BigInt(leaf.amount), await claimRecord(api, pallet)(leaf))`. `claiming` means a lane is open and the venue's verifiers pay the leaf within a few blocks, unsigned and without a fee: the screens show it as claiming automatically. `claimed` comes from the chain's record, whoever claimed. `waiting` names the block the slow lane opens. The claim by hand stays: while `claimableByHand(state)`, `rest.withdrawalProof` gives `withdrawal` and `proof` for `api.tx.venueSettlement.claimWithdrawal(snapshot_id, withdrawal, proof)`, signed by the wallet.

**Exit proofs** (ruling 76). `exitProofs({ chain: exitChain(api, pallet), account })` reads `HighestLive`, its `Snapshots` record, `VenueEndpoints.archive_url`, the `Allowlist` and the account's `DepositLog` at the finalised head, fetches `<archive_url>/snapshots/<id>/ledger.scale`, refuses a ledger whose root is not the chain's `balance_root`, and returns one set of `exit` arguments per asset, `leaf: null` for an asset deposited since the base with no leaf. They match `fixtures/exit-proof-vectors.json` byte for byte. The archive must answer the page's origin; `archive` names another copy, an IPFS gateway's for one, checked the same way. On the private testnet `archive_url` is a directory on the host, so a browser needs `archive`. Each set becomes `api.tx.venueSettlement.exit(snapshot_id, account, assetArg(asset), leaf && { leaf: { ...leaf, asset: assetArg(leaf.asset) }, index, count, proof })`, submitted while the venue is halted.

**Sponsored registration** (ruling 77). `registerWithSponsor({ rest, binding, enabled: config.sponsoredRegistration }, walletKey(main, signer), { main, proxy, expires_at })` has the wallet sign `blake2_256("venue-register" ++ genesis ++ venue_id ++ SCALE((proxy, None, expires_at)))`, wrapped, and posts `{main, proxy, scope, expires_at, signature}` to `POST /v1/sponsor/register`, the key unscoped (`scope: null`). `VENUE_SPONSORED_REGISTRATION` is off by default: the endpoint comes in a later venue release, so a gateway without it answers 404, and the call fails with `SPONSOR_MISSING`. Keep `expires_at` a few minutes of blocks ahead. The registration shows on chain, `Accounts(main)` and `ProxyOwner(proxy)`, once final.

**Any origin** (ruling 75). Local work keeps `VENUE_GATEWAY_URL=/`, the dev and preview servers forwarding `/v1`, WebSocket upgrades included, to `VENUE_GATEWAY_UPSTREAM` (`src/config/datafeedProxy.ts`). A build served from IPFS has nothing to forward `/v1`: it sets `VENUE_GATEWAY_URL` to the gateway's absolute https URL and `VENUE_RPC_URL` to the node's wss URL, and the gateway sets `gateway.cors_origins = ["*"]`, answering every origin without credentials. The session token still travels in `authorization` or the WebSocket subprotocol, never a cookie.

## For an adapter, or a mock of this layer

Everything above is added; nothing was renamed or removed. A mock that builds these types now includes `withdrawal_nonce` in what its `rest.orders()` returns, and `sponsorRegister` if it implements the whole `VenueRest`. `VenueConfig.sponsoredRegistration` is optional, absent meaning off.

## Tests

Each module has its test beside it. The signer replays `fixtures/signing-vectors.json` and the API guide's worked examples, the `venue-register` message among them; the exit rebuilds `fixtures/exit-proof-vectors.json` byte for byte from its own encoder, tree and arguments; the pallet reads run against polkadot.js codecs typed as the pallet's storage. Tests that handle addresses run in the node environment. The fixtures are the venue repository's, GPL-3.0-or-later (`fixtures/README.md`).
