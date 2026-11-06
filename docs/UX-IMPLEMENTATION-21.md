# UX implementation 21: keep recovery node links out of error reports

Status: implemented locally for review, based on merged PR #20,
`d2625073c6479c4bd8e29cb23510f534ae2fe468` on `venue/api-scope-reasons`.
Backend reviewed at `738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

People can choose an independent node when checking a saved transfer or device
removal. Some node links carry access tokens in their path or query. Keeping
those links out of the screen and recovery file is insufficient: the installed
WebSocket provider can put the full link in a diagnostic error.

This increment addresses the reporting gap identified in increment 20. It
does not add a central recovery service or require reporting to use the app.

User instructions:

1. Open **Check with another node** when the normal check cannot help.
2. Read the trust explanation and paste a secure link for a node you trust.
3. Show these short sentences beside the field: "This app hides node links in
   error reports." and "The node still sees your connection."
4. Choose **Check with this node**. Keep the usual Stop control available.
5. Keep the saved request if the result is unknown. Do not send it again.

## 2. Screen and accessibility instructions

1. Use the same privacy words for deposit and device-removal recovery. Keep
   them in `src/copy/recoveryPrivacy.ts` and run the existing copy checks.
2. Put the notice inside the optional node section, before its input. Keep the
   standard check as the primary action; beginners need not choose a node.
3. Associate the notice with the input using `aria-describedby`. Append the
   inline validation error to that description when the link is invalid.
4. Preserve the existing explanation of node trust. Privacy filtering does
   not prove a node's answers, authenticate its operator or verify consensus.
5. Preserve the explicit-click requirement, temporary link memory, hostname
   label, wallet/request isolation and bounded connection cleanup. Do not add
   a saved endpoint preference, automatic failover or a new wallet prompt.

## 3. Reporting implementation instructions

1. Keep Sentry dynamically loaded only when `VITE_SENTRY_DSN` is configured.
   An operator can leave it empty. Trading and recovery must work without it.
2. Filter the final outgoing envelope before passing it to the SDK's fetch
   transport. Cover envelope headers, item headers and JSON payloads. SDK
   hooks that run earlier are insufficient for fields added later.
3. Replace an entire string containing a WebSocket link with
   `[node link hidden]`. Removing only the hostname can leave a path or token.
   Remove properties whose names contain such a link too.
4. Recognize `ws:` and `wss:` without case sensitivity, percent encoding,
   escaped JSON slashes, Unicode escapes and common HTML colon encodings.
   Use at most four decoding passes for detection; never send decoded text.
   Text still changing at the decoding limit is hidden conservatively.
5. Clone bounded JSON data without changing the application's Error, request,
   span or scope. Inspect descriptors instead of invoking getters or `toJSON`.
   Reject cycles, opaque objects, non-finite values and uninspectable data.
6. Bound each inspected tree to depth 16 and 4,000 visited values. Bound each
   container's property count against the remaining budget and each string or
   key to 65,536 characters. Drop an unsafe JSON item; drop an envelope with
   unsafe headers. Never pass an unchecked subtree on failure.
7. Allow reviewed JSON item kinds only: errors, transactions, spans, logs,
   metrics, sessions, client reports and replay metadata. Drop attachments and
   unreviewed item kinds until their collection and privacy policy is defined.
8. Disable console breadcrumbs and reject manually added console breadcrumbs.
   Preserve useful non-console UI breadcrumbs when they pass inspection.
9. Filter replay custom diagnostic events before buffering and compression.
   Drop replay console frames; scrub other custom frames with the same rules.
   Keep text/input masking, media blocking and disabled network-body capture.
10. Preserve already filtered replay recording bytes at the transport boundary.
    They are compressed and cannot be inspected as ordinary JSON. The replay
    callback and masking configuration are required parts of this protection,
    not interchangeable alternatives to transport filtering.
11. If reporting initialization fails, log a fixed message with no raw Error
    argument. Do not let reporting failure prevent the app from starting.
12. Keep existing sampling and collection settings. This increment does not
    enable application log collection or add new analytics events.

## 4. Acceptance criteria

| Situation | Required behavior |
|---|---|
| No reporting endpoint | No SDK import or initialization; recovery still available |
| Provider error contains a keyed link | Full message replaced; no host, path or query token in the report |
| Link is nested, encoded or used as a property name | Scrub the whole value or omit the property |
| Trace header or late metric scope contains a link | Outgoing envelope scrubbed after SDK enrichment |
| Ordinary error, trace, metric or UI breadcrumb | Useful diagnostics retained |
| Getter, cycle, opaque value or over-budget JSON item | Item omitted without invoking unsafe serialization |
| Console diagnostic | Excluded from error breadcrumbs and replay custom frames |
| Replay metadata contains a link | Metadata scrubbed; masked recording pipeline preserved |
| SDK initialization fails | One fixed diagnostic; no raw private error argument |
| User enters a custom node | Visible and screen-reader-linked privacy/trust explanation |
| Report is discarded | No change to transfer status, saved request or signing behavior |

## 5. Backend, IPFS and decentralization review

No gateway endpoint, signature, nonce, journal or chain receipt format changes
are required. The reporting filter operates on diagnostic copies, after the
application has performed its work. It neither rewrites a real node URL nor
selects an operator on the user's behalf.

Independent validators can still build and serve the static app from IPFS,
configure their own endpoints and omit reporting. The chosen archive node
remains a separate read connection. The configured trading connection and the
user's self-custody boundary remain unchanged. Optional Sentry is an external
diagnostic service, not an authority for recovery, balances or order matching.

Backend review also refined the next withdrawal increment. The identity
instructions below were corrected in increment 22 after tracing `apply_withdraw`:
the signed request nonce and the engine-assigned withdrawal counter are separate.

| Source | Observed contract and instruction |
|---|---|
| `engine/venue-engine/src/gateway/mod.rs`, `withdrawals_message` | Pending JSON entries expose asset, amount and status; leaf entries expose snapshot/index and lane state. Neither entry exposes the stable request ID. Do not match a lost request by amount alone. |
| Same file, orders read | `withdrawal_nonce` is the last accepted signed-request nonce; gaps are allowed. It is not the per-account counter assigned to withdrawal leaves. |
| Same file, `withdrawal_proof` | The existing proof endpoint returns the SCALE withdrawal leaf. Candidate leaves can be checked without inventing a new endpoint. |
| `engine/venue-core/src/state.rs`, `apply_withdraw`; `types.rs`, `WithdrawalId` | The leaf's stable `(account, nonce)` uses a separate engine counter incremented once per accepted request. Do not substitute the nonce the wallet signed. |
| Gateway `render_effect` | The write reply omits the assigned `withdrawal_id`, even though the core effect carries it. A reply sequence or tree index does not provide the missing request-to-ID mapping. |
| Frontend `src/venue/codec.ts` and `src/venue/wire.ts` | Existing decoding already exposes `withdrawal_id`. Reuse it for later request matching; decoding alone is not proof verification. |

Future instructions: persist the signed request's public identity before
sending and preserve uncertain results. Establish a verifiable mapping from
that request to the assigned `withdrawal_id` before matching an accepted leaf.
Then verify its proof against the appropriate chain commitment. Equal amounts,
larger request nonces and equal-looking counters do not establish that mapping.
Exposing the ID only in stream JSON is insufficient for a lost-reply request;
see increment 22 for the required contract and public-log alternative. No
backend changes were made in this increment.

## 6. Self-review findings

1. Input masking protects typed values, not provider diagnostics. Review of
   the installed `@polkadot/rpc-provider` found URL-bearing connection errors;
   fixtures use its actual disconnection message shape.
2. Early event hooks see opaque SDK scope objects. Treating every early event
   as plain JSON discarded valid transactions. Final-envelope filtering sees
   the normalized payload and preserves ordinary reporting.
3. The installed Sentry 10.69.0 appends metric scope attributes after
   `beforeSendMetric`. The SDK test includes that case and a URL-bearing trace
   header, so an early-hook-only implementation cannot pass.
4. Replay recordings bypass error-event processing and are compressed before
   transport. The installed SDK applies `beforeAddRecordingEvent` to custom
   events before buffering. Test its actual console-frame shape separately;
   keep DOM/input masking rather than claiming that callback sees all frames.
5. A privacy test that sees no output can pass because reporting is broken.
   The real-SDK test requires ordinary events, transactions, logs and metrics
   to survive. Its unguarded counterpart demonstrates the original leak.
6. The withdrawal stream omits a stable identity, but the proof leaf contains
   one. Increment 22 corrects the missing distinction: that identity is assigned
   by a separate engine counter, so a request-to-ID mapping is also required.

## 7. Validation

Initial tests failed for missing reporting guards and raw initialization
errors. Rendered tests failed before the privacy notices were added. The real
SDK check also exposed the early-hook transaction loss. Tests now exercise the
installed SDK's serialization with an in-memory request executor: no diagnostic
report is sent to an external service.

Final validation passed with Node 22 and the example test configuration:

| Check | Result |
|---|---|
| Full `scripts/preflight.sh` | Passed |
| Vitest | 175 files, 2,618 tests passed |
| TypeScript and repository guards | Passed |
| Node IPFS package tests | 6 passed |
| Hosted production artifact check | 17 shipped files checked |
| Static IPFS build and separate verification | 20 files verified |
| Whitespace and documentation paths | Passed |

The IPFS fixture artifact records the merged base plus uncommitted changes;
it is not a published release. Existing advisories remain: the missing
`@polkadot/ui-settings` peer, absent OFE checkout, dependency annotation/eval
warnings and large chunks.

The maintained UX learnings copies at the documented paths were unavailable.
The entire tracked copy was compared with the previous sprint commit, with no
changes; event-evidence and uncertain-state rules were reread. The upstream
check reported the missing OFE checkout. Pre-existing backend documentation
edits were preserved.

## 8. Release qualification and limits

1. On isolated hosted and IPFS origins, test supported desktop and mobile
   browsers with reporting both absent and configured. Use disposable test
   links and inspect captured error, replay and trace traffic. Exercise failed
   connections, Stop, navigation and reporting initialization failure.
2. Confirm the actual compressed replay contains no test link from the input
   or provider diagnostic. Local tests cover configuration, real custom-frame
   shape, replay envelope shape and SDK JSON serialization; they do not run a
   full browser replay recording. Requalify when upgrading the reporting SDK.
3. Confirm the new notice fits narrow screens and is announced with the field.
   Run beginner sessions to check understanding of node trust and unknown
   results. Copy checks alone do not establish fifth-grade usability or parity
   with a centralized exchange.
4. The chosen node still receives the connection. Browser developer tools and
   local provider logs may contain the original link. This change filters app
   reporting; it does not intercept the global console or hide network use.
5. This is a WebSocket-link filter, not a detector for every secret. Isolated
   tokens, protocol-free fragments and arbitrary encodings are outside its
   guarantee. Do not add raw credentials to diagnostics, attachments, HTML
   attributes or analytics. Review any new integration before enabling it.
6. Whole-string redaction and dropped payloads intentionally reduce diagnostic
   detail. No live wallet, funded transfer, external telemetry submission or
   IPFS publication is part of the local checks.
