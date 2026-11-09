# Frontend increment 17: truthful transfer progress

## Scope and outcome

Branch: `feat/ux-transfer-progress`, based on `0216b25`, the merge of PR #16
into `venue/api-scope-reasons`. PR #16's CI passed. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

Previously, the transfer flow announced success after a finalized callback or
an accepted withdrawal request. Neither observation established that the coins
were available in the destination balance. A finalized callback with missing
events could also trigger the same success message.

The form now shows signing and submission stages, then a result backed by the
evidence it actually received. Deposits separate network confirmation from the
configured trading node's progress report. Withdrawals explain that receiving
a request does not establish arrival in the wallet. A lost response remains
uncertain, with no resend control on that result screen.

This increment keeps progress only while the transfer page remains mounted.
It does not implement a saved transfer journal, cross-tab exclusion, history
recovery or a payout tracker. The page explicitly explains that limit.

## Structured UX instructions

### 1. Show what the user is waiting for

1. Preserve increment 16's exact amount, capacity and fee checks. Keep the
   explicit submit button and guard duplicate clicks synchronously. Freeze
   coin, direction and amount while submission is running.
2. Start with **Getting ready to move your coins...** Read the asset and chain
   connection before opening the deposit wallet. Bound deposit preparation to
   ten seconds. A late read after the deadline must not open the wallet.
3. Before deposit signing, compare the connected RPC's genesis hash with the
   deployment configuration. A mismatch stops the operation before signing.
   This is a consistency check against the RPC, not independent finality
   verification or proof that the endpoint is honest.
4. At signing, say **Check this transfer in your wallet.** Keep the wallet as
   the signer for both directions. A withdrawal signs its existing domain-bound
   message; it does not use the device's trading key to move funds.
5. After deposit signing, say **Waiting for the network to confirm this
   transfer...** For a signed withdrawal request, say **Waiting for the trading
   node to answer...** Do not label a signature or an in-block callback as
   completion.
6. Recheck the initiating wallet/page identity immediately before signing and
   immediately before sending. A delayed wallet response after navigation or
   an account change must not send. Ignore late results belonging to the
   previous form. Once a request has been sent, leaving cannot cancel it.

### 2. Establish the deposit receipt

1. Send the signed extrinsic once. Retain its transaction hash for the result.
   Bound the subscription wait to 45 seconds and release it on completion or
   timeout, including when its unsubscribe function arrives late.
2. Require a finalized block, the submitted transaction hash and a valid
   transaction index. Consider only events for that extrinsic's phase.
3. Require exactly one `system.ExtrinsicSuccess`, no failure, and exactly one
   configured-pallet `Deposited` event. Match the event's wallet by decoded
   account bytes, asset identity and exact smallest-unit amount. Read its
   positive u64 ingress nonce without converting it to a JavaScript number.
4. Only that matching receipt permits **The network confirmed this transfer
   went through.** Keep this sentence visible if the later trading-node read
   fails. A read failure cannot undo already observed chain confirmation.
5. An exact finalized `ExtrinsicFailed` without contradictory success/deposit
   events permits **The network refused this transfer. A network fee may
   still apply.** Returning to the form preserves the amount for correction.
6. Missing, mismatched or contradictory events, dropped/usurped/invalid status,
   a lost socket and a timeout all produce an uncertain result. None proves
   that a submitted transfer failed or can safely be repeated.

### 3. Check the trading node without signing again

1. After the exact deposit receipt, read the configured node's public
   `GET /v1/healthz`. Compare its safe integer `last_ingress_nonce` with the
   receipt's exact nonce. Do not add a session or signature to this public read.
2. While reading, say **Checking with the trading node...** If its reported
   nonce is lower, say **The trading node has not reported this transfer yet.
   Check again in a moment.**
3. If its nonce reaches the deposit, say **The trading node reports this
   transfer was added.** Also show **This is the node's report. Check your
   funds before trading.** Do not call this an independently verified balance
   or present a green promise that a new order will succeed.
4. Bound each read, including its response body, to five seconds. Reject
   malformed or unsafe-number health data. A failed read says **We could not
   check the trading update. This does not mean the transfer failed.**
