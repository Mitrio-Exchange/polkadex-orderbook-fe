# Build and serve the orderbook through IPFS

## 1. What this release supports

`yarn build:ipfs` produces `dist-ipfs/`, a static frontend directory. Validators
can pin the same directory on independent IPFS nodes. The browser still needs
the venue gateway and settlement RPC for live data and transactions. Pinning
the frontend does not run the matching engine or verify a node's history.

The release uses hash routes, for example `/#/wallet/activity?tab=orders`.
The gateway receives only the document path, so reloads require no SPA fallback
or route-rewrite service. Scripts, styles, icons and install metadata use
relative paths. The hosted build continues to use its existing URLs.

## 2. Choose an isolated browser origin

Serve the app through an HTTPS IPFS subdomain or a dedicated HTTPS domain with
DNSLink. Do not direct wallet users to a shared `/ipfs/<CID>/` or `/ipns/<name>/`
path gateway: unrelated apps there share the same browser origin. The IPFS
build displays an explanation instead of mounting the wallet providers on those
paths. It never redirects a wallet to a guessed gateway.

Assets are portable under a directory prefix, including a dedicated site's
`/app/`. Portability does not make a shared path gateway suitable for wallet use.
The path check recognizes common gateway paths, not every possible server
configuration. Operators must keep untrusted applications off the chosen origin.

Browser storage, device keys and Web Locks are scoped to the origin:

1. Keep the old site available when publishing a release on a new origin.
2. Check unresolved trades on the original site. A blank record on a new site
   does not prove the old request failed. Do not resubmit it there.
3. Keep supported key backup, restore and revocation paths available. Do not
   copy signed request bodies to support services or analytics.
4. Explain that another gateway or a new CID subdomain can require device setup
   again. There is no automatic cross-origin key or recovery transfer.
5. A stable dedicated domain can retain browser storage across releases, but its
   operator still controls which frontend users receive. Publish the release
   CID separately so users and other validators can identify the pinned content.
6. For a saved key-removal request, use **Save request file** on the old site
   before leaving. On the new isolated origin, select the owning wallet, open
   **Trading accounts**, expand **Saved request file**, and choose the file.
   Review the wallet, key and request hash, then choose **Use file and check**.
   The new site must use the same genesis, venue ID and pallet settings; its
   configured node reads the result afresh. This step needs no local trading
   key, fee estimate or signature. Keep the old site available: other pending
   operations and keys do not move, and locks do not span origins.
7. If a removal check needs another historical node, expand **Check with
   another node**, paste that operator's secure WebSocket link, then choose
   **Check with this node**. The frontend checks chain and finalized venue
   identity before reading wallet records. The link is used for that bounded
   search only; the main status button still uses the app's configured node.
   A validator can offer its own historical RPC without a central relay or
   changing the frontend bundle. The node must accept this app's WebSocket
   origin and retain the required block bodies and event state.

