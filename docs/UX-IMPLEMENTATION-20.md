# UX implementation 20: check a saved transfer with another node

Status: implemented locally for review, based on merged PR #19,
`2a4a9bcd10587f5833d5c68978d9fe915a540e86` on `venue/api-scope-reasons`.
Backend reviewed at `738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal

A transfer can remain unresolved when the configured chain node is offline
or has pruned older history. Give the user a direct way to continue checking
through another node, including one operated by an independent validator.

This completes the deposit archive-node choice follow-up from increments 18
and 19. It builds on the existing saved reference and public recovery file;
it does not create another transfer or change the main trading connection.

User instructions:

1. Open the saved transfer and try **Check this transfer**.
2. If needed, open **Check with another node**.
3. Paste a secure link for a node you trust that keeps older history.
4. Choose **Check with this node**. No wallet approval is needed.
5. Use **Stop search** to pause. The saved progress stays in this browser.
6. Keep checking until there is a result. No match does not mean failure.

## 2. Screen instructions

1. Keep the standard **Check this transfer** or **Keep searching** button as
   the primary path. Place the optional node form just below its Stop control.
   Beginners can use the normal flow without learning node configuration.
2. Explain that a node reads the chain and that some retain older history.
   State that the device will connect to the chosen node and that matching
   network details does not prove the node's answers are true.
3. Accept an explicitly entered secure WebSocket link. Reject blank input,
   insecure or non-WebSocket schemes, credentials, fragments, internal
   whitespace, backslashes and more than 2,048 characters. Trim outer spaces.
   Permit paths and query parameters required by real node providers.
4. Validate input in the form, hook and service boundary. Show a short inline
   correction for an invalid link; do not open any connection in that case.
5. Connect only on **Check with this node**. Opening the section, typing,
   importing a reference and reloading must not start a custom-node check.
6. Disable the input and both check actions while a search runs. Keep Stop
   and the withdrawal route available; do not offer a resend or reset.
7. Show the chosen hostname, without the full path or query. Say "Node chosen
   for this check", since selection is not evidence that a node returned a
   result. The journal may already contain a result from another tab.
8. Keep custom URLs only in temporary form/request memory. Clear the form on
   wallet/request changes and page exit. Do not save them in browser storage,
   journals, recovery files or global connection settings. Add no URL-bearing
   analytics events; provider-level diagnostics still need the release review
   noted below.
9. Preserve the chain result if connection cleanup fails. Show a separate
   cleanup message, keep acknowledgement available for resolved transfers,
   and tell the user to close the page if closure cannot be confirmed.
10. Keep errors and source labels scoped to the current wallet and request.
    An older check must not label a new request or reset a new wallet's UI.

## 3. Data and connection instructions

1. Use a dedicated API/provider created only when the locked journal check
   actually needs a lookup. Missing, corrupted or already resolved records
   must not open a custom connection.
2. Disable provider automatic reconnection. Reuse one connection across the
   pages of this explicit search, and expose only `check` and `close` to the
   caller. Do not register the connection in the app's shared RPC cache.
3. Use the existing deposit journal and Web Lock. A custom node must not create
   another namespace that permits another deposit for the same saved request.
4. Allow at most 16 pages per action, with at most 16 block bodies per page.
   Preserve the existing 10-second history-reader deadline. Add a 15-second
   outer page budget that includes connection readiness on the first page.
5. Race connection readiness against cancellation. A provider that never
   resolves must not hold the deposit journal lock after Stop or timeout.
   Ignore late readiness and late RPC results before further work or writes.
6. Match the configured chain genesis and finalized runtime venue ID before
   scanning history. Reuse canonical anchor and saved-cursor checks. Missing
   metadata, a different venue, an older node or conflicting hashes are failed
   reads; do not erase prior progress to make a different node appear usable.
7. Match the signed transaction hash, wallet bytes, exact configured pallet
   and deposit method, asset and atomic units. Require the matching finalized
   event phase and receipt. A file's ticker and decimal hints remain untrusted
   display data, as documented in increment 19.
8. Save each completed page and allow Stop between pages. A missing match,
   absent recent log or unchanged balance remains unknown.
9. Close the connection in the hook's `finally` path on success, work limit,
   failure, Stop, wallet change or unmount. Make cleanup idempotent and limit
   its wait to five seconds. A cleanup timeout cannot undo a saved result.
10. Show only allowlisted application copy for transport errors; raw provider
    errors can contain keyed URLs. Keep timeout, identity, storage and cleanup
    errors truthful without exposing the raw endpoint.
11. Do not fall back automatically. A new custom-node attempt requires a new
    click. The normal check button always selects the configured node again.

## 4. States and acceptance criteria

| Situation | Required behavior |
|---|---|
| Default node works | Existing primary check remains sufficient |
| Default history read fails | Alternate-node form remains reachable |
| Link invalid | Inline error; no API/provider connection |
| User types but does not submit | No network operation or stored preference |
| Connection stalls | Bounded error; request preserved; late readiness ignored |
| Genesis, venue or history mismatches | Failed read; prior cursor unchanged |
| Custom search runs | Chosen host and Stop visible; URL field disabled |
| Stop or wallet/page change | Abort reads, release journal lock and close connection |
| Work limit reached | Keep cursor; require another explicit action |
| Exact finalized receipt found | Existing resolved transfer and acknowledgement |
| Disconnect throws or never resolves | Separate cleanup error; saved result retained |
| Another request appears | Old host/error labels do not apply to it |
| Reload | Saved request remains; custom link is blank; no automatic connection |

## 5. Backend and decentralization review

| Backend source | Contract used |
|---|---|
| `pallets/venue-settlement/src/lib.rs`, `deposit` | Signed main wallet, exact asset and u128 amount |
| Same pallet, `Deposited` event | Main wallet, asset, amount and ingress nonce in the correct extrinsic phase |
| Same pallet, `Config::VenueId` | Finalized runtime constant distinguishes settlement instances on one chain |
| Same pallet, pruned `DepositLog` | Recent-log absence cannot establish non-inclusion or failure |
| `docs/engine/deployment.md`, archive-node guidance | Historical block state must remain readable; retained bodies and events are needed for receipt checks |

No backend RPC, gateway API or authentication changes are required. This path
reads chain history directly and never calls a sponsor, central receipt
database or hosted recovery service. Operators can serve the static frontend
from IPFS and expose their own secure archive RPC, subject to browser origin
and transport policies.

The chosen node is a chain-history source, not a trading gateway. It cannot
change where orders, fees, balances or wallet submissions go. The receipt's
later trading-credit progress still uses the configured trading node and is
labeled as that node's report.

Matching RPC responses is not independently verified consensus. A malicious
RPC can report consistent but false history. This sprint adds provider choice
without claiming a light client, finality proof, operator reputation check or
authenticated token metadata. Only performing the requested reads establishes
whether the node can currently serve that history.

## 6. Implementation review order

1. `src/lib/network/recoveryNodeUrl.ts`: shared strict secure-link parser.
   Removal and deposit wrappers retain their own plain-language error copy.
2. `src/core/utils/orderbookService/venue/recoveryNodeConnection.ts`: shared
   isolated provider construction, manual connection and synchronous-failure
   handling. The existing removal module re-exports its established API names.
3. `src/core/utils/orderbookService/venue/depositNode.ts`: lazy connection,
   journal check, bounded readiness, cancellation and idempotent bounded close.
4. `src/core/utils/orderbookService/venue/service.ts`: separate `depositNode`
   factory alongside the existing configured deposit reader.
5. `src/core/hooks/useDepositRecovery.ts`: explicit per-job choice, page limit,
   cancellation, cleanup and wallet/request-scoped source/error state.
6. `src/components/wallet/DepositNodeChoice.tsx`, `DepositRecovery.tsx` and
   `src/copy/depositRecovery.ts`: optional form, source disclosure, inline errors
   and preserved recovery/withdrawal controls.

## 7. Self-review and validation

Self-review findings:

1. Wrapping only the outer check in a timeout would leave its underlying
   journal lock held by unresolved connection readiness. Race readiness too.
   Tests cancel both readiness and block reads, then successfully acquire the
   same journal lock for a new explicit check.
2. A provider's `connect` method can throw synchronously despite its promise
   interface. The test failed before the shared connection helper fix. Return
   a rejected readiness promise while retaining the API for cleanup.
3. Cleanup can also throw synchronously or never resolve. Catch both forms
   and bound the wait; never lose a proven result because disconnect failed.
4. A hostname is the chosen source for an action, not proof of success. Keep
   the label accurate even when the stored result needs no new network read.
5. An older action's hostname or cleanup failure must not attach to another
   transfer. Scope that state by wallet/config identity and transaction hash.
6. Sharing the parser and transport avoids two drifting security policies.
   Existing removal parser, connection and reader tests remain part of checks.
7. `URL.hash` is empty for a trailing `#`, but WebSocket URLs forbid even empty
   fragments. Two failing parser tests exposed this inherited edge case.
   Reject literal fragment delimiters before normalization in the shared parser.

