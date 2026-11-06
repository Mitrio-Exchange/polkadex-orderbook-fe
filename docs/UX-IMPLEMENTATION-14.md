# Frontend increment 14: checked trading funds on the result

## Scope and outcome

Branch: `feat/ux-trade-result-balances`, based on `679a78f`, the merge of PR #13
into `venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

The Simple result now shows both traded coins' ready and reserved funds after
a known all, partial or zero-fill IOC outcome. The observation is read
separately from the trade reply. A failed balance check never changes the
known trade outcome or blocks Done.

The companion [MATCHING-ENGINE-WHITEPAPER.md](MATCHING-ENGINE-WHITEPAPER.md)
documents the backend's matching, verifier and settlement roles, with pinned
source references, an integer example, current trust assumptions and explicit
IPFS limits. Its backend assertions are source-reviewed, not live-deployment
or independent-audit findings.

## Structured UX instructions

1. Keep the trade result sentence based on the order's own reply. Do not wait
   for another endpoint to decide whether the trade happened.
2. For a known accepted IOC outcome, place **Your trading funds** below that
   sentence. Show both traded coins, each with **Ready to trade** and **In
   waiting trades**. Do not combine reserved funds with spendable funds.
3. Say **At the last check. This does not include coins in your wallet.**
   These are trading-ledger amounts, not external wallet holdings or a promise
   that nothing has changed since the read.
4. While reading, say **Checking your trading funds...** Keep **Done** usable.
   Bound the entire read, including any authentication and response body, to
   five seconds. Do not poll, retry on a timer, or refetch on window focus.
5. Read the existing authenticated balances endpoint. Require a complete valid
   response for the submitting wallet and `seq >= accepted orderId`. The
   order ID is the backend log sequence that created the accepted order.
6. Capture the wallet, trading key and market when the mutation starts.
   Changing a selected wallet or mutable market object while awaiting the
   reply must not change the result's owner or units.
7. Reject duplicate asset rows, malformed or out-of-range amounts and unknown
   metadata. Use catalogue metadata already loaded for the trade. Never start
   an unbounded metadata lookup inside the result read.
8. Keep amounts as decimal strings. Format for the coin without overstating
   spendable funds. A positive amount below display precision uses the
   existing less-than display, not a fabricated zero.
9. The backend returns the complete account ledger without pagination. Only
   after wallet, sequence and response validation may an absent traded asset
   be shown as zero. Failure, timeout and missing evidence never mean zero.
10. If the response is behind the order, say **Your funds are still updating.
    Check again in a moment.** Other read failures say **We could not read your
    funds. Your trade result has not changed.** Offer **Check funds again**.
11. A manual refresh hides the previous amounts until it completes. A failed
    refresh does not leave old amounts looking like a successful new check.
12. Reuse a current cached read session without another signature. If no valid
    session remains, open a separate session owned by this bounded read. A
    cached `bad_token` or `missing_token` response permits one new session;
    other refusals do not trigger automatic renewal loops.
13. When the trading key is locked, say **Unlock this device to check your
    funds.** Open the existing unlock flow only after **Unlock to check funds**.
    Resume only the balance read. Never allocate an order nonce, repeat a
    signed trade or change the uncertain-order journal from this action.
14. Abort a read when the result closes or the selected wallet/key changes.
    An old unlock callback must do nothing after unmount or context change.
    A challenge arriving after cancellation must never be signed.
15. If the owner context differs, hide the amounts and say **This result is for
    another wallet or key.** Do not query the newly selected wallet under the
    previous trade result.
16. Do not mount this panel for a refused or unknown trade. Preserve the
    existing history recovery path for lost replies. A balance change alone
    does not resolve which order caused it.
17. Keep the result snapshot out of the shared live-balance cache. It must not
    overwrite a newer stream observation or become input to another trade.

## Backend compatibility and decentralization

| Source checked | Constraint |
|---|---|
| `gateway/mod.rs::account_balances` | Wallet authorization and `seq`, `main`, complete `balances` response |
| `gateway/stream.rs::balances`, core `ledger.rs` | Entire wallet ledger; absent zero entries; free versus reserved |
| Core `matching.rs`, `effect.rs` | Accepted order ID is its creating log sequence |
| Gateway authentication and frontend session keeper | Authenticated reads; cancellation must not interrupt another consumer's shared session |
| Core market definitions and frontend catalogue | Exact decimals and market identity from existing configuration |

No backend migration or new endpoint is needed. The request goes directly to
the configured gateway, including from a static IPFS frontend. No central
balance database, recovery service, wallet login server or key escrow is added.
The existing chain and venue bindings remain in force.

Sequence checks establish ordering within the selected gateway's reported
log. They are not signatures, independent replay, or proof that a snapshot has
settled on-chain. Do not label these values "verified on-chain". The panel's
last-check wording is intentional.

The whitepaper distinguishes frontend distribution, historical archive
mirroring, independent verifier execution and canonical sequencing. Hosting
the frontend or an archive on more nodes does not automatically decentralize
admission ordering or ownership of the signer threshold.

## Self-review findings and fixes

- The easiest assumption was that a second balance request must be newer
  than the trade. A lagging service can return older state, so the read checks
  sequence against the accepted order and tests the behind case.
- Using the usual shared session renewal would leave authentication work
  alive after cancellation. The new read reuses only a valid cached grant,
  otherwise owns a cancellable challenge/session path within its deadline.
- Disabling a query alone does not cancel its already-running fetch. Ownership
  is part of the query key, so changing selection removes the old observer
  and aborts its signal. Rendered tests verify this behavior.
- Query caches retain old data after a failed refetch. The component explicitly
  hides rows while checking or in error, with a rendered regression test.
- Unlock callbacks can outlive their screen. Refresh checks mounted state and
  the current identity before reading; tests cover unmount and wallet changes.
- The whitepaper found documentation drift around archive versions and the
  offline proof path. It follows current executable constants and the explicit
  unimplemented-proof failure, not older optimistic prose.
- The first full suite exposed an unmocked wallet-provider import in the draft
  tests after adding the result hook. Those draft fixtures carry no result
  target; their hook boundary is now explicit. Actual balance behavior remains
  covered by the new rendered tests and the Simple result integration test.

## Validation and remaining qualification

Focused tests cover real REST payloads, exact amounts, absent rows, malformed
evidence, timeouts, aborts, cached-session reads, bounded session renewal,
mutation ownership, rendered failures/refresh/unlock and keeping Done usable.
The implementation began with failing result-reader, session, service and
rendered/hook tests before the corresponding production changes.

Final validation:

- Full preflight passed: all guards, TypeScript, 155 Vitest files / 2,217 tests,
  six Node IPFS package tests and the 17-file hosted production artifact check.
- Static IPFS build and independent package verification passed for 20 files.
  The artifact records the base commit plus uncommitted changes; it is a test
  artifact, not a clean release to publish.
- The 16-page whitepaper PDF was rendered from the Markdown source. Cover,
  content tables and reference pages were visually inspected; text bounds
  were checked across all pages.

Before deployment, exercise the real hosted and isolated IPFS origins with
the intended gateway CORS and WebSocket rules. Test a complete and partial
buy/sell, a slow balance response, token expiry, locked-device recovery and
wallet changes during checking. Verify layout on a narrow phone and screen
reader announcements. No funded trade, live deployment or pinning was done
for this increment.

Backend Rust tests were inspected for the whitepaper but not executed. Run
the backend's release suite, independent-node replay, signer failure drills
and withdrawal/exit qualification before making deployment claims.