See the official [gateway origin-isolation guidance](https://docs.ipfs.tech/concepts/ipfs-gateway/#resolution-styles).

## 3. Configure a static release

Use Node 22 and a clean checkout of the reviewed commit:

```sh
yarn install --frozen-lockfile
cp .env.ipfs.example .env.ipfs.local
```

Edit `.env.ipfs.local` before building. The template contains deliberately
unreachable example endpoints and a placeholder genesis hash. Replace them with
the intended deployment's verified values, together as one configuration.

| Setting | Requirement |
|---|---|
| `VENUE_GATEWAY_URL` | Public absolute HTTPS base, without `/v1`, credentials, query or fragment |
| `VENUE_GATEWAY_WS_URL` | Empty to derive from HTTPS, or an absolute WSS base |
| `VENUE_RPC_URL` | Public absolute WSS settlement RPC |
| `VENUE_GENESIS_HASH`, `VENUE_ID`, `VENUE_PALLET` | Exact intended chain and venue identity |
| `VENUE_NATIVE_SYMBOL`, `VENUE_NATIVE_DECIMALS` | Intended runtime's native token display settings |
| `VENUE_SPONSORED_REGISTRATION` | Optional; enable only with a compatible sponsor deployment |
| `SERVER_BASE_URL`, `FAUCET_URL` | Empty; these integrations currently require a server-held credential |
| `ENABLE_FAUCET` | `false` |
| `PROJECT_ID`, `SENTRY_DSN` | Optional integrations; blank in the template |

Use a clean environment. Vite loads `.env` and `.env.local` as well as the
mode-specific files. `VITE_` aliases take precedence over bare names, followed
by `NEXT_PUBLIC_` aliases, and empty strings fall through to lower-priority
aliases. Remove conflicting aliases rather than assuming an empty value hides
them. Exported shell variables also participate in the build configuration.

IPFS builds reject relative venue endpoints, insecure sockets and enabled
proxy-dependent features. Development and preview proxies are disabled in IPFS
mode, so a local proxy cannot conceal a broken static deployment. Endpoint
validation reports key names without echoing possible credentials.

The price chart shows its existing unavailable message; live orderbook data
continues to use the venue. The faucet keeps its unavailable state. The static
build skips the app-server announcement request. Both builds serve IBM Plex
Sans and Mono from bundled WOFF2 files. Font licenses ship in `fonts/`.
The static HTML enforces a Content-Security-Policy before loading assets.
`yarn verify:ipfs` checks its position and directives. The nginx example
enforces the response header and also blocks framing. A policy in the page
cannot block framing, so the app itself refuses to open inside another page in
every build. The nginx example lists origins. Operators must add their specific indexer,
archive nodes and optional reporting host before enabling them. The portable
IPFS policy permits HTTPS and secure WebSocket connections for configured
services and for an archive node chosen during recovery.
The build keeps the product title and
description but omits a central canonical URL and central share-image URL.

## 4. Configure the venue separately

Checked against `mitra-venue` at `738a2c50efc49c2319563958bbf38217831754b8`,
in `engine/venue-engine/src/gateway/mod.rs`:

1. Expose the configured HTTP and WebSocket bases through TLS. Keep `/v1`
   routing consistent with the frontend's base URLs.
2. Configure `gateway.cors_origins` to include the frontend origin, or use the
   backend's supported `*` policy when deliberately serving arbitrary origins.
   HTTP CORS is not transaction authorization; signed venue requests remain
   required. The build cannot prove CORS is deployed correctly.
3. Treat WebSocket origin policy separately. When `check_origin` is enabled,
   `allowed_origins` requires exact origin entries. Its implementation does not
   interpret `*` as the HTTP CORS wildcard. Account for new release subdomains.
4. Verify the settlement RPC accepts connections from the intended browser
   origins. Test network identity and account permissions against the target
   runtime before allowing funded trading.

No backend change, sponsor requirement, central login or hosted recovery store
is introduced by this frontend release.

## 5. Build and verify the package

```sh
yarn test:ipfs
yarn build:ipfs
yarn verify:ipfs
```

The builder creates and checks a temporary package before replacing
`dist-ipfs/`. A failed build leaves the previous output intact and prints a
warning; do not publish that old output as a new release. Only continue after
both build and verification exit successfully.

`ipfs-release.json` records the source commit, whether the checkout contained
uncommitted changes, and SHA-256 digests of all package files except itself.
Verification rejects changed, added or missing files, symlinks, hidden files,
source maps, non-relative document assets and non-portable install metadata.

Publish from a clean reviewed commit. Hashes identify the produced bytes; this
manifest is not a publisher signature or proof that the code is trustworthy.
Release CI compares two independent tagged builds and tests the same CAR on
two offline nodes. PR rehearsals use fixture endpoints. Follow the
[operator guide](../deploy/README.md) for pins, EC2, DNSLink and rollback.

## 6. Pin with your own nodes

After configuration, review and browser qualification, use a running Kubo node:

```sh
ipfs add --recursive --cid-version=1 --pin=true --quieter dist-ipfs
```

Record the returned directory CID alongside the reviewed commit. Keep it outside
the package: embedding its own CID would change the package's content. On other
validator nodes, substitute that exact CID:

```sh
ipfs pin add <RELEASE_CID>
ipfs pin ls <RELEASE_CID>
```

Serve that CID through an origin-isolated gateway. Open its directory root with
a trailing slash, followed by `#/markets` or the desired route. No single public
gateway or commercial pinning service is required. Keep multiple copies pinned
and reachable; publishing a CID alone is not an availability guarantee.

The build commands never contact an IPFS daemon or publish automatically.
See the official [Kubo CLI reference](https://docs.ipfs.tech/reference/kubo/cli/)
and [CIDv1 guidance](https://docs.ipfs.tech/how-to/best-practices-for-ipfs-builders/).

## 7. Qualify the deployment before release

1. Open Markets, a trading pair, Activity and the legal pages directly. Reload
   each URL. Check browser Back/Forward and a legal link opened in a new tab.
2. Open a lazy route such as Bridge. Check that its extra JS chunk loads from
   the same package, including when the app is below a directory prefix.
3. Verify no `/api/announcements`, `/datafeed` or `/faucet-api` request is sent
   to the static host. Check that absent features explain their state.
4. Verify the shared path-gateway notice appears before any wallet provider
   mounts. Use a separate origin for the actual wallet checks.
5. Test the supported desktop and mobile wallet browsers for secure-context
   support, writable local storage and Web Locks. A browser missing a required
   capability must explain the block, not send an unrecorded order.
   From a market on a phone with no available wallet, copy the market link in
   Get a wallet. Paste it into the wallet browser and verify the origin, release
   directory and market. The URL carries only the Simple market route after
   the hash. Use the optional draft file to restore the side, amount and units.
6. Exercise reviewed device setup, a lost trade reply, reload, two tabs, a
   gateway restart and a status check on the same origin. Do not automatically
   replay a write or infer failure from missing recent history.

7. Qualify removal request export/import between two isolated origins with the
   same network settings and independent RPC endpoints. Check unknown, success,
   finalized failure and pruned-history outcomes. Confirm wrong-wallet and
   wrong-network files are refused, and that import never signs or broadcasts.
   The file is public request data, not an encrypted key backup. See
   [increment 10](UX-IMPLEMENTATION-10.md) for the format and review checklist.
8. Test **Check with another node** with the configured RPC offline, a wrong
   chain, another venue on the same chain, inconsistent saved history, slow
   metadata, pruned events, Stop and navigation. Confirm the custom connection
   closes after each bounded search and the shared signing connection is
   unaffected. Full instructions are in [increment 11](UX-IMPLEMENTATION-11.md).
9. Qualify deposit node choice with the same failures and trust limits using
   [increment 20](UX-IMPLEMENTATION-20.md). With optional reporting configured,
   use disposable keyed test links and inspect error and compressed replay
   traffic. Confirm input masking, diagnostic filtering and node-choice
   notices using [increment 21](UX-IMPLEMENTATION-21.md). Repeat with reporting
   absent; no reporting service may be required for recovery or trading.

General provider choice and verified failover, portability for other pending operations,
verified expiry of never-included transactions and complete device management
remain separate increments. This package
does not establish fifth-grade comprehension or exchange usability parity;
beginner usability sessions and real wallet tests are still required.

### Q4 host-loss evidence

Use the reviewed release record and CAR from the same tagged build. Follow the [release-host verification command](../deploy/README.md) with the EC2 site and both pin origins in one invocation. It rejects repeated browser origins and checks each served directory root, stamp and file against the record. Separately verify the CID from each peer's offline block store, and record provider, peer ID and operator for each. Different URLs alone do not establish independent administration.

For each direction, start a fresh browser at the surviving origin with the company host and the other pin unavailable. Record browser/wallet versions, origin, CID, network, which services were disabled and timestamp. Open a saved deep link, reload it and open a lazy-loaded page. Check which HTTP and WebSocket services the live journey actually used. Record the outcome of each step and whether any wallet prompt appeared before the node and venue identity checks completed. Repeat from the other independent origin. Keep live transaction and finality evidence with the run on #74. X9 requires the separately authorized halted-testnet exit and a matching finalized payout.

The local browser rehearsal serves one fixture directory on two loopback ports. In each direction it blocks every request outside the surviving origin, checks a fresh load and reload of Trading risks, checks origin-local storage isolation, and completes a practice deposit. The release packaging rehearsal also serves the independently imported CAR directories from two local offline Kubo peers and checks both replicas against the release record. The saved-ledger browser rehearsal uses a simulated settlement node and wallet.
