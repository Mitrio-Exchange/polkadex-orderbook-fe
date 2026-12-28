# Orderbook operations before beta

Use the existing monitoring host and alert router. The operations owner runs these steps on the approved infrastructure. The release package contains public settings only. Record who is on call for each role before the beta.

## Publish the service status

Run `monitor.py CONFIG SAMPLES OUTPUT` with Python 3.9 or newer once per minute from a host outside the monitored site. Set a 25-second job deadline and prevent overlapping runs. Each invocation checks all origins, publishes one complete JSON document using an atomic rename, then exits. Zero means healthy, one means at least one unhealthy or unknown reading. A configuration or publication error also exits nonzero. Alert separately if no new document appears for five minutes. Keep the last public document available when the job fails.

Create an operator-owned JSON config with the following fields. Use public HTTPS addresses. Confirm CORS, TLS and DNS independently from the browser.

| Field | Value |
| --- | --- |
| `site`, `siteCommit` | Dedicated EC2 HTTPS release origin and the 40-character commit from its approved release record. The probe fetches the release stamp and checks the root document's SHA-256. Update this commit with a promotion or rollback. |
| `gateway` | The venue's full public health URL including its API prefix and `/healthz`. Check its entry switch, fatal flag and chain lag. |
| `rpc` | HTTP JSON-RPC companion for the settlement node. Check the genesis block and synchronization through read-only methods. Separately exercise WSS from the app origin to qualify the browser path. |
| `indexer` | SubQuery GraphQL endpoint. The probe checks its genesis and indexing lag. |
| `genesisHash`, `venueId` | Reviewed lower-case 0x genesis and decimal venue ID string, taken from the release. |
| `maxLag` | Maximum acceptable lag in blocks for the gateway and indexer. The venue and indexer owners choose it against the actual block interval. |
| `maxRateLimited`, `minSponsorUnits` | Maximum HTTP 429 responses per sampling minute and minimum spendable sponsor balance in native base units. Use a decimal string for the balance. The gateway and treasury owners approve thresholds against measured traffic and expected registration cost. |

Have the existing metrics collector write a private JSON sample atomically before each check. It needs `checkedAt` (Unix milliseconds), `rateLimited` (the actual 429 count in the last minute) and `sponsorUnits` (spendable base units from the approved public sponsor account). Use gateway or reverse-proxy counters and a finalized chain read. A counter reset, missing account binding or failed balance lookup makes that reading unknown. Keep the input file separate from the published directory. A stale or absent sample turns the two metrics unknown while the uptime checks continue.

```sh
python3 deploy/monitor.py "$MONITOR_CONFIG" "$PRIVATE_SAMPLE" "$PUBLIC_STATUS_FILE"
```

Serve the output as JSON from a separate HTTPS status origin with `Cache-Control: no-store`. Allow a credential-free GET from the supported Orderbook origins. Set the release's `STATUS_FEED_URL` to that document, add the exact HTTPS origin to the host's CSP, and check it from each supported browser. The feed carries the schema version, genesis, venue, observation time and six service states. The strip shows reviewed app copy for incidents, stays quiet on a healthy snapshot and marks missing, stale or foreign status unknown. The feed has no control over trading or maintenance.

## Route the alerts

Assign a named primary and backup in the existing alert router for each role below. Let the router group repeated failures, notify on a state change and send a recovery notice. Use a separate dead-man alert for the monitor. Exercise routing with an isolated target and require acknowledgement before treating delivery as qualified.

| Signal | Owning role | First checks |
| --- | --- | --- |
| Site unreachable, wrong commit or bytes | Web operations | Compare EC2 and the pinned CID with the release record. Check DNS, TLS and the current symlink. |
| Gateway halted or lagging | Venue operations | Check entry state and lag. Coordinate with the venue owner before reopening orders. |
| RPC unavailable, syncing or wrong genesis | RPC operations | Check both RPC origins and finality. Follow the CTO's capacity sequence before adding nodes. |
| Indexer behind or wrong genesis | Indexer operations | Compare the indexer head with the approved chain and inspect the indexing job. |
| High 429 count or missing rate sample | Venue operations | Verify the collection window and affected routes. Check for a traffic surge and respect retry limits. |
| Low sponsor float or missing balance | Sponsor treasury | Verify the sponsor account and fees at a finalized block. The authorized treasury operator handles funding. |

## RPC changes and uncertain requests