The new parser/reader and hook tests were observed failing before implementation.
Rendered tests failed while the optional node form was missing. The service
integration test uses actual Polkadot codec field shapes: the configured node
fails its history read, a separate archive reader finds an older receipt, the
shared connection remains unchanged, and there is one original submission and
no gateway fetch. Browser tests use the real recovery hook and Transfer page.

Final validation passed with Node 22 and the example test configuration:

| Check | Result |
|---|---|
| Full `scripts/preflight.sh` | Passed |
| Vitest | 172 files, 2,594 tests passed |
| TypeScript and repository guards | Passed |
| Node IPFS package tests | 6 passed |
| Hosted production artifact check | 17 shipped files checked |
| Static IPFS build and separate verification | 20 files verified |
| Whitespace and documentation paths | Passed |

IPFS validation used fixture configuration and records the merged base plus
uncommitted changes. The unchanged advisories are the missing
`@polkadot/ui-settings` peer, absent OFE checkout, dependency annotation/eval
warnings and large chunks. No manual live-browser or funded-transfer testing
was performed.

The maintained UX learnings copies at the documented paths were unavailable.
The whole tracked file was compared against the merged base with no changes;
state/failure and account-identity rules were reread. The upstream check reported
the missing OFE checkout. Pre-existing backend documentation edits were preserved.

