# UX implementation 26: explain device trade blocks and the next step

Status: implemented locally for review on merged PR #25, `9b31a94` on
`venue/api-scope-reasons`. PR #25's CI passed. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

Simple previously used the same device-limit sentence for several different
refusals. A missing browser key could also lead to a generic wallet-confirmation
instruction. Neither explains whether the user should restore a backup, choose
another pair, lower an amount or check existing access.

Give each known problem its own explanation in both Simple instant trades and
chosen-price trades. Preserve the distinction between local key availability,
a trading-node refusal, and an unknown trade outcome.

1. Choose your trade as usual. If this browser cannot use its chosen key, read
   the device message before reviewing the trade.
2. Choose **Check this device** to view linked keys and their permissions in
   Wallet > Trading accounts. Note your amount and price first: leaving the
   trade page clears its drafts.
3. If a key is not stored here, choose a key stored in this browser or restore
   your own backup through the existing controls. Keys stay within each browser
   and site; connecting a wallet does not copy a key from another IPFS origin.
4. If no key is chosen, choose one or review setup for a new key. Setup keeps
   its existing separate permission review and wallet confirmation.
5. If the key is locked and funds cannot be read, choose **Check funds** and
   unlock it. This action reads funds only. It does not place the trade.
6. If access has ended or the trading node reports an unlinked key, check this
   device's existing access before trying another trade. The trading node may
   need time to catch up with a chain change.
7. If the key cannot trade this pair, choose **Choose another pair** or check
   the allowed pairs on the device page. Changing only the amount cannot fix
   a pair restriction.
8. If the trade exceeds the per-trade or total trade limit, try a smaller amount
   or check the limits. The screen does not invent a remaining amount or reset
   time. Requests can count even when no coins trade.
9. After correcting a known problem, review the trade again before placing it.
   If the reply was lost, use the existing trade-history and recovery controls;
   do not infer a failed trade from a device-related word in an uncertain error.

## 2. Required states and actions

| Evidence | Explanation | Next step |
|---|---|---|
| No wallet selected | Connect before trading | Existing Connect wallet action |
| Wallet selected, no separate trading key selected | Choose a key or set up a new one | Check this device |
| Selected key absent from this browser | Key is not stored here | Choose a local key or restore a backup |
| Key exists but is locked | Keep the existing unlock path | Unlock for the named action |
| Balance read fails because the key is locked | Unlock to check funds or trade | Explicit Check funds; no placement |
| `ProxyExpired` / `scope_expired` | The device's time limit has ended | Check this device; no immediate repeat-trade button |
| `ProxyNotRegistered`, `proxy_not_registered`, `unregistered_proxy` | Key is not linked at the trading node | Check this device and the chosen wallet/key |
| `NotRegistered` / `not_registered` | Wallet not set up at the trading node | Check this device, then existing reviewed setup if needed |
| `OutOfScopeMarket` / `out_of_scope_market` | Key cannot trade this pair | Choose another pair or check allowed pairs |
| `OrderNotionalExceeded` / `order_notional_exceeded` | Trade exceeds this key's per-trade cap | Edit the amount or check limits |
| `DailyNotionalExceeded` | Trade would exceed the rolling total limit | Edit or check limits; no guessed remaining budget or clock |
| `wrong_account` | Node reports the wrong wallet | Check the chosen wallet and key |
| Token, challenge, signature or generic access refusal | Node could not check access | Check this device; explicit retry remains possible |
| Network, malformed, server or future unknown failure | Outcome remains uncertain | Existing history/recovery path, no device-change advice |

1. Show known local blockers before the trade button, rather than after a
   failed attempt. A locked key is available, not missing; it may be unlocked
   through the existing action gate.
2. Show a device problem inside an already-open review as well. A warning
   behind a modal is not an actionable explanation.
3. Expose a trading-balance read's own error independently of wallet/chain reads.
   An expired session must not become an endless generic Check funds loop.
4. Use the named core refusal or normalized gateway kind. Do not classify a
   new rejection by an old English substring or display the raw server sentence.