5. Offer **Check trading update** for waiting/failed reads. It only repeats
   that public read. Disable it during a check and suppress duplicate clicks.
   Never resend a deposit or place a trade from this action.
6. Poll a waiting result every five seconds for at most one minute from the
   mounted tracker. Stop automatic polling on a read failure or applied report.
   Keep manual checking available after the polling window; elapsed time is
   not proof of failure. Do not refresh automatically on focus/reconnect.
7. Bind the tracker to the wallet, configured genesis hash, venue ID, pallet,
   gateway URL and receipt. Abort/ignore stale reads when that context changes.
   Do not interpret a replacement gateway's nonce as the old node's report.

### 4. Keep withdrawal stages truthful

1. Preserve the backend's withdrawal nonce counter and wrapped wallet-signature
   format. Call the context guard before signing and again before its POST.
2. Bound the sent POST and body read to 45 seconds. An accepted, logged reply
   with no rejection says **The trading node received your request. This does
   not mean the coins have reached your wallet.**
3. Follow with **Go to your transfers to collect coins when they are ready.**
   Link **View transfers** to the existing activity/claim flow. Do not invent
   an arrival time, promise automatic claims or mark the payout complete.
4. Distinguish a known refusal from a transport failure, malformed reply or
   log failure. The latter remain uncertain. A wallet refusal before sending
   keeps the entered amount and explains that this transfer was not sent.
5. Preserve the existing protocol-safe retry only for an explicit `bad_nonce`
   response: that response says the attempt did not reach the log. Read the
   withdrawal counter again and ask for a fresh signature once. Do not extend
   this retry to timeouts or other uncertain responses.

### 5. Give the result useful next actions

1. Show the exact entered amount and coin. Make a deposit's transaction hash
   selectable and offer **Copy transfer reference**, including a clipboard
   failure message and manual-selection fallback.
2. Keep **View your funds** and **View transfers** available. Use existing
   router links, which work with both hosted and IPFS hash routing.
3. On uncertainty, say **We could not confirm what happened. Check your
   records before sending any more coins.** Add **Do not send this transfer
   again based on this screen.** Omit **Back to transfer** for that result.
4. On a confirmed deposit, received withdrawal request or definite refusal,
   allow an explicit return to the form. Clear the amount only after a confirmed
   deposit or received request; keep it after a definite refusal. Returning
   itself must never submit anything.
5. Explain the page lifetime: **Keep this page open. These details are not
   saved after you leave or reload.** The uncertain-result block applies only
   to this mounted form. Navigation, reload and another tab can open a new
   form; durable protection remains required follow-up work.

## Backend compatibility and decentralization

| Evidence checked | Implementation consequence |
|---|---|
| Settlement `pallets/venue-settlement/src/lib.rs::deposit` and `do_deposit` | The main wallet deposits positive u128 units. Registration, halt, asset enablement, preservation, pool cap and pending limits remain runtime decisions. |
| Settlement `Deposited { main, asset, amount, ingress_nonce }` | Establish this transfer's identity with all four event fields and its extrinsic phase, rather than accepting any finalized callback. |
| `engine/venue-core/src/state/shared.rs::deposit` and `state.rs` ingress application | The engine applies deposits in ingress order and advances its nonce after successful application. This explains the progress comparison; it does not authenticate the public health reply. |
| `engine/venue-verifier/src/health.rs::Health::to_public_json` | Public health has only role, last_ingress_nonce, chain_lag, order_entry_open and fatal. It has no wallet-specific deposit receipt, genesis hash or pallet binding. Internal health fields cannot be assumed available publicly. |
| Existing `src/venue/wire.ts::parseHealth` | Reject unsafe integer nonces instead of rounding a large JSON number into apparent progress. Such a read remains unknown. |
| Polkadot.js result/event filtering | Match txHash, txIndex and ApplyExtrinsic phase. Alternate SS58 encodings of the same account remain equivalent. |
| Backend withdrawal API and frontend `withNonce` | Keep the signed withdrawal contract and independent counter. Only a known nonce refusal gets the existing once-only retry. |
| Existing activity and claim routes | A received request is not a `WithdrawalClaimed` receipt. This increment links to existing collection controls without changing the claim protocol. |