## 8. Remaining work and release qualification

1. Qualify desktop and mobile wallet browsers on two independent IPFS origins
   with operators' secure archive nodes. Verify origin policies, historical
   metadata across runtime upgrades, long outages and pruned event state.
2. Exercise wrong genesis/venue, stalled connection, conflicting cursor,
   Stop, navigation, wallet changes and failed cleanup on real devices. Confirm
   no new wallet prompt and no automatic switch of trading connection.
3. Test beginner comprehension of node choice, source trust and unresolved
   results. Check keyboard access and narrow screens with long node links.
   Inspect provider diagnostics with deployment telemetry enabled: the installed
   WebSocket provider can log connection-construction errors. UI error sanitation
   and masked inputs do not establish that all dependency diagnostics scrub
   keyed URLs; this sprint does not add a global telemetry sanitizer.
4. Define transaction-lifetime and nonce/non-inclusion evidence before offering
   a remedy for never-broadcast, dropped or expired deposits. No local reset or
   resend is justified solely by a search that found nothing.
5. Continue durable withdrawal request/claim tracking and independently verified
   credit evidence as separate work. General node settings for writes need
   their own verified binding and cache invalidation design.

No live funds were moved and no deployment or IPFS publication was performed.
Builds using fixture configuration are validation artifacts, not operator
release bundles. Starting this sprint does not submit its PR.
