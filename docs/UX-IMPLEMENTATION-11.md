# Frontend increment 11: check a removal with another node

## Scope and outcome

Branch: `feat/ux-removal-node-choice`, based on `d771f17`, the merge of PR #10
into `venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

The previous status error told users to use a node with older history, but
the app offered no control to do so. Users can now expand **Check with another
node** on a pending removal, enter a secure node link and explicitly run a
bounded search there. This also works when the app's configured node is offline.

This increment covers removal status only. Trading, setup, fees and signing
continue to use deployment settings. The custom connection exposes no signing
or submission method and never becomes the shared app connection.

## Structured UX instructions

1. Keep the standard **Check removal status** or **Continue search** action.
   Add **Check with another node** below it as an expandable section, so
   beginners do not have to configure a node to use the normal path.
2. Explain: "A node is a computer that reads the chain." Tell users they can
   try one that keeps older history. Keep the remedy beside the failed status
   read, including when the account-list read has also failed.
3. State that the node can see public wallet details and must be trusted.
   Explain that matching network details does not prove its answers are true.
   Do not label a genesis match as independent verification of consensus.
4. Accept an explicitly supplied `wss://` link, trimmed of outer spaces.
   Reject blank or malformed input, insecure schemes, embedded user/password
   credentials, fragments, internal whitespace, backslashes and links longer
   than 2,048 characters. Paths and query parameters may be necessary for a
   node's endpoint. Do not invent a fallback address or embed a provider list.
5. Typing, expanding the section and reloading the page perform no custom-node
   connection. Require **Check with this node**. Keep URL validation in a
   shared helper and repeat it at the service boundary.
6. Disable the form while a search is running. Keep the existing **Stop search**
   control reachable. Show the hostname used by this chosen-node action, without
   repeating its full path or query in the status/error area.
7. Use one isolated connection across all pages in this search. Give each page
   a 15-second budget that includes connection setup on the first page. Keep
   the existing maximum of 16 pages, each reading at most 16 block bodies.
8. Before sending wallet or key addresses, compare the node's genesis hash,
   check the configured pallet's storage entries, and match its finalized
   `VenueId` constant. Another venue on the same chain is also a mismatch.
9. Resume the saved cursor only after the existing canonical hash and height
   checks pass against the chosen node. An older, inconsistent or pruned node
   must not erase progress or reset the scan to hide the disagreement.
10. Keep the exact signed-transaction identity and event checks from increment
    10. Report confirmed removal only after that call's finalized success and
    matching current finalized absence. Preserve the current linked-again and
    finalized-failure states. No receipt found still means unknown.
11. Close the custom connection on success, a work-limit stop, failure, user
    Stop, wallet change or page exit. Disable provider automatic reconnection.
    Cancellation must prevent late replies from starting further reads or
    writing progress. An already in-flight read cannot be recalled.
12. Make a later attempt explicit. Never silently switch to the default node
    after a custom-node failure, sign another request or rebroadcast a write.
    **Check with this node** uses the current form value; the main status button
    and imported-file checks still use the app's configured node.
13. Keep custom links out of local storage, session storage, the removal journal
    and exported request files. They remain in transient UI/request memory.
    Clear the form on wallet/request changes and page navigation. The journal
    remains portable public identity and progress, not a provider preference.
14. If connection cleanup itself fails, report it without exposing the raw
    endpoint error. Keep the durable request/result. Do not promise that the
    connection closed or discard the status to make another attempt possible.

## Required states and actions

| Situation | User sees and can do |
|---|---|
| Pending removal, normal node works | Existing check/continue action |
| Normal node offline or history unavailable | Expand another-node option, paste a trusted link |
| Invalid link | Inline correction; no connection is opened |
| Node identity cannot be matched | Clear node-link error; request and progress kept |
| Connection or read stalls | Bounded failure; choose another link or try explicitly again |
| Search in progress | Progress, chosen hostname and Stop; form disabled |
| Search stops or reaches work limit | Saved progress; another action is needed to continue |
| Old hashes disagree or historical state is pruned | Failed read; no invented result or automatic fallback |
| Matching finalized receipt found | Existing failure, removed or linked-again outcome |
| Wallet changes or page closes | Search aborts, custom connection closes, new wallet is not reset |

## Backend compatibility and decentralized operation

| Source checked | Frontend contract |
|---|---|
| `pallets/venue-settlement/src/lib.rs`, `Config::VenueId` | Exposed runtime constant distinguishes pallet instances on the same chain |
| Same pallet, `remove_proxy`, `Accounts`, `ProxyOwner` | Owning signed origin, one key argument and consistent finalized access |
| `runtime/src/lib.rs` | u64 heights and MultiAddress signer identity remain exact |
| `engine/venue-core/src/state/v2.rs`, `ProxyRemoved` | Engine access follows ingress; removing access does not cancel waiting trades |
| `docs/engine/deployment.md`, archive-node requirement | Receipt search requires retained bodies and historical event state |

No backend code, public gateway API or authentication change is required.
Independent validators can host the static IPFS frontend and expose their own
historical chain RPC. The custom read path never depends on the venue gateway,
a centralized receipt server, sponsor or cloud account. Browser WebSocket
origin policy and secure transport must be configured by that node's operator.

