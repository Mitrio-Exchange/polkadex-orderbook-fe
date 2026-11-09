# The venue API layer

`src/venue/` is the app's client of the venue: the gateway under `/v1`, REST and WebSocket, and the settlement pallet's reads behind withdrawals' claims and the forced exit. The backend team maintains it and sends every API change to it as a pull request; screens reach it through hooks or an adapter, not directly. The contract is the venue repository's `docs/engine/api-guide-for-frontend.md` and `docs/engine/api.md`.

| Module | Provides |
|---|---|
| `scale.ts` | SCALE integers, `Option` and `Vec`, and a reader that consumes every byte, with a `Vec`'s compact length |
| `codec.ts` | the text forms, the requests' SCALE, the domains, `signingMessage`, the withdrawal leaf and the ledger leaf |
| `signer.ts` | the signed bodies; `keyFromPair` for a trading key, `walletKey` for the funding wallet, which signs wrapped |
| `errors.ts`, `wire.ts`, `rest.ts` | refusals by name, or by status and sentence where a gateway sends no name, total readers of every reply, a typed client of every endpoint |
| `session.ts`, `stream.ts` | sessions, and the six streams with their sequence and reconnect rules |
| `nonce.ts` | `nonceKeepers`, the two counters; `nonceKeeper` and `withNonce` |
| `claims.ts`, `chain.ts` | a withdrawal leaf's claim state, and the pallet reads behind it and the exit |
| `exit.ts` | the forced exit's arguments from the published ledger |
| `sponsor.ts` | sponsored registration with the key's limits, behind `VENUE_SPONSORED_REGISTRATION` |
| `config.ts` | the `VENUE_*` settings, each problem named by its key |

`chain.ts` takes the app's own polkadot.js `ApiPromise`, connected to `VENUE_RPC_URL`; the layer imports only its type.

## The venue at 738a2c5 (rulings 73 to 77)

**Two nonce counters** (ruling 73). `GET /v1/orders` reports `nonce`, the trading counter, and `withdrawal_nonce`; `AccountOrders` carries both (a gateway from before the ruling sends one, and then `withdrawal_nonce` is `nonce`). Keep `nonceKeepers(() => rest.orders(token))`: orders, cancels and bulk cancels take `keepers.trading`, withdrawals `keepers.withdrawal`, each through `withNonce`, which retries a stale nonce once on that counter alone. Every read of `GET /v1/orders` may be passed to `keepers.observe`.

**Withdrawals claimed for the user** (ruling 74). For each leaf of the withdrawals stream, `claimState(BigInt(leaf.amount), await claimRecord(api, pallet)(leaf))`. `claiming` means a lane is open and the venue's verifiers pay the leaf within a few blocks, unsigned and without a fee: the screens show it as claiming automatically. `claimed` comes from the chain's record, whoever claimed. `waiting` names the block the slow lane opens. The claim by hand stays: while `claimableByHand(state)`, `rest.withdrawalProof` gives `withdrawal` and `proof` for `api.tx.venueSettlement.claimWithdrawal(snapshot_id, withdrawal, proof)`, signed by the wallet.

**Exit proofs** (ruling 76). `exitProofs({ chain: exitChain(api, pallet), account })` reads `HighestLive`, its `Snapshots` record, `VenueEndpoints.archive_url`, the `Allowlist` and the account's `DepositLog` at the finalised head, fetches `<archive_url>/snapshots/<id>/ledger.scale`, refuses a ledger whose root is not the chain's `balance_root`, and returns one set of `exit` arguments per asset, `leaf: null` for an asset deposited since the base with no leaf. They match `fixtures/exit-proof-vectors.json` byte for byte. The archive must answer the page's origin; `archive` names another copy, an IPFS gateway's for one, checked the same way. On the private testnet `archive_url` is a directory on the host, so a browser needs `archive`. Each set becomes `api.tx.venueSettlement.exit(snapshot_id, account, assetArg(asset), leaf && { leaf: { ...leaf, asset: assetArg(leaf.asset) }, index, count, proof })`, submitted while the venue is halted.

