# Frontend increment 3: reviewed device access and truthful trade results

## 1. Review this change

Branch: `feat/ux-permissions-results`. Base: frontend PR2's local remote ref
`origin/venue/api-scope-reasons`, commit
`02ae12af80fbb26ba5b5255c8409a323d8a4be4b`, which contains the Node 22 CI work.
The user's report that PR1 and PR2 CI are green is the starting point; this
increment has its own local checks and has not been published or deployed.

Read `UX.md` for the product flow. Review the implementation in this order:

1. `src/features/connect/ConnectWallet.tsx` and `DeviceSetup.tsx`: the actual
   connection flow now opens a permission review before any wallet request.
2. `src/lib/account/deviceScope.ts`: exact quote-unit conversion, one market,
   positive capped amounts, runtime-derived expiry. No float conversions of money.
3. `src/core/utils/orderbookService/venue/deviceRegistration.ts`: finalized
   setup reads, chain identity check, sponsored/direct requests and confirmation.
4. `src/core/hooks/useAddProxyAccount.ts` and `src/lib/account/pendingDevice.ts`:
   local key retention and status-only resume. Only public details enter the
   pending record. Private keys stay in the existing browser key store.
5. `src/features/simpleTrade/messages.ts`, `SimpleTrade.tsx` and
   `src/pages/History.tsx`: named refusal messages and unknown trade results.

## 2. Check the user-visible behavior

1. Connect a wallet. Choosing the wallet must not send a registration.
2. Choose **Set up or check this device**. Review the market and editable
   limits. Defaults are 1,000 quote tokens per trade and 5,000 over the runtime
   rolling window. These are product defaults, not financial recommendations.
3. Explain the limit accurately: requests count even if no trade happens.
   Access lasts 90 runtime windows. Do not describe these as exactly 90 days.
4. For sponsorship, state that the sponsor pays setup costs while the wallet
   controls access. Offer it only when configured and the chain balance test passes.
5. For direct setup, show the network fee estimate separately from held funds.
   Two wallet confirmations may be needed when `utility.batchAll` is absent.
6. Freeze the reviewed scope. Use exactly that scope in the signed sponsor
   authorization or direct `addProxy` call. Do not omit it or replace it with null.
7. After the request, confirm the owner and complete SCALE scope in finalized
   `ProxyOwner`. The comparison includes the Option discriminant: Polkadot's
   `Option.toHex()` alone omits it, so use `toU8a()` for the comparison.
8. On lost setup responses, show **Check setup status**. Reopening the same
   origin restores that public request and checks the same local key. It does
   not sign or POST again. On known sponsor refusal, a user may explicitly
   review direct setup and its costs. No automatic paid fallback occurs.
9. On success, show **Device access is set up**. Do not claim the gateway has
   caught up or that the wallet already has funds in the exchange.
10. On a lost trade reply, server error, malformed reply, log failure or unknown
    failure kind, do not say nothing traded. Offer **View history**, opening
    order history with a reminder to check trades too. Do not treat missing
    history as proof of failure. Suppress the result screen's **Try again**.
11. For a definite refusal, preserve its machine-readable reason through
    `failureOf`. Use named reasons to select simple copy. Keep the older
    sentence-based interpretation only when no core reason was provided.

## 3. Backend compatibility and decentralization

The implementation was checked against the local `mitra-venue` checkout at
`738a2c50efc49c2319563958bbf38217831754b8` and the frontend PR2 contracts.

| Contract | Implementation requirement |
|---|---|
| `ProxyScope` | Market tuple vector, optional u128 caps and u64 block expiry, in the backend's SCALE field order |
| `ProxyOwner` | Confirm the expected main wallet and exact installed scope at a finalized state |
| `DailyWindow` | Read from runtime constants; never hard-code 7,200 blocks as a day |
| `SponsorMinimum` | Any configured asset minimum may qualify; an empty list qualifies nobody |
| `RegistrationDeposit` / `ProxyDeposit` | Show native-token held funds independently of network fee estimates |
| Direct setup | Existing `register`, `addProxy` and optional `batchAll`; no new server required |
| Sponsored setup | Existing PR2 client and opt-in flag; a compatible configured sponsor endpoint is required |
| Sponsor acceptance | HTTP acceptance does not prove installation; wait for finalized chain state |
| Trade errors | Retain the reason and status, and keep transport uncertainty separate from refusal |

No centralized login, custody service, private-key upload, required sponsor,
server session for setup recovery, or proprietary hosting dependency was added.
The static frontend still talks to the configured venue and settlement RPC.
Validators can serve the frontend independently and direct registration remains
available when sponsorship is disabled. This is compatible with the intended
decentralized architecture; it is not an assertion that IPFS deployment is done.

## 4. Validation

Use Node 22 and `.env.example`, as CI does. New regression tests were first run
against the old behavior and failed. Checks cover:

- Real React connection flow and the final permission review.
- Exact scope propagation to both setup paths, using a real Polkadot registry
  representation of the backend's `AssetId`, `ProxyScope` and `ProxyRecord`.
- Finalized-state reads, wrong chain, wrong owner, scope mismatch, empty sponsor
  rules, sponsor refusal, and status-only resume without signing or posting.
- Keeping a key before sending and selecting it only after confirmation.
- Named refusals, future reason names, lost buy and sell replies, and history navigation.
- New copy against the repository's fifth-grade-oriented readability checks.

Local validation on 4 November 2026 with Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 122 files, 1,593 tests passed |
| `tsc --noEmit` | Passed |
| `yarn guards` | All repository guards passed |
| Vite production build | Passed; dependency eval/annotation and large-chunk warnings remain |
| `git diff --check` | Passed |

These checks do not replace a live wallet test against the target runtime and
sponsor deployment. No hosted CI result is claimed for this increment.

## 5. Finish the broader UX plan in later increments

1. Persist trade attempts with their identifiers and reconcile them against
   authoritative order status after reload. The current result screen avoids
   false claims but does not yet implement durable trade reconciliation.
   Follow-up: [increment 4](UX-IMPLEMENTATION-04.md) now saves requests locally,
   coordinates tabs and compares bounded node history. Exact authoritative
   resolution of every lost result remains a backend/verification dependency.
2. Complete device management: show installed scope and room left for all
   devices, revoke, raise limits and renew with an explicit wallet review.
   Legacy creation paths outside Connect Wallet still support unscoped keys.
3. Improve pending setup recovery. Status checks are deliberately conservative:
   they cannot yet prove that an unseen request will never land, abandon a
   pending request safely, or recover a missing key. A missing registration is
   not permission to retry. Cross-tab coordination and sponsor-authorization
   expiry-based recovery remain work to do.
4. Add a gateway catch-up state before a first trade, preserve the user's
   original trade draft through onboarding, and preflight key limits at order entry.
5. Complete IPFS release work: relative assets, deep-link routing, release CIDs,
   manifests, pinning instructions, provider selection and verified failover.
   Browser key storage is origin-scoped; switching gateways/origins does not
   transfer keys. Retain explicit backup, restore and revoke paths.
6. Test a live sponsored setup, direct setup with and without batching, expiry,
   revoked keys, a disconnected RPC and an independently hosted frontend.
   Verify actual enforcement in the engine, not only encoded limits.
7. Run keyboard, screen-reader and small-screen checks, plus timed usability
   sessions with adult beginners. Passing copy checks does not establish
   fifth-grade comprehension or parity with Binance/KuCoin.

No backend deployment, funded transaction, IPFS pin or end-to-end wallet test
was performed for this local implementation.