The same identity check now protects the default finalized device-access reader:
genesis alone was insufficient to distinguish venues on the same chain. The
configured venue ID must be exposed at the finalized observation or reads fail.
Do not add a compatibility fallback that assumes a missing constant is zero.

This is RPC response consistency checking. It is not a light client, an
independent finality proof or a trustless provider rating. Node health, operator
identity and retention claims are not inferred from a successful network match.
Only attempting the requested historical reads establishes their availability.

## Implementation review order

1. `src/lib/account/removalNode.ts`: secure link parsing and canonicalization.
2. `src/core/utils/orderbookService/venue/removalNodeConnection.ts`: dedicated
   Polkadot API/provider, manual connect, no automatic reconnection, readiness
   failures propagated to the bounded reader.
3. `src/core/utils/orderbookService/venue/removalNode.ts`: lazy connection,
   per-page timeout, cancellation and existing locked journal checks. Only
   `check` and `close` are exposed; cleanup is idempotent.
4. `src/core/utils/orderbookService/venue/deviceAccess.ts`: chain and finalized
   venue identity before address-bearing queries; abort checks after readiness
   and finalized-head reads, before subsequent RPC calls.
5. `src/core/utils/orderbookService/venue/service.ts`: separate status-reader
   factory alongside unchanged default connection and submission routes.
6. `src/core/hooks/useDeviceRemovalRecovery.ts`: explicit per-job node choice,
   one connection reused across pages and closed in `finally`.
7. `src/components/account/RemovalNodeChoice.tsx`, `DeviceRemovalStatus.tsx`
   and `src/copy/deviceRemoval.ts`: disclosed form, source hostname, errors,
   progress and stop controls with shared plain-language copy.

## Self-review findings and fixes

- A chain match did not establish a venue match. A failing test showed another
  finalized `VenueId` was accepted and wallet queries ran. Reads now check the
  finalized constant before sending either account address.
- The old finalized helper could begin new metadata/header reads after Stop
  won a race against a slow head reply. A failing test now verifies those
  calls never start after cancellation is observed.
- Reusing the global RPC cache would leave arbitrary custom connections alive
  and couple this read to the signing path. The custom reader instead owns one
  manually connected provider, reuses it for this search and closes it once.
- A disconnect method can throw synchronously despite its promise signature.
  A failing test exposed that raw error path. Cleanup now converts both
  synchronous throws and rejected promises to the same bounded UI error and
  retains saved progress.
- A cleanup failure initially prevented the completion callback from clearing
  a key whose removal was already proven. A failing rendered test caught it.
  Cleanup errors now have their own visible state; they cannot undo the chain
  result or prevent clearing that wallet's removed trading-key selection.
- Full endpoint paths/queries should not be echoed into status messages. The
  status displays only the host; generic transport errors become shared copy.
  The URL remains editable in the form and is not written to recovery files.
- The first wording used "account", which failed the copy rules. The final
  user-facing explanation uses "public wallet details".
- Missing identity metadata is not proof of a different network. The final
  error says the app could not match the node, covering both mismatches and
  unreadable or missing identity fields without inventing a network identity.

## Validation and qualification

Identity, late-read cancellation, missing UI and synchronous-cleanup tests
were observed failing before their fixes. New endpoint/reader tests were
written before their modules. Rendered tests use the real recovery hook and
exercise explicit choice, invalid input, multi-page searches, default-node
selection, failures without fallback, Stop, unmount, wallet change and reload.

Service integration creates one original removal, loses its reply, makes the
default node unavailable and finds the 100-block-old receipt through a separate
node connection. It verifies the default connection is unchanged, one original
signature and broadcast, no extra fee estimate and no gateway request. Real
Polkadot Header, account, owner, venue-constant and event-phase codecs cross
the read boundaries. Connection tests check manual-provider construction and
readiness/transport failures against the installed API's interface; they do
not establish live WebSocket compatibility with every operator.

Final local checks used Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 146 files, 2,096 tests passed |
| Node IPFS package tests | 6 passed |
| TypeScript and repository guards | Passed through `scripts/preflight.sh` |
| Hosted production build | Passed; 17 shipped files checked |
| IPFS production build and verification | Passed; 20 package files checked |
| `git diff --check` | Passed |

The IPFS build used fixture endpoints and recorded uncommitted source changes
in its manifest. No dependency or lockfile change was needed. Existing
dependency and bundle-size warnings remain. No live wallet transaction,
visual-browser qualification, IPFS publication or deployment is claimed.

Before production, qualify supported desktop and mobile wallet browsers on
two isolated IPFS origins with independently operated secure archive nodes.
Test wrong genesis, wrong venue, missing metadata/constants, pruned events,
conflicting history, slow connection setup, Stop, wallet changes and reload.
Confirm the custom link never opens a signing prompt or replaces the trading
connection. Exercise a runtime-upgrade boundary and inspect node origin policy.
Local tests and static builds do not replace these deployment checks.

## Remaining work

1. General node/provider settings need their own verified binding and cache
   invalidation design for trading, balances, fees and writes. Do not promote
   this transient status URL into a global setting implicitly.
2. Add verified transaction-lifetime/nonce evidence before offering any action
   on dropped or never-included requests. Keep unknown distinct from failure.
3. Continue device scope renewal/editing and authoritative usage UX separately.
4. Validate comprehension with beginners: can they explain which node is used,
   what its network match proves, and why a missing receipt stays unknown?