**Sponsored registration** (ruling 77). `registerWithSponsor({ rest, binding, enabled: config.sponsoredRegistration }, walletKey(main, signer), { main, proxy, scope, expires_at })` has the wallet sign `blake2_256("venue-register" ++ genesis ++ venue_id ++ SCALE((proxy, scope, expires_at)))`, wrapped, the pallet's `registration_message`, and posts `{main, proxy, scope, expires_at, signature}` to `POST /v1/sponsor/register`. `scope` is the key's limits, the pallet's `ProxyScope`: `{ markets, max_order_notional, daily_notional, expires_at }`, markets as `GET /v1/markets` names them and none meaning every market, the two notionals in the quote's smallest units as bigints or decimal strings, and `expires_at` the block from which the key may no longer trade; a limit left out or null is none. A scope left out or null is an unscoped key, as before. The body carries it in the contract's form, amounts as decimal strings. `VENUE_SPONSORED_REGISTRATION` is off by default: the endpoint comes in the next venue release, so a gateway without it answers 404, and the call fails with `SPONSOR_MISSING`. Keep `expires_at` a few minutes of blocks ahead. The registration shows on chain, `Accounts(main)` and `ProxyOwner(proxy)`, once final.

**Any origin** (ruling 75). Local work keeps `VENUE_GATEWAY_URL=/`, the dev and preview servers forwarding `/v1`, WebSocket upgrades included, to `VENUE_GATEWAY_UPSTREAM` (`src/config/datafeedProxy.ts`). A build served from IPFS has nothing to forward `/v1`: it sets `VENUE_GATEWAY_URL` to the gateway's absolute https URL and `VENUE_RPC_URL` to the node's wss URL, and the gateway sets `gateway.cors_origins = ["*"]`, answering every origin without credentials. The session token still travels in `authorization` or the WebSocket subprotocol, never a cookie.

## The next venue release (rulings 80 and 81)

**Names on refusals** (ruling 80). A `VenueError` keeps the venue's name for what it refused in `reason`, beside `message`. For a 202 the core rejected, `rejection` keeps the core's `RejectReason` (`"InsufficientFunds"`), and `message` stays `rejectionText`'s sentence. For a refusal, the body's `reason`, which is also the `kind` when it is one this layer lists; a gateway at 738a2c5 sends no name, and then the status and the sentence decide the kind as before, and `reason` is that kind. `reason` is null only for a failure on this side of the wire: `network`, `malformed`, `invalid`, `locked`, `config`. A screen that words failures itself can switch on `reason` instead of matching sentences.

**The sponsor endpoint** (ruling 81). It answers 202 `{"extrinsic": "0x..."}`, taken as it is. Its refusals arrive with their names and leave `registerWithSponsor` in the words of `SPONSOR_REFUSALS`, each keeping its status, its name in `reason`, and a kind: `bad_request`, `bad_signature` and `rate_limited` are kinds already; `expired` and `expiry_too_far` are `bad_request`, `below_sponsor_minimum` is `forbidden`, `proxy_registered`, `authorisation_used` and `too_many_keys` are `conflict`, `sponsor_unavailable` is `unavailable`. A 404 stays `SPONSOR_MISSING`: the venue offers no sponsorship. Any other refusal passes on with the gateway's sentence.

## For an adapter, or a mock of this layer

Everything above is added; nothing was renamed or removed. A mock that builds these types now includes `withdrawal_nonce` in what its `rest.orders()` returns, and `sponsorRegister` if it implements the whole `VenueRest`. `VenueConfig.sponsoredRegistration` is optional, absent meaning off. `reason` is optional in `VenueError`'s constructor, so `new VenueError({ kind, message })` still builds, with `reason` null. `RegisterInput.scope` is optional, and `RegisterBody.scope` is `ScopeBody | null`.

## Tests

Each module has its test beside it. The signer replays `fixtures/signing-vectors.json` and the API guide's worked examples, the `venue-register` message among them; the sponsored registration replays `fixtures/registration-vectors.json`, the pallet's own `registration_message` for an unscoped key and three scopes, byte for byte; the exit rebuilds `fixtures/exit-proof-vectors.json` byte for byte from its own encoder, tree and arguments; the pallet reads run against polkadot.js codecs typed as the pallet's storage. Tests that handle addresses run in the node environment. The fixtures are the venue repository's, GPL-3.0-or-later (`fixtures/README.md`).