Configure `VENUE_RPC_URL` and a distinct public `VENUE_FALLBACK_RPC_URL` on the same settlement network and venue. Add both WSS origins to nginx CSP. Each fresh live session checks the primary and, when necessary, the secondary. Each gets one five-second read-only attempt to check genesis, pallet, venue, sync state and a finalized head. Both connections close after probing. If neither can be verified, the wallet stays closed. Direct recovery, help and legal pages remain reachable. Recovery keeps its separately verified node flow.

During an active session a disconnect withdraws the live API. **Check both links again** reloads and starts selection before the wallet mounts. Advise the trader that a reload can discard unsaved form text. A session configured for fallback authenticates afresh and reads current state before writes. Order and cancel journals stay bound to the wallet, venue and genesis. Check a waiting request in Activity before taking further action. Never submit a replacement solely because a reply was lost.

## Opening the mainnet bridge

A mainnet build keeps the bridge closed until it has `BRIDGE_ETHEREUM_USDT_CONTRACT`, the address of our own contract on Ethereum. Set three settings together: that address, `BRIDGE_ETHEREUM_RPC_URL` (public https endpoints, separated by commas) and `BRIDGE_DESTINATION_RPC_URL` (one wss endpoint of the Polkadex mainnet). The build refuses the contract without both endpoints. It also refuses the test bridge addresses, and endpoints with a test network in their name. For any other endpoint the app checks which network it is and stays closed on a wrong one. Add each origin to the nginx CSP.

The app then still checks the chain itself. It stays closed until the Polkadex mainnet has this contract registered for USDT and the bridge fee is set on both sides. Read these three before opening: `hyperFungibleToken.tokenContracts`, `ismpParams.bridgeFees` and `feeOf` on the contract. Then send a small amount each way with a real wallet before anyone is told. Changing the settings is a new release.

## Mainnet error reporting

Configure the public browser DSN for the approved project in `SENTRY_DSN`. A mainnet release tag requires the DSN, status URL and second RPC. Authorize the reporting HTTPS origin in the hosted CSP. Configure **14 days of error retention** for this rollout and verify the actual expiry and deletion settings before enabling it. If the available service cannot enforce the period, escalate to the release owner before promotion.

Mainnet reports error counts by a fixed exception class. It sends a generated event ID, current time, environment and the reviewed class. Raw messages, stacks, wallet data, arbitrary context, provider credentials, replay and traces are omitted from the mainnet outgoing envelope. Reporting loads asynchronously. Rehearse a harmless test error on a candidate and inspect its envelope, then block the reporting origin and repeat a wallet or recovery check. Record delivery, retention and the result without capturing wallet material.

## Maintenance and incident response

1. Open the incident with UTC time, affected origin, approved commit/CID, public service states and the responsible role. Keep account data, signatures, credentials and raw request bodies out of tickets.
2. Confirm the symptom through an independent origin. For an uncertain order or withdrawal, use read-only reconciliation. For gateway or sponsor incidents notify the venue owner. The frontend maintenance page controls this build's UI. The venue owner controls order entry for all clients.
3. For a planned closure, stage a reviewed maintenance tag with the existing public profile setting `MAINTENACE_MODE` equal to the string `true` (the deployed spelling). The [release procedure](README.md) also applies to the maintenance build. Record the previous healthy CID and retain its pins. Exercise the maintenance build first on an isolated host.
4. In a fresh browser, open a trading URL. Confirm the closure message and the link to direct recovery. Open the canonical terms and privacy URLs. Existing tabs and cached releases can still run older code. Coordinate any required trading halt with the venue.
5. Restore the healthy CID through the operator switch, or promote a reviewed corrected build. Verify the actual bytes, service status and status publication. Reopen trading only after the venue owner confirms readiness. Record UTC recovery time, the incident owner and the evidence for the release decision.

To repeat the offline rehearsal in a clean checkout with the frontend and e2e dependencies installed, source the public fixture and run both browser suites. These commands use loopback hosting.

```sh
set -a
. ./.env.ipfs.example
set +a
MAINTENACE_MODE=true node e2e/node_modules/@playwright/test/cli.js test --config e2e/maintenance.config.ts
node e2e/node_modules/@playwright/test/cli.js test --config e2e/ipfs.config.ts
```

Keep #79 open until Operations records live monitoring and alert acknowledgements, the actual retention period, two compatible RPC endpoints, a mainnet maintenance rehearsal and the release owner's beta decision.