5. Keep result wording separate from the follow-up controls. A known refusal
   does not become an uncertain result; a lost response does not become a
   known failure merely because its metadata mentions an expired key.
6. Navigation is explicit. Neither helper links nor Check funds change device
   permissions, select a different wallet, create a key, or place an order.

## 3. Frontend implementation instructions

| File | Responsibility |
|---|---|
| `src/lib/trade/deviceProblem.ts` | Known failure names, typed device problems and which refusals permit editing |
| `src/copy/deviceTrade.ts` | Plain-language reasons, actions, node attribution and origin/draft notices |
| `src/features/simpleTrade/DeviceTradeHelp.tsx` | Shared explanation, explicit funds-read button and router links |
| `src/lib/account/signingGate.ts` | Typed local blocker reason alongside the existing gate decision |
| `src/lib/account/useSigningGate.ts` | Proactive local issue and action-specific, context-bound unlock handling |
| `src/core/hooks/useFunds.ts` | Trading read error retained separately from chain read failures |
| `src/features/simpleTrade/messages.ts` | Specific known-device refusal wording; conservative unknown fallback |
| `src/features/simpleTrade/SimpleTrade.tsx` | Guidance in form, review and result; explicit funds check and guarded review |
| `src/features/simpleTrade/SetPriceTrade.tsx` | Equivalent guidance in the chosen-price flow without losing draft handoff |

1. Local key checks reuse the existing keyring helper, including its real
   throwing behavior for absent keys. They do not add a chain or gateway query.
2. Use device errors from failed trading-balance reads only when that read
   is failed. A separate wallet-balance failure must not imply a bad trading key.
3. Give local key problems priority over remote access errors. Once the user
   restores or selects a usable key, let the current read state determine the
   next step. Do not clear an amount just because a local warning disappears.
4. Tie every held unlock action to the main wallet, selected trading address,
   exact keypair object and prompt identity. Replacing or removing the key,
   changing the wallet, unmounting or dismissing the prompt discards the action.
5. A late callback from an older prompt must not consume or dismiss a newer
   action. Repeated clicks must not overwrite an action already awaiting unlock.
   Resume once, only after the same key is actually unlocked.
6. Keep the Simple review open while unlock is pending. Disable its confirm and
   Back controls and ignore its Escape/backdrop dismissal during that interval.
   Cancel unlock returns to the unchanged review. Leaving the review explicitly
   discards any held action; its callback also checks the current review identity.
7. Preserve existing order readiness, exact quantity, signing, nonce, journal
   and uncertain-response checks. Device guidance never grants permission or
   guarantees the node will accept a later request.
8. Keep Advanced draft conversion available even when a device is blocked. It
   remains an unsent draft, and Advanced keeps its existing submission checks.

## 4. Backend compatibility and decentralization

Reviewed backend evidence:

1. `engine/venue-core/src/matching.rs`, `check_scope_notional`, distinguishes
   per-order notional from the rolling sum of accepted order notionals. Limit
   orders count price times lots, even if they do not fill. Do not describe the
   total cap as coins actually spent or promise a fixed daily reset.
2. The matching rules separately return `OutOfScopeMarket`, `ProxyExpired`,
   `OrderNotionalExceeded` and `DailyNotionalExceeded`. The frontend now keeps
   those meanings separate instead of collapsing them into one device-limit line.
3. `engine/venue-engine/src/gateway/venue.rs` also refuses out-of-scope markets
   and excessive per-order notional before matching. Session admission checks
   expiry against the node's observed chain state.
4. This backend revision still uses status plus an error sentence for gateway
   refusals. The existing frontend adapter normalizes those exact forms and
   also accepts named refusals. Tests use both forms plus core rejection names
   through `failureOf`, without changing the wire or signing contract.
5. Installed key scopes remain visible on the existing device page using its
   finalized chain read. That page already distinguishes raw units, shared
   caps, unknown rolling usage and node lag. These trade helpers do not invent
   cap amounts from build-time defaults or predict the next request's acceptance.