No central account, custody service, database or new API is added. The wallet
retains signing authority. Public progress reads need neither a trading key
nor a hosted frontend server. Validators and other operators can serve the
same static package from independent IPFS nodes using the existing deployment
configuration. These observations still require live configured chain and
venue endpoints; IPFS distributes the interface, not live balances or the
matching engine's execution.

The chain receipt is checked against the connected RPC's data. This is not a
browser light client or independent finality proof. The public health response
is weaker still: it cannot independently bind a claimed ingress position to
the intended chain/venue or wallet. UI wording deliberately attributes that
claim to the node. A real trading-balance read and normal order checks remain
necessary before trading. This increment adds neither automatic failover nor
a new privileged default operator.

## Self-review findings

- The fastest mistaken assumption was that public health included internal
  identity fields. The backend's actual five-field public serializer was
  checked, tests use that shape, and the guide/UI label the result as a node
  report rather than verified credit.
- A finalized callback alone did not identify the deposited coins. Tests now
  include transaction phase, matching event data, an alternate SS58 encoding,
  missing success, duplicates and contradictory/mismatched evidence.
- Initial network preparation could wait forever. A failing regression drove
  the ten-second deadline and verified that a late connection cannot sign.
  Wallet interaction itself is not timed out and then allowed to send later.
- A later node-read error must not become a transfer failure. Rendered tests
  keep the confirmed network result visible across failed and successful reads.
- Confirmation wording initially continued asking for a node check even after
  one completed. It now states only the established network result. Withdrawal
  wording also avoids claiming to know whether a payout has already arrived.
- A test's default trading balance was zero, so it never exercised the intended
  withdrawal click. It now explicitly starts with funded exact balance text.
  A fetch-timeout test also needed the stable fixture implementation rather
  than a mock's cleared implementation accessor.
- Copy tests caught vocabulary and syllable-density issues. The words were
  simplified; the grade-level checks were not relaxed.
- The maintained external learnings files and OFE checkout were unavailable.
  The tracked learnings file was compared across PR #16's merge with no changes.
  Relevant notification, limits, identity and transfer-stage guidance was read.

## Validation and remaining work

Validation passed:

- Full preflight: repository guards, TypeScript, 163 Vitest files / 2,408 tests,
  six Node IPFS package tests and the hosted production artifact check (17 files).
- Static IPFS build and independent verification: 20 files. The fixture build
  records the base commit plus uncommitted changes; it is not a configured
  clean release for publication.
- After the final withdrawal wording refinement, 453 affected copy, form and
  transfer tests passed again. Both final hosted and IPFS artifacts contain
  that wording. No behavior changed after the full preflight.

Focused coverage includes real service signing and nonce behavior,
receipt-shaped callbacks, bounded/non-cooperative reads, wallet changes,
rendered stages, read-only refresh and uncertain results. No test submits a
real transaction.

Existing advisory output still reports the missing `@polkadot/ui-settings`
peer, absent OFE checkout, dependency bundler warnings and large chunks. These
did not fail preflight and were not changed in this increment.

The next transfer increment should add a wallet/deployment-scoped durable
request journal before sending, cross-tab exclusion, bounded finalized-history
recovery and explicit import/export for another origin. Balance equality alone
must not clear an uncertain attempt. Keep signed payloads and secrets out of
shareable recovery files. Independently verified trading-credit receipts need
backend evidence beyond today's public health counter.

Withdrawal preparation retains the existing session/catalogue/nonce read
behavior; this increment bounds its sent POST, not every preceding read. The
existing generic claim helper, claim receipt checks and automated payout
tracking remain separate work. So do first-use setup, exact wallet remainder
and bridge amount handoff. Before release, qualify the result panel with real
wallets, delayed finality, dropped connections, claims and narrow screens on
hosted and isolated IPFS origins. No funded transfer, deployment or IPFS
publication is performed by this increment's validation.