Self-custody and hosting requirements:

- Keep all keys, backups and signing in the existing user-controlled flows.
  Never solve a missing key by uploading it to an operator or shared service.
- Never expand a key's markets, caps or lifetime automatically after a refusal.
  Existing setup and removal remain separate, explicitly reviewed wallet actions.
- Keep all new UI code static and use router links, including IPFS hash routes.
  No central server, database, proxy endpoint, new network dependency or required
  operator service is introduced.
- Preserve browser/origin isolation. A copied frontend or new IPFS gateway does
  not copy private keys, approvals, recovery state or live sessions.
- The configured trading node still enforces permissions and executes orders.
  A replicated IPFS frontend is not a new matching consensus or state proof.
  The existing whitepaper records those architectural boundaries.

## 5. Self-review and validation

Findings and fixes:

1. The quickest wrong assumption was that every device error needs new setup.
   A missing key, expired access, pair restriction, per-trade cap and rolling
   cap now have different explanations and actions. No helper initiates setup.
2. Expired access can prevent the balance read before an order is possible.
   Added the trading read's error to the form guidance, rather than only fixing
   the final result screen.
3. Shared unlock tests exposed callbacks that survived context changes. Added
   context and key identity checks; then a further red test exposed an old
   callback consuming a newer action. Prompt identity now guards both completion
   and dismissal, and repeated clicks preserve the first held action.
4. The Simple review could be dismissed behind its unlock prompt. A rendered
   red test caught this. Review dismissal now waits until unlock is dismissed,
   and the current review is rechecked before placement.
5. The copy check rejected the initial wrong-wallet sentence for reading level.
   Simplified it while retaining the node attribution and concrete next step.

Tests were written before implementation. Observed failures included absent
local issue information, held actions running after context changes, missing
UI explanations, stale prompt callbacks, overwritten pending actions and an
enabled Back button during unlock. Positive cases prove that a valid unlock
still resumes the requested action once.

Validation passed with Node 22 and the example test configuration:

| Check | Result |
|---|---|
| Full `scripts/preflight.sh` | Passed |
| Vitest | 186 files, 2,873 tests passed |
| TypeScript and repository guards | Passed |
| Node IPFS package tests | 6 passed |
| Hosted production artifact check | 17 shipped files checked |
| Static IPFS build and separate verification | 20 files verified |
| Whitespace and documentation paths | Passed |

The IPFS fixture records the merged base plus uncommitted changes and was not
published. Existing advisories remain: missing `@polkadot/ui-settings` peer,
absent OFE checkout, dependency annotation/eval warnings and large chunks.
No live wallet, funded-order or mobile-browser qualification was performed.

The maintained UX learnings source was unavailable at the documented paths.
The whole tracked file was unchanged from sprint 25. The three-state truth and
early-constraint rules were reread; the OFE comparison reported a missing
checkout. Existing backend documentation edits were left untouched.

## 6. Release qualification and next work

1. In real browsers, check keyboard focus, mobile sheets and screen-reader
   announcements for local key problems, balance failures and review changes.
2. Qualify missing, locked, replaced and restored keys; dismiss and reopen an
   unlock prompt while changing wallets. Check actual wallet password behavior.
3. On testnet, use scoped keys to trigger each named restriction. Check both
   balance/session admission and order refusals, and chain-to-node lag after
   a permission change. Keep unknown outcomes in the existing recovery flow.
4. Repeat from independent static/IPFS hosts. Verify hash links and origin/key
   isolation; a new host must not silently import a key or change permissions.
5. Ask beginners to choose the right next action for each device problem.
   Readability tests do not establish usability parity with a centralized exchange.
6. Increment 27 adds a bounded recent-price chart with coverage labels; see
   [UX-IMPLEMENTATION-27.md](UX-IMPLEMENTATION-27.md). Continue longer-history
   coverage, live waiting-trade management in Simple, and the
   documented funding/recovery work. Exact rolling-cap usage and reset timing
   need authoritative backend evidence before the UI can display them.
