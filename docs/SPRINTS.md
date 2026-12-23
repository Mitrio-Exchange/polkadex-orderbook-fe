# Sprints

**From 2026-11-28 the backlog and the iterations are managed in the GitHub
Project, https://github.com/orgs/Mitrio-Exchange/projects/1.** Start there to see what is
next. This file is the engineering record of finished work: what each piece of
work did and did not do, its red runs, mutation probes and review findings.
Add a section when work ends. The "Plan" table below and `RELEASE-BACKLOG.md`
are frozen as of 2026-11-28.

## 2026-12-23 - Words typed in screens, and raw errors in notices (#56)

Notices showed the exchange's, wallet's or runtime's own error text when a live stream stopped, an order update could not be read, a chosen key or wallet was missing, or device setup failed. They now show a sentence from the decks, chosen by the kind of failure. The notice panel, settings, guide, export button, dialogs and maintenance page read their words from the decks too. "Notifications" is now "Notices", the word the panel's own button already used; the longer word fails the reading check.

**Red run.**

At 8df2798 with .env.example, vitest run over the new and changed tests had 45 failures and 204 passes in 18 files. typedWords.test.ts reads each screen's syntax tree and found 26 typed words in 9 files that check-inline-copy.sh does not report: labels of one or two words and words inside expressions. Every stream failure, account and setup notice showed the raw message.

At 99ddd4f, after the review below, 5 tests failed and 898 passed in 30 files, and the tests of a module not yet written could not load. A key in another browser gave "Live updates stopped" with the advice to reload, setup without a review said its result was unknown, and 33 column names were typed in History.

**Green run.**

After the review fixes, 8,115 tests passed in 305 files. TypeScript, guards and the production build passed with the existing chunk warning. Local Chrome passed 201 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

| Change | Failing check |
| --- | --- |
| Show the stream's own message, one sentence for every kind, or drop a kind or a remedy of the app's own | streamNotice, failureNotices (subscription) |
| Drop the notice for an unreadable order update | failureNotices (subscription) |
| Swap or drop the missing key and wallet sentences | accountNotices |
| Show the session error's own words | failureNotice (session) |
| Show the setup error's own message | setupNotice |
| Look names up through the prototype, prefer the kind to the reason, treat a maybe-done refusal or an unknown error as certain | setupFailure |
| Drop the pending state, or the stop on a key with different access | DeviceSetup |
| Type "Clear all" or "Loading" in the screen again | typedWords |
| Compare the confirm word by case, swap the green and red labels, or swap two CSV columns | TradingAccounts, SettingsPanel, History |
| Drop the unread count, the export label, the guide's step or the exchange's name | NotificationsPanel, ExportCsvButton, TourCard, maintenance |

Two probes first survived: the guide's step count and the stop on a mismatched key. Both had no test before this change; both have one now.

**Pre-submission review.**

A separate reviewer who did not write the change read it, traced each way a stream can fail and ran its own mutations. It found a fault in the first version: when a key is not chosen, is in another browser or belongs to another wallet, the notice said to reload the page, which cannot help. The app's own remedy for each is kept now, and one bad balance reading no longer says that updates stopped. It also found that the syntax reader missed column names in lists and that several of its props had no test. Tests came first for each. A second pass found nothing that blocks the merge.

**Remaining work.**

#56 stays open. Still typed outside the decks: the times in the notice list ("5m ago"), the legal texts in src/config/legal.ts, which counsel reviews, and sentences no screen reads any more (ErrorMessages and CrossChainError in src/core/constants, transferCapacity in src/lib/wallet/capacity.ts).

- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/components/common/ErrorBoundary.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/components/common/ExportCsvButton.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/components/common/LegalLinks.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/components/layout/SettingsPanel.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/components/onboarding/TourCard.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/features/connect/ConnectWallet.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/pages/TradingAccounts.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/ui/index.tsx
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/copy/deviceRemoval.ts
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/copy/tour.ts
- TDD-red: 8df2798 | src/copy/typedWords.test.ts | src/config/walletDownloads.ts
- TDD-red: 8df2798 | src/components/common/NotificationsPanel.test.tsx | src/components/common/NotificationsPanel.tsx
- TDD-red: 8df2798 | src/components/common/NotificationsPanel.test.tsx | src/copy/shell.ts
- TDD-red: 8df2798 | src/core/providers/user/connectWalletProvider/setupNotice.test.tsx | src/core/providers/user/connectWalletProvider/index.tsx
- TDD-red: 8df2798 | src/core/providers/user/profile/accountNotices.test.tsx | src/core/providers/user/profile/provider.tsx
- TDD-red: 8df2798 | src/core/providers/user/sessionProvider/failureNotice.test.tsx | src/core/providers/user/sessionProvider/provider.tsx
- TDD-red: 8df2798 | src/core/providers/user/subscription/failureNotices.test.tsx | src/core/providers/user/subscription/provider.tsx
- TDD-red: 8df2798 | src/lib/account/setupFailure.test.ts | src/lib/account/setupFailure.ts
- TDD-red: 8df2798 | src/lib/account/setupFailure.test.ts | src/features/connect/DeviceSetup.tsx
- TDD-red: 8df2798 | src/lib/maintenance.test.ts | src/lib/maintenance.ts
- TDD-red: 8df2798 | src/lib/notify/notificationLog.test.ts | src/lib/notify/notificationLog.ts
- TDD-red: 8df2798 | src/lib/notify/toastTitle.test.ts | src/lib/notify/toastTitle.ts
- TDD-red: 99ddd4f | src/lib/notify/streamNotice.test.ts | src/lib/notify/streamNotice.ts
- TDD-red: 99ddd4f | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: 99ddd4f | src/copy/typedWords.test.ts | src/pages/History.tsx
- TDD-red: 99ddd4f | src/copy/typedWords.test.ts | src/copy/history.ts

## 2026-12-22 - Device setup measures block time on a chain that publishes none (#386)

On a chain with no BABE constant and a timestamp minimum period of 0 (the venue dev chain), the setup review said "It works for 90 time windows. We could not check how long that is." The review now measures the block time from the chain's own clock and says how long the device key lasts. A published constant still wins. When the last 100 blocks were not steady, as after a stall, it still says it could not check. Found while capturing the polkadex.ee tour screenshots.

**Red run.**

At 6cbe9a9, `npx vitest run src/core/utils/orderbookService/venue/deviceRegistration.test.ts` with `.env.example` sourced had 2 failures and 24 passes. The measurement case expected `getBlockHash(900)` and was never called. The rounding case expected 6000 and received null. The five cases that keep the block time unknown passed already, because unknown was the old behavior for every chain without a constant.

At 4be9a4d, after the independent review below, the same command had 6 failures and 31 passes. An 11.5 hour stall gave 420,000 ms a block instead of unknown, a one minute stall 6,600 ms, a missing earlier time 17,000,060,000 ms and block 100 a number measured from genesis. A measurement that never answered failed the whole setup check.

At 377d6fa, after a second review, it had 3 failures and 37 passes. Two equal stalls, one in each half of the blocks, gave 420,000 ms or 7,200 ms instead of unknown, and the wait for a hung measurement was added to slow account reads.

**Green run.**

All 40 focused cases passed. The full suite passed 7,905 tests in 297 files. TypeScript, guards and build passed. On the venue dev chain, 100 finalized blocks took 599,999 ms, so the review uses 6,000 ms per block.

**Mutation probes.**

| Change | Failing case |
| --- | --- |
| Drop the positive guard | Unknown when the clock did not move, and when it went backwards |
| Measure from the previous block instead of 100 back | Measures the block time from finalized timestamps |
| Let a failed read throw | Unknown when the earlier block cannot be read |
| Always measure, ignoring the published constant | Reads finalized storage; uses the published block time |
| Measure from genesis | Never measures from genesis |
| Round up, or round down | Rounds just under and just over 6,000 ms a block |
| Drop the check that the four quarters agree | Unknown after a stall of hours, or of a minute |
| Compare two halves only | Unknown after two equal stalls |
| Allow a 45% difference | Unknown after a stall of a minute |
| Allow only a 5% difference | Still measures when one block came a few seconds late |
| Wait longer than the setup check allows | Finishes the setup check when the measurement never answers; does not add to slow account reads |
| Wait for the measurement before the account reads | Does not add to slow account reads |
| Leave the timer running | Leaves no timer running |
| Do not double the minimum period | Reads a published minimum period as half a block |
| Drop the number check | Unknown when the chain has no clock |

**Pre-submission review.**

A separate reviewer who did not write the change read it, ran it and tried its own mutations. It found that an average over 100 blocks hides a stall and then errs in the unsafe direction: after an 11.5 hour stop the person approving a key would read about 840 hours where the truth is 12. It also found that a read that never answers failed the whole setup, which worked before this change, and that block 100 measured from genesis. All three are fixed, tests first. A second pass found that two similar stalls could still agree and that the wait was added to slow reads; both are fixed the same way. The four quarters of the 100 blocks must now agree within a tenth, the measurement runs beside the account reads with its own 3 second limit, and it needs more than 100 blocks. A third pass found nothing that blocks the merge and one test whose timer started too early; the test now starts it when the read is asked for. Known limit: four similar stops, one in each quarter of the last 100 blocks, would still agree. A chain that is evenly slow for all 100 blocks is reported as it is. The block time is only shown; the expiry written on chain counts blocks and never used it.

**Remaining work.**

None in this change.

- TDD-red: 6cbe9a9 | src/core/utils/orderbookService/venue/deviceRegistration.test.ts | src/core/utils/orderbookService/venue/deviceRegistration.ts
- TDD-red: 4be9a4d | src/core/utils/orderbookService/venue/deviceRegistration.test.ts | src/core/utils/orderbookService/venue/deviceRegistration.ts
- TDD-red: 377d6fa | src/core/utils/orderbookService/venue/deviceRegistration.test.ts | src/core/utils/orderbookService/venue/deviceRegistration.ts

## 2026-12-22 - Iteration 269, Recovery servers and device setup (#56)

Saved transfers and key removals name the server used for a check and the actions that use the default server. The warnings still cover trust, wrong answers and connection privacy. Device setup and linked keys use the same network height for expiry. Setup explains who pays. All five remaining Simple decks now pass the ordinary copy checks without jargon exceptions.

**Red run.**

With .env.example, vitest run src/copy/copy.test.ts src/pages/Transfer.recovery.test.tsx src/core/hooks/useDeviceRemovalRecovery.test.tsx at ec3bae5c had 51 failures and 2,040 passes. The first changes passed all 2,091. Adding DeviceSetup, DevicePermissions and TradingAccounts at c9791d27 exposed 18 failures in 2,223 tests. All passed after aligning setup. At 94fedf01 the default actions and step explanation failed. The eligibility test initially opened settings during fee estimation. At d0027c48 it waited for review and reproduced the missing balance rule before the copy fix.

**Green run.**

All 2,224 focused tests and 7,883 tests across 297 files passed. App and browser TypeScript, guards and production build passed with existing bundle warnings. Local Chrome passed 201 layout, 58 hosted, 22 static-site and one maintenance case with extra server startup time.

**Mutation probes.**

Caught and restored 17 individual changes.

| Change | Failing check |
| --- | --- |
| Restore a banned word in each of five decks | Automatic copy checks |
| Remove expiry units in setup or access, or drop the step explanation | Setup review and installed permissions |
| Hide the payer or replace the balance rule | Setup payment settings |
| Reverse report privacy, omit connection visibility, weaken trust or drop the wrong answer warning | Accessible descriptions on transfer and removal |
| Change the default continuation or status action, or hide the server label | Recovery instructions and accessible name |

**Pre-submission review.**

Reviewed the full diff against 3e5870c2, #56 and the recent trade recovery and focus changes in #379 and #380. Traced the setup fee review and payment options, linked limits, default and custom searches and failure messages. Review found inconsistent expiry labels, vague default actions and a risk of claiming a low balance when no supported minimum matched. Added failing tests and fixed those messages. Rechecked the final diff for Advanced vocabulary scope, server warnings, fee responsibility and uncertain results. Signing, payment selection and retry behavior are unchanged.

**Remaining work.**

Keep #56 open for the wider journey, terminology and remedy audit. These checks use simulated reads and wallets. No live fees or user comprehension study. Used tracked UX learnings because the maintained Mitrio file was absent.

The change to check.ts updates comments about the removed exceptions. The vocabulary rules stay unchanged.

- TDD-red: c9791d27 | src/copy/copy.test.ts | src/copy/check.ts
- TDD-red: ec3bae5c | src/copy/copy.test.ts | src/copy/depositRecovery.ts
- TDD-red: ec3bae5c | src/copy/copy.test.ts | src/copy/deviceRemoval.ts
- TDD-red: ec3bae5c | src/copy/copy.test.ts | src/copy/recoveryPrivacy.ts
- TDD-red: ec3bae5c | src/copy/copy.test.ts | src/copy/deviceAccess.ts
- TDD-red: c9791d27 | src/features/connect/DeviceSetup.test.tsx | src/copy/deviceSetup.ts
- TDD-red: 94fedf01 | src/components/account/DevicePermissions.test.tsx | src/copy/deviceAccess.ts
- TDD-red: 94fedf01 | src/pages/Transfer.recovery.test.tsx | src/copy/depositRecovery.ts
- TDD-red: 94fedf01 | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: d0027c48 | src/features/connect/DeviceSetup.test.tsx | src/copy/deviceSetup.ts

## 2026-12-22 - Iteration 268, Saved stop check focus (#89)

Check this trade keeps keyboard focus and announces when a saved stop check is busy. Repeated activation cannot start a second check. When another tab replaces or removes the request, the app retires the obsolete read and keeps the next action reachable without taking focus back from someone who moved on.

**Red run.**

Using .env.example, vitest run src/features/simpleTrade/CancelRecovery.test.tsx at ce681d85 failed toBeEnabled twice with 49 passes. At 9fdc5ce4 Chrome found no busy announcement on either path. At ba14db25 seven cases failed because a running check was not aborted or a completed observation followed the wrong trade. At 77ea15c3 and 70310a40 unit and Chrome tests reproduced a focus transfer after deliberate blur. At f609d5e4 one of 61 tests still redirected focus after a receipt replaced a check.

**Green run.**

All 61 focused cases and 7,882 tests across 297 files passed after restoration. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 201 layout, 58 hosted, 22 static-site and one maintenance case with extra server startup time.

**Mutation probes.**

Caught and restored all 16 changes. Keeping a completed action initially escaped detection. Added a switch back to the original trade at f609d5e4 and confirmed the mutation failed.

| Change | Failing check |
| --- | --- |
| Disable the active button, enable siblings, remove either accessibility state or permit repeat activation individually | Active check through success and failure |
| Forget the focused origin, retain it after a receipt or ignore blur | Removal, blurred receipt and deliberate blur |
| Ignore a failed read, changed state, request ID, order number or creation time separately | Unreadable data, receipt, replacement, completed check and changed time |
| Skip abort or leave the old read in control | Changed trade and starting a new check before the old one settles |
| Keep a completed action across replacement | Restored original trade |

**Pre-submission review.**

Reviewed the complete diff against 83ff663a, #89, #372, #374 and #379. Traced Waiting trades, unlock, slow checks, keyboard retry and storage updates. Review found that replacement could keep other buttons disabled and attach an old result to a different trade. Focus could also return after blur. Added failing tests before each fix. Rechecked wallet changes, disabled controls, receipt closure, failed reads, duplicate activations and late responses.

**Remaining work.**

Keep #89 open for physical devices, screen readers, 400% zoom and performance budgets. Chrome uses simulated checks at 320 CSS pixels and double text. No live stops or wallet actions. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: ce681d85 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 9fdc5ce4 | e2e/layout/saved-stop.spec.ts | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: ba14db25 | src/features/simpleTrade/CancelRecovery.test.tsx | src/core/hooks/useCancelRecovery.ts
- TDD-red: ba14db25 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 77ea15c3 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 70310a40 | e2e/layout/saved-stop.spec.ts | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: f609d5e4 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx

## 2026-12-22 - Iteration 267, Plain trade recovery (#56)

Saved trade and stop messages now explain what the trading service reported, what is still unknown and why a check cannot prove the result. Check trade status explains that the check never resends a trade. Removed jargon exceptions for all nine affected messages across the two copy decks.

**Red run.**

Using .env.example, vitest run src/components/trading/OrderRecovery.test.tsx src/features/simpleTrade/CancelRecovery.test.tsx src/copy/copy.test.ts at fecd8fb2 gave 13 failures and 2,077 passes. The copy checks flagged node and chain and the actions lacked plain descriptions. Chrome failed on the Done description. The first edit still failed the syllable limit and waiting description. After fixing those, adding src/copy/destinationNames.test.ts exposed an old node history assertion. At 3539147c five tests failed for recent trade scope, read-only checks and network proof limits. At d0866a91 two unit cases and Chrome still failed for match attribution and the missing next step.

**Green run.**

All 2,132 focused cases passed after restoration. The full suite passed 7,870 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 197 layout, 58 hosted, 22 static-site and one maintenance case with extra server startup time. The source guard excludes copy modules. Explicit copy and component tests cover both changed decks.

**Mutation probes.**

Caught and restored 14 changes.

| Change | Failing check |
| --- | --- |
| Restore node or chain terminology individually | Automatic order and stop copy tests |
| Widen history coverage, imply resending or treat a missing row as failure | Check trade status description |
| Change who found the match or remove the proof limit | Done description |
| Drop the stop source or proof limit separately | Close saved result and pending stop descriptions |
| Overstate waiting, traded or closed observations separately | Stop observation limits |
| Claim receipt or omit the next check after a storage failure | Unsaved stop reply |

**Pre-submission review.**

Reviewed the full diff against 26aa214f, #56, #374, #376, #377 and #378. Traced saved trade and stop reads in Simple, Advanced and History, including a failed read and a matched trade during unlock. Review found that recent service data needed to stay distinct from the History link. The app matches the request locally. Added failing tests before clarifying that distinction, the proof limits, the read-only check and guidance for an unsaved reply. Rechecked destination names, status descriptions and remaining uncertainty.

**Remaining work.**

Keep #56 open for the wider vocabulary and navigation audit. Five other copy decks retain existing exceptions. No change to order handling, live qualification or human comprehension evidence. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: fecd8fb2 | src/components/trading/OrderRecovery.test.tsx | src/copy/orderRecovery.ts
- TDD-red: fecd8fb2 | src/features/simpleTrade/CancelRecovery.test.tsx | src/copy/cancelRecovery.ts
- TDD-red: fecd8fb2 | src/copy/copy.test.ts | src/copy/orderRecovery.ts
- TDD-red: fecd8fb2 | src/copy/copy.test.ts | src/copy/cancelRecovery.ts
- TDD-red: 3539147c | src/copy/destinationNames.test.ts | src/copy/orderRecovery.ts
- TDD-red: 3539147c | src/components/trading/OrderRecovery.test.tsx | src/copy/orderRecovery.ts
- TDD-red: 3539147c | src/features/simpleTrade/CancelRecovery.test.tsx | src/copy/cancelRecovery.ts
- TDD-red: d0866a91 | src/components/trading/OrderRecovery.test.tsx | src/copy/orderRecovery.ts
- TDD-red: d0866a91 | src/features/simpleTrade/CancelRecovery.test.tsx | src/copy/cancelRecovery.ts
- TDD-red: d0866a91 | e2e/layout/order-recovery.spec.ts | src/copy/orderRecovery.ts

## 2026-12-22 - Iteration 266, Trade dismissal focus (#89)

When the final saved trade disappears, keyboard focus returns to the market selector in Trade or the selected list in History. An open trade review keeps the selector disabled and receives focus on its guidance instead. History navigation links have a minimum size of 44 CSS pixels in both directions.

**Red run.**

With .env.example, vitest run src/components/trading/OrderRecovery.test.tsx at 89091147 had two toHaveFocus failures after Done and refresh with 22 cases passing. At 2c68ac0a three Trade and History page tests failed and Chrome reported inactive return controls on dismissal and removal during unlock. At 61490f2a five History cases lacked the touch classes and the pending mutation fixture did not disable the selector. At fc6ff68f the test opened a real Advanced review and reproduced lost focus on the busy guidance before the fix.

**Green run.**

All 487 focused cases passed after restoration. The full suite passed 7,867 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 197 layout, 58 hosted, 22 static-site and one maintenance case with extra server startup time.

**Mutation probes.**

Caught and restored all 12 changes.

| Change | Failing check |
| --- | --- |
| Drop action focus tracking or skip the callback | Done and refresh after the last saved trade |
| Always return focus on removal | User moved on before dismissal |
| Lose the selected list, single section or active link condition individually | History list and Waiting focus |
| Skip the History callback or remove touch sizes | History return cases across five tabs |
| Always use guidance or always use the selector | Idle and busy Trade returns |
| Remove the guidance tab index | Busy Advanced review |
| Ignore a held unlock | Chrome removal during unlock |

**Pre-submission review.**

Reviewed the full diff against d0314185, #89, #370, #374 and #376. Traced saved trade checks, dismissal, refresh, unlock removal, market switching and History links. Review found the market selector could be disabled during review and History targets lacked minimum sizes. Added failing tests before fixing both. Rechecked no extra order placement, no repeated handoff, user focus outside the panel, Waiting and all four nested History lists.

**Remaining work.**

Keep #89 open for physical devices, screen readers, 400% zoom and performance budgets. Page tests isolate the recovery callback and check the History sizing classes. Chrome uses the recovery component with a fixture return target at 320 CSS pixels and double text. No live orders. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 89091147 | src/components/trading/OrderRecovery.test.tsx | src/components/trading/OrderRecovery.tsx
- TDD-red: 2c68ac0a | e2e/layout/order-recovery.spec.ts | src/components/trading/OrderRecovery.tsx
- TDD-red: 2c68ac0a | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 2c68ac0a | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 61490f2a | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: fc6ff68f | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx

## 2026-12-22 - Iteration 265, Conflicting trade history (#56)

Check trade status leaves the request pending if the history entry conflicts with the signed order, the submitted lot size or a visible open order. New requests keep their original lot size locally so recovery can check quantities even when the market list is offline. A missing open row alone proves nothing.

**Red run.**

With .env.example, vitest run src/core/utils/orderbookService/venue/service.test.ts at 2edf737b returned matched instead of pending in five cases with 236 passes. Adding src/venue/orderJournal.test.ts at 98ec4679 gave 18 failures. At 8eb990d2 there were 26 failures including inconsistent unread matches and corrupt lots. After 307 passed, review added ee904c5f with seven failures on book conflicts, impossible legacy fills and invalid lots before sending. After 313 passed, 7ca126be showed an active order with a changed expiry still matched.

**Green run.**

All 314 focused cases passed after restoration. The full suite passed 7,857 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 195 layout, 58 hosted, 22 static-site and one maintenance case with extra server startup time.

**Mutation probes.**

Caught and restored all 27 changes.

| Change | Failing check |
| --- | --- |
| Allow zero or duplicate history IDs | Lost Simple request after restart |
| Allow resting immediate limits or resting market orders | Entry outcome matrix and market close |
| Ignore post-only or fill-or-kill restrictions | Impossible entry outcomes |
| Accept traded rejections or fractional legacy lot sizes | Legacy refusal and full fill |
| Ignore full or partial quantity boundaries | Short fills, overfills and closed quantities |
| Reopen dismissed matches or skip lot checks when recording | Legacy dismissal and stored lot recheck |
| Omit lot validation on read or creation | Corrupt storage and before-send tests |
| Omit lot at submission, lot at recovery or active page at recovery | Offline market check and lost Simple order |
| Allow duplicate active rows | Repeated resting observation |
| Ignore active ID, outcome or expiry independently | Open identity and expiry |
| Drop market, client reference, side or price checks separately | Conflicting open row with markets offline |
| Allow zero remaining or ignore entry fills in remaining amount | Open quantity after partial fills |

**Pre-submission review.**

Reviewed the full diff against 083d25d9 and #56, #369, #375 and #376. Traced Simple trade, Advanced place, saved request reload, Check trade status and repeat submission blocking. Review found that a returned open row could contradict history and that lot validation was needed before persistence. Added failing tests before fixing those and a later expiry mismatch. Rechecked valid partial fills, a paged book, legacy records, unread and dismissed matches and single submission counts.

**Remaining work.**

Keep #56 open for the wider copy and navigation audit. Venue files src/venue/orderJournal.ts and its test use the entry-time history model in mapping.ts. The optional local lot field leaves signed requests unchanged. Older records lack exact lot bounds and use only inferable constraints. Checks cover the returned page and cannot prove execution on chain. No live orders. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 2edf737b | src/core/utils/orderbookService/venue/service.test.ts | src/venue/orderJournal.ts
- TDD-red: 98ec4679 | src/venue/orderJournal.test.ts | src/venue/orderJournal.ts
- TDD-red: 98ec4679 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 8eb990d2 | src/venue/orderJournal.test.ts | src/venue/orderJournal.ts
- TDD-red: ee904c5f | src/venue/orderJournal.test.ts | src/venue/orderJournal.ts
- TDD-red: ee904c5f | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 7ca126be | src/venue/orderJournal.test.ts | src/venue/orderJournal.ts

## 2026-12-22 - Iteration 264, Saved trade read focus (#89)

When a saved trade becomes unreadable, keyboard users can continue with Read saved trade again. On a successful read the same button becomes Check trade status or Done. If request details or View History had focus when removed, focus moves to retry. The focused action scrolls into view after the details return.

**Red run.**

Using .env.example, vitest run src/components/trading/OrderRecovery.test.tsx at cec1ecb4 had three toHaveFocus failures and 13 passes. Chrome at 4f7b43fd reported inactive retry and check buttons during unlock. At 0f7fe578 two unit cases lost focus when details and History disappeared. Three Chrome cases failed, including Check trade status with viewport ratio 0. At b570c7b5 retry wrongly took focus after blur. At 0383862a a later error picked up focus from a removed trade. Each failed before its fix.

**Green run.**

All 21 focused unit tests passed after restoration. The full suite passed 7,824 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 195 layout, 58 hosted, 22 static-site and one maintenance case with additional server startup time.

**Mutation probes.**

Caught and restored all eight changes.

| Change | Failing check |
| --- | --- |
| Drop shared action keys | Focus after rereading pending or matched trades |
| Remove details or History tracking separately | Removed summary and link focus cases |
| Ignore the active element on removal | Blur before a background read failure |
| Force retry focus on every failure | User moved to the next task |
| Ignore the empty trade transition | Later unrelated read failure |
| Skip focusing the retry action | Removed details and History |
| Skip scrolling the restored button | Chrome viewport after retry during unlock |

**Pre-submission review.**

Reviewed the full diff against f61ac24f, #89, #370, #372 and #374. Traced Trade and History through saved trade reads, unlock dismissal, refresh, matched results and pending checks. Review found that losing details or History dropped focus, a restored action could fall below the viewport and earlier focus could outlive a blur or empty state. Added failing tests before each fix. Rechecked movement outside the panel, unchanged actions, keyboard unlock after retry and that rereading does not trigger a check or acknowledgement.

**Remaining work.**

Keep #89 open for physical devices, screen readers, 400% zoom and performance budgets. The local Chrome fixture used a locked account, 320 CSS pixels and double text. No live orders. This covers read failures and restored actions. Focus after final dismissal still needs separate verification. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: cec1ecb4 | src/components/trading/OrderRecovery.test.tsx | src/components/trading/OrderRecovery.tsx
- TDD-red: 4f7b43fd | e2e/layout/order-recovery.spec.ts | src/components/trading/OrderRecovery.tsx
- TDD-red: 0f7fe578 | src/components/trading/OrderRecovery.test.tsx | src/components/trading/OrderRecovery.tsx
- TDD-red: 0f7fe578 | e2e/layout/order-recovery.spec.ts | src/components/trading/OrderRecovery.tsx
- TDD-red: b570c7b5 | src/components/trading/OrderRecovery.test.tsx | src/components/trading/OrderRecovery.tsx
- TDD-red: 0383862a | src/components/trading/OrderRecovery.test.tsx | src/components/trading/OrderRecovery.tsx

## 2026-12-22 - Iteration 263, Uncertain fill evidence (#56)

Simple and Advanced keep a trade pending when its execution evidence conflicts. Duplicate, invalid or out-of-sequence makers, invalid prices, oversized maker fees and contradictory closing effects cannot clear the saved request. A second placement stays blocked after reopening.

**Red run.**

With .env.example, vitest run src/core/utils/orderbookService/venue/service.test.ts at 035171ef reported six failures and 228 passed. A pending trade resolved as order 31. Including src/venue/orderJournal.test.ts at 59aa8578 gave 13 failures and 261 passed. After 274 passed, review added tick and companion effect cases at 0aa306e1. Of five failures, one was a string ID in the positive control. Corrected the control at b62a1969 and observed four failures and 275 passed before changing production code.

**Green run.**

All 281 focused cases passed after restoring mutations. The full suite passed 7,815 tests across 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 192 layout, 58 hosted, 22 static-site and one maintenance case with extra server startup time.

**Mutation probes.**

Caught and restored 18 changes. The positive sequence probe initially survived because the close check also rejected zero. Added independent resting order cases at c867ab82 and saw both sequence probes fail as intended.

| Change | Failing check |
| --- | --- |
| Allow a zero price, zero maker, same maker or later maker individually | Simple pending status on reopening |
| Remove maker tracking or swap the fee asset | Repeated execution and buy/sell fee boundaries |
| Drop the safe integer or positive sequence check | Resting orders with invalid entry numbers |
| Allow duplicate closes or count earlier closes against the taker | Reopened trade and independent maker close |
| Trust Filled, allow a full remainder or allow unknown reasons | Closing reason against quantity |
| Accept zero or later close IDs or ignore foreign resting effects | Impossible companion effects |
| Omit tick validation or stop forwarding the market tick | Off-tick price with matching quote total |

**Pre-submission review.**

Reviewed the full diff against 7c7360e0 and #56, including #369, #371 and #373. Traced Simple trade and Advanced place through the shared journal, storage reload and the pending check. Review found that a price between ticks and impossible companion effects could still yield a result. Added failing tests before fixing both. Rechecked distinct makers, legitimate prior maker closes, full and partial fills, valid price improvement, resting orders, refusals and the single submission count.

**Remaining work.**

Keep #56 open for the wider navigation and copy audit. This changes new replies only. It does not reclassify saved acknowledgements. Venue files src/venue/orderJournal.ts and its test rely on the existing indexer identity of one execution per maker/taker pair per entry and known close reasons. New incoming close reasons remain pending. No live orders or runtime qualification. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 035171ef | src/core/utils/orderbookService/venue/service.test.ts | src/venue/orderJournal.ts
- TDD-red: 59aa8578 | src/venue/orderJournal.test.ts | src/venue/orderJournal.ts
- TDD-red: 0aa306e1 | src/venue/orderJournal.test.ts | src/venue/orderJournal.ts
- TDD-red: 0aa306e1 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: b62a1969 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts

## 2026-12-22 - Iteration 262, Saved stop unlock (#89)

When a saved stop changes during unlock, Simple dismisses the obsolete prompt and returns focus to the current action. A replacement requires a new check. Reordering unchanged rows preserves the original request. The service rechecks the pending request before signing the read challenge, after opening the session and on receiving the order history.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/CancelRecovery.test.tsx at e5c9e5f8 reported four failures and 38 passed. Expected no read but received one after the request changed. At ba1e8e9e Chrome missed the dismissal event in all four update cases. At 5936624b eight unit cases failed. Review added src/core/utils/orderbookService/venue/service.test.ts cases at 47564f89 and 943f9975. Four then six failed as a resolved or replaced request continued through the session.

**Green run.**

All 276 focused tests passed after restoration. The first full run had 49 failures in Trade.pro, serviceRpc and App.home during concurrent builds including five second timeouts. The full suite passed 7,791 tests in 297 files on rerun with four workers and a 15 second test timeout. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 192 layout, 58 hosted, 22 static-site and one maintenance case with additional server startup time.

**Mutation probes.**

All 14 changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Keep a dismissed callback | Late unlock after dismissal at 37c55bcb |
| Drop the callback identity, failed read or pending state check separately | Held checks after a storage update |
| Ignore order ID or creation time separately | Reused request ID |
| Only consider the first row | Reordered saved requests |
| Remove the initial, signing, session or final check separately | Resolution before the check, during challenge, during grant or during the history read |
| Ignore order ID or timestamp before signing separately | Replaced metadata service tests |
| Drop keyboard focus handoff | Chrome replacement, removal and failed read |

**Pre-submission review.**

Reviewed the complete diff against d1dd84a4, #89, #370 and #372. Traced Waiting trades, saved stop recovery, the unlock gate, tab updates and the read session. Review found a request could change after unlock while a challenge or history read was in flight. Added failing service tests before correcting those boundaries. Rechecked cancellation of obsolete reads, retained user focus, reordering, dismissal, unchanged pending reads and no extra stop submission.

**Remaining work.**

Keep #89 open for physical devices, screen readers, 400% zoom and performance budgets. Chrome used a locked fixture at 320 CSS pixels with double text. No live sessions or cancellations were submitted. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: e5c9e5f8 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: ba1e8e9e | e2e/layout/saved-stop.spec.ts | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 5936624b | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 47564f89 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 943f9975 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts

## 2026-12-22 - Iteration 261, Conflicting cancellation evidence (#56)

Single and bulk cancellations now require agreement between HTTP status, named reason and any recognized gateway sentence. Contradictory nonce replies cannot trigger another cancellation. A single stop stays pending and the bulk count stays unknown. The shared reader rejects conflicting effect tags instead of choosing the first. Venue team files changed in src/venue/errors.ts and src/venue/wire.ts with their tests.

**Red run.**

With .env.example, vitest run src/core/utils/orderbookService/venue/service.test.ts at 0b3e0da7 reported 12 failed and 207 passed. Expected one signing step but got two. Expected pending but received refused. Adding Simple, Advanced, bulk and copy cases at b2e84778 gave 18 failed and 441 passed. Review at a9569b9e gave 7 failed and 474 passed including expected a malformed reply for conflicting effect tags.

**Green run.**

After restoration all 534 focused tests passed. The full suite passed 7,775 tests in 297 files with five workers. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 188 layout, 58 hosted, 22 static-site and one maintenance case. The hosted and static-site servers exceeded 60 seconds on the first startup. Retried with a temporary 240 second server startup allowance and unchanged tests.

**Mutation probes.**

All 11 changes were caught and restored. The cancellation reason mutation initially survived the service test because the service replaces the low-level error. Added direct assertions at e1bd42d9 and observed them fail with the mutation.

| Change | Failing check |
| --- | --- |
| Skip the single or bulk endpoint separately | Simple stop confirmation and bulk outcome notification |
| Ignore legacy conflicts, null or empty reasons separately | Contradictory single and bulk responses |
| Allow an empty conflict | Unknown bulk count |
| Remove typed status lookup | Single cancellation rate limit guidance |
| Disallow legacy nonce evidence | Single confirmed retry keeps one record |
| Allow two known effects or an extra fallback tag separately | Contradictory single stop and write reply reader |
| Report the wrong pending reason | Uncertain cancellation on both endpoints |

**Pre-submission review.**

Reviewed the full diff against 617b4543, #56 and earlier changes in #366, #367, #369 and #371. Traced Simple confirmation, Advanced row cancellation, market and account-wide controls, the saved stop and the retry boundary. Identified a reply combining a successful close with a refusal in one effect. Added failing tests before tightening the reader. Rechecked the final diff, known and legacy refusals, retry count, unknown copy and mixed results.

**Remaining work.**

Keep #56 open for the wider wording and remedy audit. Uncertain requests still need a history check. Tests used simulated responses. No live cancellations were sent. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 0b3e0da7 | src/core/utils/orderbookService/venue/service.test.ts | src/venue/errors.ts
- TDD-red: b2e84778 | src/components/trading/CancelOrderButton.test.tsx | src/venue/errors.ts
- TDD-red: a9569b9e | src/venue/wire.test.ts | src/venue/wire.ts

## 2026-12-22 - Iteration 260, Saved stop keyboard focus (#89)

Simple keeps keyboard focus in saved stop requests after closing a result or retrying a read. It prefers the next available action, then the previous one. Device help, a failed read or the Waiting trades toggle provide a destination when no row can be used. A wallet change or a move to another control cancels the focus handoff. Buttons have a 44 CSS pixel minimum height.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/CancelRecovery.test.tsx at f29eb45f reported four failed focus assertions and 27 passed. Chrome at 0544a262 found 42 pixel buttons and inactive controls in three cases. Adding WaitingTrades.test.tsx at 10aa4e69 gave seven failed and 155 passed. Review at 06f763c2 and 5e93147e showed missing device and retry focus and a spurious empty callback on wallet change. At e65ab46d a prior check failure prevented retry focus. At 8732223a a failed close also lost focus after simulated browser blur.

**Green run.**

All 167 focused tests passed. Full suite passed 7,749 tests in 297 files. The initial parallel run under high load had 48 failures in App.home and Trade.pro including a timeout. Three workers left one Trade.pro failure. All 69 Trade.pro tests passed in isolation and a clean full run passed with five workers. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 188 layout, 58 hosted, 22 static-site and one maintenance case. Allowed extra local server startup time.

**Mutation probes.**

All 12 changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Forget the read trigger | Successful saved stop retry |
| Start at the first row or skip reversing the earlier rows | Closing the middle or last row |
| Use the next disabled action | Skips a blocked check |
| Ignore intervening focus | Other control during close |
| Drop device or storage fallback separately | All checks blocked and failed reread |
| Freeze the recovery context | Wallet replacement |
| Skip failed close focus or honor stale check failure | Blur on failure and retry after failure |
| Drop the toggle callback | Final result in collapsed and expanded panels |
| Remove minimum height from both buttons | Chrome retry and close at 320 and 1280 pixels |

**Pre-submission review.**

Reviewed the complete diff against 27338c8b, #89 and earlier recovery and focus work in #370 and #368. Traced the Waiting trades toggle, saved result, local retry and unlock dismissal. Added failing tests before addressing blocked controls, storage errors, wallet changes and stale failures. Rechecked focus after a failed close, next and previous selection, independent navigation and the empty state after restoring probes.

**Remaining work.**

Keep #89 open for physical devices, screen readers, 400% zoom and performance budgets. The Chrome harness used a simulated saved result and locked key. No live cancellations were sent. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: f29eb45f | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 0544a262 | e2e/layout/saved-stop.spec.ts | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 10aa4e69 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: 06f763c2 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 5e93147e | src/features/simpleTrade/CancelRecovery.test.tsx | src/core/hooks/useCancelRecovery.ts
- TDD-red: e65ab46d | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 8732223a | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx

## 2026-12-22 - Iteration 259, Uncertain wallet sends (#56)

Send to wallet keeps conflicting gateway evidence pending. A misleading nonce refusal cannot trigger another signature. Only a matching reason or documented legacy sentence can establish a refusal. Blank verdicts and nonpositive sequence numbers stay unknown. Older zero records block a duplicate send without rewriting storage on read. Explicit null reasons also cannot cause order retries. Changed venue team file src/venue/errors.ts.

**Red run.**

With .env.example, vitest run src/core/utils/orderbookService/venue/service.test.ts at ce8e72df reported 7 failed and 196 passed. Expected sign once, got twice. Expected pending after reopening and a zero sequence incorrectly resolved. Adding src/core/hooks/useWithdraw.test.tsx at fe5ca2b1 gave 11 failed and 204 passed. Review at 972f39a8 and b6f16c09 found three and then four failures for null reasons, older records and a blank response.

**Green run.**

After restoration all 220 focused tests passed. Full suite passed 7,736 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 184 layout, 58 hosted, 22 static-site and one maintenance case. The first maintenance server startup timed out at 60 seconds. Retried with a temporary 240 second startup allowance and unchanged assertions.

**Mutation probes.**

All 11 changes were caught and restored. The whitespace probe first survived because the later refusal check also held the request pending. Added the malformed reply assertion at 1be40bec and observed it fail with the mutation.

| Change | Failing check |
| --- | --- |
| Exclude wallet sends | Conflicting retry after wallet send |
| Ignore conflicting text or reason separately | Pending after reopening for mismatched and empty reasons |
| Treat null as omitted | Ambiguous order with a null reason |
| Refuse legacy fallback | Legacy wallet refusal |
| Skip trimming in the refusal helper or logged response separately | Blank rejection hook and contradictory blank reply |
| Allow zero in the service or restore zero as received | Conflicting send after reopening and previously saved zero |
| Allow nonpositive sequence or blank success in the hook | Zero and negative sequence cases and blank refusal |

**Pre-submission review.**

Compared the full diff with 54d427c4, #56 and #369. Traced Send to wallet from confirmation to signature, saved request, response, copy and reload. Rechecked the valid nonce retry and known legacy and named refusals. Review found the older saved zero case, explicit null triggering legacy retry and blank success in the hook. Added regression tests before fixing these and repeated the diff and flow review.

**Remaining work.**

Keep #56 open for the wider copy and remedy audit. A positive sequence is required as evidence of a logged entry, consistent with order rejection checks. Ambiguous sends still require reconciliation. No live accounts or funds were used. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: ce8e72df | src/core/utils/orderbookService/venue/service.test.ts | src/venue/errors.ts
- TDD-red: ce8e72df | src/core/utils/orderbookService/venue/service.test.ts | src/lib/wallet/withdrawalRequests.ts
- TDD-red: fe5ca2b1 | src/core/hooks/useWithdraw.test.tsx | src/core/hooks/useWithdraw.ts
- TDD-red: fe5ca2b1 | src/core/hooks/useWithdraw.test.tsx | src/lib/wallet/withdrawalRequests.ts
- TDD-red: 972f39a8 | src/core/utils/orderbookService/venue/service.test.ts | src/lib/wallet/withdrawalRequests.ts
- TDD-red: 972f39a8 | src/core/hooks/useWithdraw.test.tsx | src/core/hooks/useWithdraw.ts
- TDD-red: b6f16c09 | src/core/utils/orderbookService/venue/service.test.ts | src/venue/errors.ts

## 2026-12-22 - Iteration 258, Saved trade recovery accessibility (#89)

Trade and History now describe saved request status, errors and the source of a match on the relevant recovery button. The check stays focusable while busy and ignores repeat activation. Controls meet the 44 CSS pixel height target and long market codes wrap. Replacement and matching updates retire stale failures and dismiss obsolete unlock prompts.

**Red run.**

With .env.example, vitest run src/components/trading/OrderRecovery.test.tsx at 0c71e95f reported four failed accessible descriptions and six passed. Chrome at fbccb317 failed all three sizes with control heights of 16, 40, 20 and 42 pixels and overflow at double text. Adding src/core/hooks/useOrderRecovery.test.tsx gave six failures at 4205120b and eight at 378578d8 including stale warnings and skipped focus. At f758ce98 and abf0f7cf Chrome expected zero dialogs and received one after a match and a replacement.

**Green run.**

All 20 focused tests and five targeted browser cases passed. Full suite passed 7,717 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 184 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 12 changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Drop the main or refresh description separately | Unresolved trade and saved details descriptions |
| Keep device block after match | Blocked device check |
| Drop busy guard or disable native button | Keyboard focus and repeat activation |
| Ignore request ID or action kind | Replacement and match failure cases |
| Drop outcome or error separately | Matched report and latest read failure descriptions |
| Ignore the requested ID or skip dismissing the held action | Chrome replacement dialog and dismissal event |
| Remove details sizing | Chrome 320 and 1280 pixel touch checks |

**Pre-submission review.**

Compared the complete diff with 5ed6d1b9, #89 and the earlier bulk focus and order submission changes in #368 and #369. Checked Trade and History, the Home summary, the mutation hook, unlock gate and browser fixture. Review reproduced a stale unlock after another tab found or replaced a request. Added tests before correcting it and verified the held action is discarded. Rechecked keyboard activation, Escape, focus return, the source warning and repeat checks after restoring probes.

**Remaining work.**

Keep #89 open for real screen readers, 400% zoom, phones and performance budgets. Chrome used a simulated saved request and locked key. No live order or wallet changes. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 0c71e95f | src/components/trading/OrderRecovery.test.tsx | src/components/trading/OrderRecovery.tsx
- TDD-red: fbccb317 | e2e/layout/order-recovery.spec.ts | src/components/trading/OrderRecovery.tsx
- TDD-red: 4205120b | src/core/hooks/useOrderRecovery.test.tsx | src/core/hooks/useOrderRecovery.ts
- TDD-red: 378578d8 | src/core/hooks/useOrderRecovery.test.tsx | src/core/hooks/useOrderRecovery.ts
- TDD-red: f758ce98 | e2e/layout/order-recovery.spec.ts | src/components/trading/OrderRecovery.tsx
- TDD-red: abf0f7cf | e2e/layout/order-recovery.spec.ts | src/components/trading/OrderRecovery.tsx

## 2026-12-22 - Iteration 257, Uncertain order submissions (#56)

Simple and Advanced keep a saved submission pending when a gateway status, reason or known sentence disagrees. A misleading stale nonce can no longer cause a second order. Logged refusals require matching evidence. An acceptance mixed with a refusal, bulk cancellation or withdrawal stays unknown. Confirmed refusals keep their existing guidance. Venue team files changed in src/venue/errors.ts and src/venue/orderJournal.ts. The latter now shares the cancellation rejection check.

**Red run.**

With .env.example, vitest run src/core/utils/orderbookService/venue/service.test.ts at 56f5ecc5 reported 8 failed and 174 passed. Expected length 1 but got 2 for a misleading nonce. Expected pending after reopening for contradictory replies. At 795c591a ten failed, then eleven at 2d937f03 including an empty conflict. Review at 987b4e50 reproduced two failures for conflicting nonce text and a bulk effect. The withdrawal case also failed at f41e050f with the partial review fix.

**Green run.**

After restoration the service and Advanced copy suites passed all 209 tests. Full suite passed 7,709 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 179 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 13 changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Ignore status, unknown reason, absent evidence or contradictory legacy text separately | Ambiguous order cases for misleading nonce, future reason, empty conflict and withdrawal text |
| Drop status kind lookup | Confirmed order refusal for rate limiting |
| Disallow legacy evidence | Nonce refresh and retry once |
| Drop trimming, sequence or verdict checks separately | Ambiguous order cases for blank reason, stale sequence and conflicting refusal |
| Allow a rejection, bulk cancellation or withdrawal independently beside acceptance | Mixed order cases keep the saved request pending |
| Restore main error classifier | Advanced local form reason test at d55d8495 got order details instead of unknown |

**Pre-submission review.**

Compared the full diff with e1132413, #56 and the cancellation changes in #366 and #367. Traced Simple trade, Advanced placement, nonce retry, recovery after restart and both copy paths. Added tests before fixing contradictory nonce text and unrelated effects. The first full run had one obsolete expectation for a gateway impersonating local validation. Required unknown and explicit diagnostic suppression, checked against main and restored. Rechecked the final diff, real stale nonce retry and confirmed refusals.

**Remaining work.**

Keep #56 open for the wider vocabulary and remedy audit. A pending submission still needs matching history. A missing row proves nothing. Tests use fixtures, with no live orders. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 56f5ecc5 | src/core/utils/orderbookService/venue/service.test.ts | src/venue/errors.ts
- TDD-red: 56f5ecc5 | src/core/utils/orderbookService/venue/service.test.ts | src/venue/orderJournal.ts
- TDD-red: 56f5ecc5 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 987b4e50 | src/core/utils/orderbookService/venue/service.test.ts | src/venue/errors.ts
- TDD-red: 987b4e50 | src/core/utils/orderbookService/venue/service.test.ts | src/venue/orderJournal.ts
- TDD-red: f41e050f | src/core/utils/orderbookService/venue/service.test.ts | src/venue/orderJournal.ts

## 2026-12-22 - Iteration 256, Bulk review access (#89)

Market and account-wide cancel buttons now describe the current count, scope and loss of queue position before confirmation. The initiating control describes its own result or warning. Dismissing review or unlock preserves the previous result. Focus returns after unlock or submission when the original button remains available and the user has not moved elsewhere.

**Red run.**

With .env.example, vitest run src/components/trading/CancelAllOrdersButton.test.tsx src/components/trading/AllMarketsCancel.test.tsx at 9ec998a8 reported 4 failed and 16 passed. At 6ef5e762 six failed. Chrome reported ten missing confirmation descriptions. At 90534dbc both Chrome unlock cases lost focus and the market test also lost the prior count. At 08d58a2f the held account-wide result disappeared. At 4fb9f2e1 focus stayed on the page body after pending. At 36adfe00 an older result obscured the device warning.

**Green run.**

After restoring probes all 27 focused tests passed. All 15 targeted Chrome cases passed. Full suite passed 7,687 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 179 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 12 changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Drop either review ID separately | Market details and changing account-wide count |
| Remove market status, market alert or global alert ID separately | Unknown count, refusal replacement and unresolved account-wide result |
| Clear results on opening review, holding confirmation or entering unlock separately | Dismissal, held request and unlock dismissal |
| Show prior result alongside a device block | Device warning priority |
| Skip focus return or take focus from another button | Pending focus cases |
| Forget the opening button | Dismissed market unlock |

**Pre-submission review.**

Reviewed the full diff against 4ad13593, #89, d27a3820 and iteration 255. Checked the shared dialog, signing gate and both controls. Reproduced loss of focus at the handoff from review to unlock. Added regression tests before fixing focus and retaining earlier results until a new request runs. Rechecked keyboard navigation, live count changes, separate markets, blocked devices, no send on dismissal and the zero result.

**Remaining work.**

Keep #89 open for real screen readers, phones, zoom and performance budgets. Chrome used fixture data and a locked test key. No live cancellation was sent. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 9ec998a8 | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: 9ec998a8 | src/components/trading/AllMarketsCancel.test.tsx | src/components/trading/AllMarketsCancel.tsx
- TDD-red: 90534dbc | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/useBulkCancelFocus.ts
- TDD-red: 08d58a2f | src/components/trading/AllMarketsCancel.test.tsx | src/components/trading/AllMarketsCancel.tsx
- TDD-red: 4fb9f2e1 | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/useBulkCancelFocus.ts
- TDD-red: 36adfe00 | src/components/trading/AllMarketsCancel.test.tsx | src/components/trading/AllMarketsCancel.tsx

## 2026-12-22 - Iteration 255, Bulk cancellation outcomes (#56)

Market and account-wide cancellations only report a count for a logged reply with one distinct cancelled order per unit and a matching final summary. Conflicting replies leave the count unknown. A mismatched error cannot trigger a second bulk send. Both controls explain confirmed refusals, and the market control shows the result while it remains mounted.

**Red run.**

With .env.example, vitest run src/core/hooks/venueWrites.test.tsx src/core/utils/orderbookService/venue/service.test.ts at 8ff62efa reported 4 failed and 196 passed. An HTTP 502 named bad_nonce caused two sends and contradictory results reported two cancellations. At 78706b61 eleven failed. Adding both control suites at 161202d6 gave 14 failed and 210 passed. Review tests at 827d4940 exposed six mixed scope or guidance failures. At 6ed3b410 two single-order replies still produced inappropriate advice.

**Green run.**

After restoration 233 focused checks passed across both controls, write hooks and service. Full suite passed 7,676 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 175 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 19 changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Ignore logged state, rejection or safe sequence separately | Inconsistent counts in both scopes |
| Ignore market, total or close reason separately | Inconsistent counts in both scopes |
| Accept fractional, zero, stale or duplicate IDs separately | Inconsistent counts in both scopes |
| Allow mixed scope | No cancellation on conflicting input |
| Retry a mismatched error or block the legitimate retry | 502 single send and 409 stale nonce |
| Accept conflicting rejection effects | Ambiguous bulk refusal |
| Omit market result | Unknown count then confirmed zero |
| Drop guidance, missing order filter, owner filter or refusal check separately | Typed bulk outcomes |

**Pre-submission review.**

Reviewed the full diff against d21c84a2, #56, 41e68918 and iteration 254. Checked the [pinned API](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/docs/engine/api.md#L436-L462) and [matching implementation](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/engine/venue-core/src/matching.rs). Corrected summary-only positive fixtures to include the required closes. Added tests before fixing mixed scope and single-order messages. Rechecked zero, wrong market, repeated sends, refusal evidence, both controls and the shared single cancellation validation.

**Remaining work.**

Keep #56 open for the wider copy audit. Responses were simulated against the pinned contract. No live orders were sent. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 8ff62efa | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCancelAllOrders.ts
- TDD-red: 8ff62efa | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 78706b61 | src/core/hooks/venueWrites.test.tsx | src/lib/orders/bulkCancelError.ts
- TDD-red: 161202d6 | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: 827d4940 | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCancelAllOrders.ts
- TDD-red: 6ed3b410 | src/core/hooks/venueWrites.test.tsx | src/lib/orders/bulkCancelError.ts

## 2026-12-22 - Iteration 254, Single cancellation recovery (#56)

Single order cancellation now explains rate limits, wallet and access problems, and confirmed trading pauses. A contradictory reply keeps the request pending across reload. Only a matching stale nonce response can trigger the existing retry after dispatch.

**Red run.**

With .env.example, vitest run src/lib/orders/cancellable.test.ts src/components/trading/CancelOrderButton.test.tsx at 8243b86c reported 6 failed and 53 passed. The button gave generic advice. The copy check also rejected the first ownership wording. At 6e1ea656 the expanded run reported 13 failed including two signing calls instead of one for 502 and 403 responses named bad_nonce. Other uncertain replies were saved as refused. At 78eadda3 stale sequences and mismatched reasons raised this to 15 failures. At 78879a5c a blank logged verdict still cleared the pending state.

**Green run.**

After restoring probes, 2,402 focused tests passed across the button, helper, copy, service, write hooks and Simple waiting list. Full suite passed 7,652 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 175 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 17 changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Remove rate guidance | Rate-limited cancellation |
| Drop ownership, wrong wallet or expiry separately | Cancel button next step |
| Ignore HTTP status or reason separately | 502 and contradictory replies |
| Drop halt or recovery guidance separately | Definite service refusal |
| Let mismatched errors reach retry | One signature for contradictory cancel |
| Omit logged, blank, stale, duplicate, reason or sequence checks separately | Pending request after reload |
| Release all records or retain logged refusals | Pending and definite refusal tests |

**Pre-submission review.**

Reviewed the full diff against e8f9d98f, #56, 76d15f98 and the Simple and shared cancellation flows. Traced the notification hook through the gateway, retry and saved request logic. Reproduced a second signature after an ambiguous HTTP failure and false refusals from inconsistent logged replies. Added tests before each fix. Rechecked the existing valid 409 retry, missing order handling, no raw diagnostics, exact cancellation evidence and repeat blocking after reload.

**Remaining work.**

Keep #56 open. Bulk cancellation has a separate reply and retry path to check next. Service tests used simulated responses and no live cancellation. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 8243b86c | src/lib/orders/cancellable.test.ts | src/copy/terminal.ts
- TDD-red: 8243b86c | src/lib/orders/cancellable.test.ts | src/lib/orders/cancellable.ts
- TDD-red: 6e1ea656 | src/lib/orders/cancellable.test.ts | src/lib/orders/cancellable.ts
- TDD-red: 6e1ea656 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 78879a5c | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts

## 2026-12-22 - Iteration 253, Waiting list navigation (#89)

Show more moves focus to the first new waiting trade. Refresh keeps focus through the read and blocks repeated activation. Connect, retry and device controls describe the relevant help. Links that leave the page announce the draft warning. Waiting list actions use the existing 44px touch style.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/WaitingTrades.test.tsx at 3d300a4e reported 4 failed and 120 passed for focus and descriptions. At a77f7538 six failed including connect and access. Both Chrome layouts failed on focus and targets as short as 16px. At 9bc7451e all three Chrome cases lost focus during refresh. With a controlled read at 4b5deb2d all three still failed and the unit check found no aria-disabled state.

**Green run.**

All 127 waiting trade checks and three focused Chrome cases passed after restoration. Full suite passed 7,620 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 175 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All changes were restored.

| Change | Failing check |
| --- | --- |
| Drop connect help or device draft warning separately | Connect and key help |
| Remove access or history description separately | Access failure |
| Remove manage warning | Manage draft loss |
| Drop status ID | Retry after failure |
| Focus second new row | Show more |
| Drop aria-disabled or restore native pending disable separately | Unlock retry |
| Allow repeat activation | Chrome duplicate read at all three scales |
| Remove touch sizing from list controls | Chrome at 100% and 200% |

**Pre-submission review.**

Reviewed the full diff against 2b28eda8, #89, 155a2c38, 625b0eba and the private read hook. Chrome exposed focus loss from native disabling. Added red checks before fixing it. The hook prevented duplicate reads even with the button guard removed, so the unit test missed that mutation. Added a browser check at d3b0acf8 which failed with Duplicate waiting read before restoring the guard. Rechecked both list expansions, Tab order, privacy before connect, draft links and retry after a failed read.

**Remaining work.**

Keep #89 open. Chrome used fixture data and touch emulation at 320px with 100%, 200% and 400% text. Real screen readers, phone performance and browser zoom remain to qualify. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 3d300a4e | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: a77f7538 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: 4b5deb2d | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx

## 2026-12-22 - Iteration 252, Stop refusal guidance (#56)

Simple now explains how to respond when a stop request meets a rate limit, a trading pause, expired access or a wallet mismatch. Local blocks point to the relevant saved request or browser action. Unsent and uncertain outcomes no longer claim the exchange reported them.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/WaitingTrades.test.tsx at 42b074b5 reported 4 failed and 100 passed. Guidance was generic and a lost reply carried exchange attribution. At 51ce38d6 the same suite reported 13 failed and 101 passed including local blocks and dispatch checks. The copy guard rejected a long word. At 90892064 review cases reported 5 failed and 115 passed for local errors after dispatch and two logged refusals.

**Green run.**

All 2,283 focused waiting trade, copy and service tests passed after restoration. Full suite passed 7,613 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 172 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 17 probes failed their intended checks and were restored.

| Change | Failing check |
| --- | --- |
| Remove lock guidance, confuse another tab, leak diagnostics, swap saved receipt or changed record guidance separately | Local block descriptions |
| Ignore dispatch | Direct stop hook before send |
| Replace rate limit, halt, recovery, expiry or wrong wallet guidance individually | Specific next step |
| Accept local errors as refusals | Local failure after dispatch |
| Drop logged expiry, ownership or missing handling separately | Logged stop refusal |
| Restore source on network failures | Network attribution |
| Hide refusal guidance in the dialog | Specific next step |

**Pre-submission review.**

Reviewed the full diff against ba36977e, #56, iterations 250 and 251, the service send callback, journal codes and venue error definitions. Local validation can prevent a new order but cannot confirm a sent stop. Added failing checks before correcting this and handling logged account errors. Rechecked the final diff for one attempt, leaked details, missing orders, saved records and accessible descriptions.

CI follow-up. Run 51156526354 measured the moving back button at 43.999969482421875px on f5e3cbe9. The test now waits for the sheet transform to finish on both openings before measuring. The 44px threshold is unchanged. A temporary 43px minimum failed as expected. After restoration all eight repeated cases, all 172 layout cases and both type checks passed. Only the test and this evidence changed.

**Remaining work.**

Keep #56 open for the wider copy audit. The stop flow used simulated responses. No live order was sent. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 42b074b5 | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/stopTrade.ts
- TDD-red: 51ce38d6 | src/features/simpleTrade/WaitingTrades.test.tsx | src/core/hooks/useStopWaitingTrade.ts
- TDD-red: 42b074b5 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/StopWaitingTrade.tsx

## 2026-12-22 - Iteration 251, Stop review access (#89)

Simple stop review connects confirmation to the trade, remaining amount, price, held funds and risk. The return button describes the outcome and guidance. Long prices wrap, the sheet scrolls and touch actions measure at least 44 CSS pixels.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/WaitingTrades.test.tsx at 6eda0fd9 reported 3 failed and 96 passed. Both descriptions and sheet scrolling were missing. At 2cd395e2 the missing trade guidance and target checks raised this to 5 failed. Chrome failed both layouts at 73a20c1d and again with touch enabled at 64b7bb35. At 320px the panel overflowed. At 1280px the four controls measured 36, 40, 42 and 40px high.

**Green run.**

All 101 waiting trade tests and both new Chrome cases passed. Full suite passed 7,589 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 172 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Each change failed its check and was restored.

| Change | Failing check |
| --- | --- |
| Remove details or race ID separately | Exact trade and risk |
| Remove trade ID | Uncertain outcome |
| Remove outcome ID | Missing trade help |
| Disable sheet scrolling | Enlarged text |
| Drop target class on opener or back separately | Large touch targets |
| Omit long price wrapping | Chrome 320px at 200% text |

**Pre-submission review.**

Reviewed the diff against 265e165c, #89, 8920a1b8, iteration 250 and the shared sheet. Corrected the browser test to emulate touch and wait for the opening animation, then repeated red before applying the fix. Restricted the fixture gate to simulated stop callbacks. Rechecked buy and sell terms, missing and unknown results, Tab, Shift+Tab, Escape and return focus. The actual signing and dispatch checks are unchanged.

**Remaining work.**

Keep #89 open for real screen reader, phone, zoom and performance qualification. Chrome used fixture data and simulated a lost reply. No live stop was sent. Generic exchange attribution after a lost reply needs a separate #56 copy check. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 6eda0fd9 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/StopWaitingTrade.tsx
- TDD-red: 2cd395e2 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx

## 2026-12-22 - Iteration 250, Cancellation storage recovery (#56)

Cancellation guidance now distinguishes a failed local save before sending from a lost or unreadable record after sending. Simple uses the actual send boundary. The shared Cancel control treats an unreadable record conservatively and points to waiting orders and saved requests.

**Red run.**

With .env.example, vitest run src/components/trading/CancelOrderButton.test.tsx src/lib/orders/cancellable.test.ts at 86da40a3 failed four and passed 45. The service test at 22c0a162 failed after one simulated DELETE. At 26663f8b five Simple cases lacked storage guidance. At acfcf783 five checks caught incorrect source attribution or missing reload guidance. At bb78ad4a both changed record checks failed.

**Green run.**

All 2,304 focused checks passed after restoring probes. Full suite passed 7,584 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven changes were caught and restored.

| Change | Failing check |
| --- | --- |
| Drop storage help, claim unsent or expose diagnostics | Cancel control recovery |
| Restore generic read failure | Service dispatch test |
| Lose full list, send boundary or read remedy | Simple stop messages |
| Restore exchange attribution or remove specific status | Simple dialog |
| Ignore changed records separately in both paths | Unknown outcome and saved request guidance |

**Pre-submission review.**

Reviewed the full diff against be4aa731, #56, 59ce0548, the journal, notification hook and both controls. Reproduced a read failure while recording a reply. The previous Simple flow could call that a refusal. Added tests for local attribution, recovery when refresh is unavailable and records changed after dispatch. The guard required closer hook coverage. Added direct tests at f9345746 and confirmed both failed with the original hook restored temporarily. Rechecked full storage, one dispatch, repeat blocking and no raw diagnostics.

**Remaining work.**

Keep #56 open for the wider copy audit. Tests use simulated dispatch and storage failures. No live order was sent. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 86da40a3 | src/lib/orders/cancellable.test.ts | src/lib/orders/cancellable.ts
- TDD-red: 86da40a3 | src/lib/orders/cancellable.test.ts | src/copy/terminal.ts
- TDD-red: 26663f8b | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/cancelRecovery.ts
- TDD-red: 26663f8b | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/stopTrade.ts
- TDD-red: 26663f8b | src/features/simpleTrade/WaitingTrades.test.tsx | src/core/hooks/useStopWaitingTrade.ts
- TDD-red: 26663f8b | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/StopWaitingTrade.tsx

## 2026-12-22 - Iteration 249, Saved stop access (#89)

Each saved stop action describes its own trade, status and recovery guidance. Pending checks describe the read-only scope. Reports include the last check time and coverage limits. A blocked check identifies the device link, which has a minimum height of 44 CSS pixels.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/CancelRecovery.test.tsx at 20f3e056 failed three accessible description checks and passed 23. At c87acc77 the device case also failed (4 failed, 23 passed). At 7847da3a two checks failed for missing source qualification and 25 passed.

**Green run.**

All 27 focused tests passed before and after probes. Full suite passed 7,567 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed the focused tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove refresh notice ID or reuse one row ID | Local read and separate trades |
| Drop state, scope or error ID separately | Uncertainty, no repeat and close failure |
| Drop report, time, limits or source ID separately | Observation and receipt descriptions |
| Drop device ID, remove pending restriction or shrink link | Blocked check and enabled close |

**Pre-submission review.**

Reviewed the full diff against ea0aa779, #89, receipt precedence in e60726e9 and the separate actions in #360. Found that report and receipt descriptions lacked the source qualification. Added failing tests and included the existing explanation. Rechecked two pending trades, list changes from another tab, error cleanup, blocked device access and closing a saved receipt. No changes to dispatch or signing.

**Remaining work.**

Keep #89 open for physical device, screen reader and performance qualification. The focused tests use fixture receipts and simulated checks. Chrome covers regressions. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 20f3e056 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: c87acc77 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 7847da3a | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx

## 2026-12-22 - Iteration 248, Saved stop recovery (#56)

Saved stop requests explain how to retry a local read, check a pending trade or close a known result. Closing a saved result has its own progress and error messages. A check failure cannot replace a newer receipt from another tab.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/CancelRecovery.test.tsx at 0dbee16e failed three recovery checks and passed 17. At 01149480 the expanded tests failed six and passed 17, including incorrect close progress and stale alerts before and after a receipt arrived.

**Green run.**

All 2,116 recovery, waiting trade and copy tests passed before and after probes. Full suite passed 7,563 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Nine mutations failed the recovery tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove local read, check or close guidance separately | Correct retry action |
| Substitute check failure or busy label for close | Known result recovery and progress |
| Change action kind while busy or failed | Close progress or retry |
| Drop kind match | Receipt supersedes failed check |
| Show stopped for pending | Unresolved stop stays unknown |

**Pre-submission review.**

Reviewed the diff against 7fc872d9, #56 and receipt precedence in e60726e9. Found that failed checks could leave an alert on a known result. Added failing tests for both update orders and recorded which action produced the message. Rechecked local refresh, explicit retry, close without unlock, wallet changes and late checks. The refresh instruction is specific to the panel that offers the button. No stop is resubmitted.

**Remaining work.**

Keep #56 open for the wider copy audit. Recovery tests use fixture receipts and simulated failures. Chrome covers regressions. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 0dbee16e | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx
- TDD-red: 0dbee16e | src/features/simpleTrade/CancelRecovery.test.tsx | src/copy/cancelRecovery.ts
- TDD-red: 01149480 | src/features/simpleTrade/CancelRecovery.test.tsx | src/core/hooks/useCancelRecovery.ts

## 2026-12-22 - Iteration 247, Transfer record access (#89)

Transfer record actions have a minimum height of 44 CSS pixels and describe the relevant error. A keyboard retry keeps focus while reading and on failure. Success focuses the record heading unless the user has moved away. Pointer retries leave focus alone.

**Red run.**

With .env.example, vitest run src/App.home.test.tsx at 9c841fc2 failed three description and focus checks and passed 43. At d4e7c277 a pending retry leaked into another transfer (1 failed, 48 passed). At 1fbb62b0 a successful retry briefly changed the status into an alert (1 failed, 49 passed).

**Green run.**

All 50 route tests passed before and after probes. Full suite passed 7,556 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed the route tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop either description or either height separately | Broken link and retry controls |
| Remove heading focus or pending disabled state | Keyboard success and slow retry |
| Drop blur or pointer guard | Tab away and pointer activation |
| Remove busy guard or restore transient alert | Slow successful read |
| Remove path key | Navigation during retry |

**Pre-submission review.**

Reviewed the diff against c184618a, #89, earlier route and destination checks in f9efc86e and 047bc0e5 and the messages in #358. Found that a pending button followed navigation to a new transfer and that success briefly restored a failure alert. Added failing tests, scoped retry state by path and limited pending feedback to active reads. Rechecked repeated activation, success, failure, pointer activation, deliberate focus changes and navigation.

**Remaining work.**

Keep #89 open for device, screen reader and performance qualification. Transfer checks use a fixture in the application route tests. Chrome suites cover regressions. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 9c841fc2 | src/App.home.test.tsx | src/pages/NetworkRecord.tsx
- TDD-red: d4e7c277 | src/App.home.test.tsx | src/pages/NetworkRecord.tsx
- TDD-red: 1fbb62b0 | src/App.home.test.tsx | src/pages/NetworkRecord.tsx

## 2026-12-22 - Iteration 246, Transfer record guidance (#56)

An invalid transfer record link points to Back to transfers. A failed network read explains how to use Check again to read the record. Both messages use the same names as the actions on the page.

**Red run.**

With .env.example, vitest run src/App.home.test.tsx at 8463cb4b failed four alert text checks and passed 39. Broken links and failed reads lacked the next action for both deposits and withdrawals.

**Green run.**

All 2,045 route and copy checks passed before and after probes. Full suite passed 7,549 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Six mutations failed the route tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop either remedy separately | Invalid link or read failure guidance |
| Suggest sending again | Read only recovery |
| Swap deposit and withdrawal destinations | Correct transfer list |
| Expose raw network error | Private details absent |
| Disable retry handler | Explicit retry loads the block |

**Pre-submission review.**

Reviewed the full diff against 6ce2fe28, #56, shared record routes in f9efc86e and destination checks in 047bc0e5. Verified that invalid links make no connection, valid links retain their scope and a failed read shows no transaction. Confirmed both transfer kinds recover through one requested retry. Only the copy deck changed in production. No further findings.

**Remaining work.**

Keep #56 open for the wider copy audit. The network fixture exercises the application route without a live transfer. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 8463cb4b | src/App.home.test.tsx | src/copy/history.ts

## 2026-12-22 - Iteration 245, Order lookup focus (#89)

Check past order keeps keyboard focus while the index is being read. The button describes pending, missing, changed and failed reads. Repeated submissions share the existing guard. An edit or successful retry removes stale feedback.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/PastOrderLookup.test.tsx at 4969a0ba failed the pending state assertion and passed 34. Chrome lost focus after Enter on the touch layout. At 739bb89c the expanded run failed six and passed 29, including missing and changed index descriptions.

**Green run.**

All 35 focused tests and the keyboard Chrome case passed. Full suite passed 7,545 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Nine mutations failed the focused tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Restore native disable or remove pending announcement | Pending control |
| Skip active request guard | One read on repeated submit |
| Remove status ID | Loading description |
| Skip missing, changed or failed association separately | Corresponding lookup guidance |
| Leave stale association after edit or successful retry | Description cleanup |

**Pre-submission review.**

Reviewed the full diff against cc1e68ec, #89, touch targets in af31cc7 and recovery in #355 and #356. Checked repeated clicks and form submission during a delayed response, invalid IDs, failed reads, index regressions, successful retry and Shift+Tab back to the input. The active request guard still blocks duplicate work. No further findings.

**Remaining work.**

Keep #89 open for physical device, screen reader and performance qualification. Chrome uses fixtures. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 4969a0ba | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 739bb89c | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx

## 2026-12-22 - Iteration 244, Past order recovery (#56)

Past order lookup gives a specific next step when an order is missing, the index cannot be read or the index is behind. Users can check the ID and pair or retry the lookup later. None of these states establishes an outcome.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/PastOrderLookup.test.tsx at 336c4b2 failed three missing recovery checks and passed 31. At ec44a85 the lookup, waiting trades and copy run failed seven checks and passed 2,117. Chrome failed the updated missing order guidance after keyboard submission.

**Green run.**

All 2,124 focused tests and the keyboard Chrome case passed. Full suite passed 7,544 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Six mutations failed the focused tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop each remedy separately | Missing order, failed read and delayed index guidance |
| Discard successful result | Verified outcome after retry |
| Clear ID on failed read | ID retained for retry |
| Add an extra lookup | Request counts before retry |

**Pre-submission review.**

Reviewed the diff against c59e3d2, #56, saved ID recovery in #354 and keyboard correction in #355. Replaced an assertion on a fresh mock with a count of the actual retry reads. Rechecked the public lookup with no trading key, keyboard submission, retained ID, absence of a premature recorded outcome and explicit retry through a verified file. Only the shared messages changed in production.

**Remaining work.**

Keep #56 open for the wider copy audit. Index and network responses use fixtures. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 336c4b2 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/copy/waitingTrades.ts

## 2026-12-22 - Iteration 243, Order ID access (#89)

Past order lookup links a specific correction to invalid digits, leading zeros or oversized IDs. The user keeps their input and keyboard focus. Empty fields stay quiet.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/PastOrderLookup.test.tsx at 78a95b6 failed three aria-invalid checks and passed 28. At b033d6c both Chrome widths failed the accessible description check. At 409c322 the first full run failed two reading checks in copy.test.ts (7,539 passed).

**Green run.**

All 31 focused tests and both keyboard Chrome cases passed. After simplifying two lines, 2,033 copy and lookup checks passed. Full suite passed 7,541 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Ten mutations failed the focused tests and were restored before the final full suite.

| Change | Failing check |
| --- | --- |
| Drop invalid state, description ID or alert separately | Field state and feedback |
| Flag valid or empty input separately | Correction and initial state |
| Skip submit guard or button guard | No pending lookup and disabled action |
| Remove each specific correction separately | Leading zero, digits and overflow guidance |

**Pre-submission review.**

Reviewed the diff against d572621, #89, touch sizing in af31cc7, saved ID recovery in #354 and signed outcomes. Removing the submit guard initially survived because the client also validates IDs. Added a check for the transient loading state at 409c322 and confirmed it failed under mutation. Simplified two messages flagged by the reading checks. Rechecked the final diff, exact maximum ID, empty state and keyboard correction followed by Enter at 320px with 200% text and 1280px with normal text.

**Remaining work.**

Keep #89 open for physical screen reader and phone performance qualification. Chrome uses fixture orders. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 78a95b6 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 78a95b6 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/copy/waitingTrades.ts

## 2026-12-22 - Iteration 242, Saved order recovery (#56)

When a tab cannot read a saved order ID, the notice directs the user to enter the ID and check the order. Without an index it points to the Order History link for file checks. Both messages use the visible action names.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/WaitingTrades.test.tsx at 382c7e9 failed both recovery text checks and passed 86. A damaged saved value and a blocked storage read both gave the same notice without a next step.

**Green run.**

All 88 focused tests passed before and after restoring probes. Full suite passed 7,535 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Six mutations failed the recovery tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop manual instructions or hide notice | Damaged ID on reload |
| Remove history destination or file guidance separately | Storage unavailable without index |
| Select the wrong notice for each index state separately | Available action in each state |

**Pre-submission review.**

Reviewed the diff against 9fdfc8b, #56, saved ID removal in 7bca9c6 and the reference file flow from 3ddee31. Checked the actual manual lookup control and file destination, disabled storage, no duplicate missing index notice, manual edits after forgetting and independent save and removal failures. No order or stop is sent. No further findings.

**Remaining work.**

Keep #56 open for the broader copy and recovery audit. Storage failures were simulated. Chrome uses fixtures. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 382c7e9 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/FollowedOrderPanel.tsx
- TDD-red: 382c7e9 | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts

## 2026-12-22 - Iteration 241, Order reference access (#89)

The Follow order action describes what changes and which order it would replace. Saving an order reference describes the wallet privacy notice. Download and file selection errors stay attached to their respective controls.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/WaitingTrades.test.tsx at ac6dfc0 failed four accessible description checks and passed 82. At 6e47e8c the independent recovery test failed because choosing a file cleared the download warning (1 failed, 86 passed).

**Green run.**

All 87 focused tests passed before and after restoring probes. Full suite passed 7,533 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Nine mutations failed the focused tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove privacy or download error ID separately | Save description |
| Remove read error ID or keep a stale reference | Picker rejection and recovery |
| Remove effect ID | First follow |
| Remove replacement ID or announce incoming number instead | Exact existing order |
| Clear download on choice or clear picker on save | Independent retries |

**Pre-submission review.**

Reviewed the diff against 6eb1bc7, #89, scope validation from 3ddee31 and closed preview behavior from c6ba442. Found that choosing a file removed the separate failed save warning. Added a failing test and separated selection reset from full reset. Rechecked first follow, replacement, retries, closed and stale selections, summary focus and the absence of automatic order actions.

**Remaining work.**

Keep #89 open for device, screen reader and performance qualification. Chrome uses fixtures. Accessible description checks do not verify speech on a physical device. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: ac6dfc0 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/OrderReferenceFile.tsx
- TDD-red: 6e47e8c | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/OrderReferenceFile.tsx

## 2026-12-22 - Iteration 240, Draft file recovery (#56)

Simple trade explains how to recover from a rejected draft file. Oversized files are rejected before reading. For oversized or malformed files the picker asks for the saved draft. A read failure offers a retry.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/WalletDraftFile.test.tsx at 6351478 failed all three new alert text checks and passed the existing ten. Each failure used the same message without a recovery step.

**Green run.**

All 13 focused tests passed before and after restoring probes. Full suite passed 7,528 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Six mutations failed the recovery tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Return generic invalid message for size or read failure separately | Size reason or retry |
| Remove each of the three next steps separately | Recovery action for each refusal |
| Display the read exception | Private file detail absent |

**Pre-submission review.**

Reviewed the full diff against d67895b, #56, the file parser, earlier wallet handoffs and picker descriptions in #351. Confirmed that a failed selection cannot apply a trade, the picker clears for retry, later choices win and wrong market and network still have dedicated guidance. The alerts remain linked to the file field. No changes to signing or uncertain write outcomes. No further findings.

**Remaining work.**

Keep #56 open for the wider vocabulary and refusal audit. File read failures were simulated in component tests. Browser checks use fixtures. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 6351478 | src/features/simpleTrade/WalletDraftFile.test.tsx | src/features/simpleTrade/WalletDraftFile.tsx
- TDD-red: 6351478 | src/features/simpleTrade/WalletDraftFile.test.tsx | src/copy/tradeView.ts

## 2026-12-22 - Iteration 239, Wallet draft access (#89)

Wallet draft controls have a minimum height of 44 CSS pixels. Use this draft describes the exact trade preview. Keyboard activation focuses the restored status. Save describes file privacy and any save failure. File selection describes its own errors.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/WalletDraftFile.test.tsx at 59691ae had 3 failures and 5 passes. The action lacked a description, keyboard focus was lost and sizing failed. At e84724a both fresh browser cases failed with 20 to 38 pixel controls, empty descriptions and inactive status. At 8176406 the save and file controls failed toHaveAccessibleDescription (2 failed, 8 passed).

**Green run.**

All 10 focused tests and both focused Chrome handoffs passed. Full suite passed 7,523 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop summary, link, save, picker or apply height separately | Full size draft controls |
| Remove preview association | Exact trade description |
| Skip focus or drop the pointer guard | Keyboard restore and explicit click |
| Drop privacy or amount warning association | Save description |
| Lose picker warning or retain a stale ID | Rejected file followed by a valid choice |

**Pre-submission review.**

Reviewed the full diff against 182f6d0, #89, earlier reflow work f3b9b8b, market links and wallet change resets. The first change left save privacy and error messages disconnected from the controls. Added failing tests and split save and read errors. Rechecked both trading sides in fresh Chrome contexts, pointer and Enter activation, exact amounts, replacement files, clean URLs and no order dialog.

**Remaining work.**

Keep #89 open for physical device, assistive technology and performance qualification. Chrome uses fixture markets. Invalid file guidance still needs a remedy (#56). Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 59691ae | src/features/simpleTrade/WalletDraftFile.test.tsx | src/features/simpleTrade/WalletDraftFile.tsx
- TDD-red: 8176406 | src/features/simpleTrade/WalletDraftFile.test.tsx | src/features/simpleTrade/WalletDraftFile.tsx

## 2026-12-22 - Iteration 238, Simple price recovery (#56, #89)

Simple recent prices explain when the feed is busy and when cached updates are paused. The chart and refresh button describe the warning. Manual checks, focus and reconnection respect the existing one minute wait after a rate limit.

**Red run.**

With .env.example, vitest run src/features/simpleTrade/RecentPrices.test.tsx at eb3a000 had 3 failures and 14 passes. Both busy cases showed generic errors and a retry made two calls instead of one. At 4162d54 the retry failed toHaveAccessibleDescription (1 failed, 18 passed).

**Green run.**

All 19 focused tests passed. Full suite passed 7,518 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance check.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Ignore 429 or remove either busy message | First read and retained price guidance |
| Allow early manual or focus checks or drop disabled state | Manual retry and focus |
| Allow early reconnect or delay focus recovery | Hidden wait and resume |
| Shorten the interval | Existing rate limit polling test |
| Drop control warning, chart warning or spacing description | Accessible cached chart through retry |

**Pre-submission review.**

Reviewed the full diff against c8609af, #56, #89, the venue read, original polling in f105471 and keyboard behavior in #349. Initial review found the warning was absent from the control and chart descriptions. Added a failing test before fixing and rechecked retained data, ordinary failures, focus after skipped polling, reconnect, no private diagnostics and automatic recovery.

**Remaining work.**

Keep #56 and #89 open for broader copy and device checks. The wait belongs to the current query and does not persist across reloads. Rate limit and timer tests use simulated reads and time. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: eb3a000 | src/features/simpleTrade/RecentPrices.test.tsx | src/core/hooks/useRecentPrices.ts
- TDD-red: eb3a000 | src/features/simpleTrade/RecentPrices.test.tsx | src/features/simpleTrade/RecentPrices.tsx
- TDD-red: 4162d54 | src/features/simpleTrade/RecentPrices.test.tsx | src/features/simpleTrade/RecentPrices.tsx

## 2026-12-22 - Iteration 237, Simple price controls (#89)

Simple buy and sell price guard summaries, recent price details and refresh controls have a 44 CSS pixel minimum height across pointer types. The refresh button retains keyboard focus during checks and announces when it is unavailable.

**Red run.**

With .env.example at 5592bb6, both Simple guard tests failed toHaveClass and 51 tests passed. The initial layout harness replaced the form, so the browser test moved to the hosted suite. Touch already passed. At fcff552 the mouse cases measured 32px at 320px and 16px at 1280px instead of 44px (2 failed, 4 passed). At 980517f the adjacent price controls also failed the minimum height check. At 74961a9 the pending retry failed toBeEnabled (5 failed, 62 passed).

**Green run.**

All 67 focused tests passed. Full suite passed 7,513 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 170 layout, 58 hosted, 22 static-site and one maintenance check.

**Mutation probes.**

Seven probes failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop guard minimum height | Buy and sell independently |
| Drop details or refresh minimum height | Recent price details and failed check retry |
| Restore native disabled, omit busy state or leave it set | Retry focus and availability through recovery |

**Pre-submission review.**

Compared the full diff with aa3db51, #89, prior Simple review work 7ae90d0 and the coarse pointer stylesheet. Chrome showed that touch rules already enlarged the guard. Verified the change on mouse and touch, with Enter, tap, 320px, doubled text and 1280x720. Review found nearby short controls and a disabled refresh that could drop focus. Added failing tests before fixes. The query hook prevents duplicate reads. No change to order submission or price limits.

**Remaining work.**

Keep #89 open for physical device, assistive technology and performance qualification. Chrome uses the hosted fixture and simulated input. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 5592bb6 | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 980517f | src/features/simpleTrade/RecentPrices.test.tsx | src/features/simpleTrade/RecentPrices.tsx
- TDD-red: 74961a9 | src/features/simpleTrade/RecentPrices.test.tsx | src/features/simpleTrade/RecentPrices.tsx

## 2026-12-22 - Iteration 236, Faucet recipient checks (#56)

Test coins now asks the user to check their wallet when a local faucet reply names a different or malformed recipient. The same account in another address format is accepted. Contradictory local and Sepolia coin or recipient replies use the existing unknown outcome guidance.

**Red run.**

With .env.example and Node 22, vitest run src/pages/Faucet.test.tsx src/lib/faucet/api.test.ts at 821dec7 had 5 failures and 32 passes. Four contradictory recipients triggered success and the client resolved a different address. At 18c0c49, review exposed four inconsistent error messages including a Sepolia type error. An equivalent address also failed in jsdom. At 6bce72f the API tests used Node like the address tests, leaving 4 failed and 38 passed.

**Green run.**

All 42 focused tests and 7,508 tests in 297 files passed. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 52 hosted, 22 static-site and one maintenance check. The initial layout run passed 169 and missed the first recent trade after Home at 320px. All 170 passed on a separate full rerun without changes, including both faucet recipient cases.

**Mutation probes.**

Seven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Bypass local recipient check | Contradictory destination in the form |
| Compare local text literally | Same account in another format |
| Require the optional address | Own origin request with no recipient echo |
| Ignore a different asset | Unexpected local coin |
| Ignore a different token or drop the address type check | Contradictory Sepolia replies |
| Compare Sepolia casing literally | Checksum casing |

**Pre-submission review.**

Compared the full diff with 18821a7, #56, d337e80, registration checks and both request paths. Review found malformed Sepolia recipients could raise a type error. Reproduced this and inconsistent coin messages before fixing. Checked real Chrome with intercepted replies for alternate account formats and a different valid account. No automatic retries, changed endpoints or extra requests.

**Remaining work.**

Keep #56 open for the wider copy audit. The optional recipient can be checked only when supplied. Tests use fixtures and do not confirm live delivery. The intermittent recent trades viewport check remains a follow-up for #89. Used tracked UX learnings because the maintained Mitrio file was absent.

- TDD-red: 821dec7 | src/lib/faucet/api.test.ts | src/lib/faucet/api.ts
- TDD-red: 18c0c49 | src/lib/faucet/api.test.ts | src/lib/faucet/api.ts

## 2026-12-12 - Iteration 235, Saved funding touch targets (#89)

Simple funding gives the saved transfer disclosure a minimum height of 44 CSS pixels when reopened or restored. The History link for an unmatched transfer has the same minimum height.

**Red run.**

With .env.example at ac33752, 4 failed and 77 passed. The pending and finalized summaries in both paths failed toHaveClass("min-h-[44px]"). At 4900455, 3 failed and 78 passed. The History link failed the same check for absent, wrong reference and wrong coin records.

**Green run.**

All 81 funding flow tests passed. The full suite passed 7,498 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 168 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Five probes failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove form summary sizing | Reopening a saved transfer and unrelated receipt handoff |
| Remove restored summary sizing | Reloading an uncertain transfer and reconnecting a sell |
| Remove History minimum height | Unmatched journal cases |

**Pre-submission review.**

Compared the full diff with 2b56a1a, #89, restored tracker 6f015a8 and transfer result controls. Review found the History fallback also lacked the target height. Added failing tests before matching the other result links. Rechecked native details behavior, pending and finalized records, original amounts, History destination and no repeat submission.

**Remaining work.**

Keep #89 open for physical device, assistive technology and performance qualification. Flow tests exercise fixture records and CSS classes. Chrome regression coverage does not measure these saved record states on a phone. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: ac33752 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: ac33752 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/RestoredFundingTracker.tsx
- TDD-red: 4900455 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/RestoredFundingTracker.tsx

## 2026-12-12 - Iteration 234, Collection error guidance (#56)

Manual collection uses existing copy for fee read failures, changed terms, wallet failures, finalized refusals, uncertain receipts and partial collection. Raw node and wallet messages stay out of initial fee errors, History, alerts and withdrawal error state.

**Red run.**

With .env.example at 805fb16, 2 failed and 56 passed. Both read and wallet alerts contained the private fixture message. Review tests at 13b899b found private node details on the first fee rejection and missing changed send guidance in History (2 failed, 27 passed).

**Green run.**

All 58 provider file tests passed after the first fix. All 29 focused provider and History tests passed after review. The full suite passed 7,498 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 168 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Swap read fallback or skip wallet fallback | Private read and wallet cases |
| Use raw text in alerts or state | Wallet alert and read state checks |
| Lose changed terms | Changed fee before signing |
| Treat unknown as refused or refused as unknown | Missing receipt and finalized refusal |
| Drop partial handling | Later fee rise after first send |
| Expose initial error or flatten its reason | Initial private read and changed send |
| Hide changed send or render raw error in History | Changed send then failed retry |

**Pre-submission review.**

Reviewed the full diff against a634da6, #56, prior fee review and focus changes, the receipt helper and the History retry path. Followed up on the initial read and lost changed send explanation with failing tests before correcting both. Rechecked no send on refusal before signing, distinct unknown and partial results, retry state and existing copy. Signing and submission behavior is unchanged.

**Remaining work.**

Keep #56 open for the wider copy audit. Provider and wallet responses are fixtures. No live release qualification. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: 805fb16 | src/core/hooks/venueFunds.test.tsx | src/core/providers/user/withdrawsProvider/provider.tsx
- TDD-red: 13b899b | src/core/hooks/venueFunds.test.tsx | src/core/providers/user/withdrawsProvider/provider.tsx
- TDD-red: 13b899b | src/pages/History.test.tsx | src/components/wallet/ReadyToClaim.tsx

## 2026-12-12 - Iteration 233, Manual collection access (#89)

In History, manual collection and retry controls describe the amounts and fee for their own group and have a minimum height of 44 CSS pixels. Keyboard users can follow the fee check, collection outcome and expiry warning, then tab to the available action.

**Red run.**

With .env.example at d6c8559 and b07f39f, 3 failed and 5 passed. Both descriptions failed toHaveAccessibleDescription and the refreshed fee failed toHaveFocus. Review at 38989ca showed the outcome failed toHaveFocus (1 failed, 9 passed). At 83a1135 the expiry warning also failed toHaveFocus (2 failed, 9 passed).

**Green run.**

All 12 manual collection fee tests passed. The full suite passed 7,491 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 168 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Nine mutations failed tests and were restored before the full suite. The additional regression check at e4f2a64 ran red against unconditional expiry focus.

| Change | Failing check |
| --- | --- |
| Share one description ID across groups | Group amount and fee isolation |
| Remove retry description | Failed fee description |
| Drop each minimum height separately | Collection and retry touch targets |
| Skip retry or collection focus separately | Keyboard refreshed fee and outcome |
| Remove pointer guard | Pointer retry |
| Skip expiry focus or always take focus | Focused and unrelated expiry cases |

**Pre-submission review.**

Compared the full diff with cc45c19, #89, prior collection fee review and transfer retry behavior. Review found focus could be lost on submission or timer expiry. Reproduced both before fixing. Rechecked independent group descriptions, Tab order, pointer activation, no extra submission, quote expiration and timer cleanup. No changes to signing or transfer logic.

**Remaining work.**

Keep #89 open for physical device, assistive technology and performance qualification. Collection reads and wallet actions use fixtures. Review also found raw provider errors can reach collection messages (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: d6c8559 | src/pages/History.test.tsx | src/components/wallet/ReadyToClaim.tsx
- TDD-red: 38989ca | src/pages/History.test.tsx | src/components/wallet/ReadyToClaim.tsx
- TDD-red: 83a1135 | src/pages/History.test.tsx | src/components/wallet/ReadyToClaim.tsx

## 2026-12-12 - Iteration 232, Max fee recovery (#56)

Add funds now offers Check fee again when the Max estimate fails before an amount is entered. Retry is available only for a failed read that can run. A typed retry preserves a valid Max estimate and recovers both when both failed.

**Red run.**

With .env.example at 72089a7, 3 failed and 35 passed. Native and local Max lacked Check fee again and a disconnected typed quote showed an unusable retry. At 1ef8a75 the hook returned undefined instead of false (4 failed, 45 passed). Review at e7286f8 found two fee calls instead of one (1 failed, 49 passed).

**Green run.**

All 52 focused tests passed. The full suite passed 7,484 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 168 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite. The two additional regression checks at d333c28 ran red against the idle and simultaneous failure mutations.

| Change | Failing check |
| --- | --- |
| Only check the typed quote | Native Max before typing |
| Only check Max | Typed failure with a valid Max |
| Ignore availability or error state separately | Hook retry eligibility |
| Ignore idle state | Background refresh after failure |
| Skip the failed Max refresh | Both estimates failed |
| Refresh a valid Max | Single typed retry call |
| Remove displayed quote refresh | Local Max retry |

**Pre-submission review.**

Compared the full diff with 1fbbc2c, #56, prior retry focus, fee query keys and Max capacity. Review exposed an unnecessary second read that could invalidate a working Max. Added a failing call count test before fixing it. Rechecked failure combinations, background reads, keyboard focus, disconnected state, native reserve and local minimum, and no signing or deposit on retry.

**Remaining work.**

Keep #56 open for the wider copy audit. Fee reads use fixtures. No release network or physical device was qualified. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: 72089a7 | src/pages/Transfer.fees.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 1ef8a75 | src/core/hooks/useTransactionFee.test.tsx | src/core/hooks/useTransactionFee.tsx
- TDD-red: e7286f8 | src/pages/Transfer.fees.test.tsx | src/components/wallet/TransferForm.tsx

## 2026-12-12 - Iteration 231, Transfer retry access (#89)

Fee and local limit retry buttons on Add funds describe the failure and have a minimum height of 44 CSS pixels. Keyboard activation returns focus to the amount before the button disappears. Pointer activation leaves the amount unfocused.

**Red run.**

With .env.example at a3ac8df, 4 failed and 29 passed. Both retry buttons failed toHaveAccessibleDescription and both Enter paths failed toHaveFocus. Review tests at 067d73d showed both pointer paths failed not.toHaveFocus (2 failed, 33 passed).

**Green run.**

All 35 focused tests passed. The full suite passed 7,477 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 168 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Six mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove fee or limit description separately | Corresponding failed check description |
| Drop fee or limit minimum height separately | Corresponding full retry target |
| Remove focus transfer | Keyboard return to amount |
| Remove click detail guard | Pointer retry leaves amount unfocused |

**Pre-submission review.**

Reviewed the full diff against 6d6071b, #89, earlier result and saved record focus changes and both read hooks. Initial focus handling also focused the amount on pointer clicks, risking a mobile keyboard opening. Reproduced both cases before limiting focus transfer to focused buttons activated with zero click detail. Rechecked amount preservation, confirmation readiness, no submission and no delayed focus callback.

**Remaining work.**

Keep #89 open for physical devices, assistive technology and performance qualification. Retry tests use simulated reads and focus. The empty amount Max quote failure still needs a retry path (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: a3ac8df | src/pages/Transfer.fees.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 067d73d | src/pages/Transfer.fees.test.tsx | src/components/wallet/TransferForm.tsx

## 2026-12-12 - Iteration 230, Price feed recovery guidance (#56, #89)

Explain when the price feed is busy and will retry on its own. Keep earlier prices visible with a pause notice. Link chart and retry controls to their guidance. Preserve the retry deadline when the user changes intervals.

**Red run.**

With .env.example at 1273f1d, 3 failed and 25 passed. Busy and paused guidance and the retry description were missing. At 5f59302 switching intervals issued two requests instead of one (1 failed, 29 passed). Chrome at 9096d02 lost the busy warning too early (1 failed, 4 passed). Mutations at 0ed8e42 lost the chart description and cumulative delay (2 failed, 29 passed). The copy suite rejected a long word in both notices. At 1c27696 both plain language checks failed before shortening the text.

**Green run.**

Focused tests passed at 28, 30 and finally 31, plus five chart cases in Chrome. The full suite passed 7,471 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 168 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All twelve changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Ignore 429, show manual retry or drop retry advice | Busy feed on first read |
| Drop retry description | Ordinary connection failure |
| Drop paused state, chart description, busy text or recovery reset | Earlier prices through recovery |
| Fetch immediately, shorten the deadline or remove the warning | Interval change during the wait |
| Reset accumulated backoff | Repeated refusal across intervals |

**Pre-submission review.**

Compared the full diff with 415f05f, #56, #89 and existing retry focus, visibility and polling behavior. Review found interval changes could bypass a feed refusal. Reproduced in unit tests and Chrome before carrying the remaining delay into the new interval. Verified ordinary retry, automatic recovery, keyboard focus, double text at 320px and copy readability after fixes.

**Remaining work.**

Keep #56 and #89 open for the wider copy audit and device qualification. Delays are scoped to a mounted chart. Tests simulate feed responses and time. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: 1273f1d | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: 1273f1d | src/components/trading/PriceChart.test.tsx | src/copy/chart.ts
- TDD-red: 5f59302 | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: 9096d02 | e2e/layout/price-chart.spec.ts | src/components/trading/PriceChart.tsx
- TDD-red: 1c27696 | src/components/trading/PriceChart.test.tsx | src/copy/chart.ts

## 2026-12-12 - Iteration 229, Transfer progress announcements (#89)

Keep the transfer confirmation named and describe the current wallet or network stage while it is busy. Follow keyboard confirmation to its result or error, including a saved transfer. Leave focus alone when the user moved elsewhere.

**Red run.**

With .env.example at 7c7b52b, 3 failed and 71 passed. Both directions lost the confirmation name and keyboard focus was lost on refusal. At b26224e, 3 failed and 76 passed for saved pending and finalized results and early errors. At 7b1592c, 2 failed and 79 passed for saved read failures in both directions.

**Green run.**

Focused tests passed at 74, 79 and 81. The full suite passed 7,463 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 167 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All twelve changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Drop the name, busy state or stage link, or freeze the stage | Add and withdraw announcements |
| Remove direct result focus | Keyboard transfer refusal |
| Drop the shared result reference or pending target | Saved finalized and unresolved transfers |
| Remove either read failure target | Saved add and withdrawal warnings |
| Ignore early errors | Pre-send failure |
| Force focus from elsewhere or from an unfocused confirmation | Deliberate focus movement and pointer submission |

**Pre-submission review.**

Checked the full diff against 601496c, #89, #339 recovery focus and #340 saved result handling. Followed both directions through wallet approval, network or exchange wait and outcome. Review found separate saved result and read error branches missed the initial focus fix. Covered each test first. Rechecked repeat prevention, active focus elsewhere, pre-send failure, saved results and unknown outcome guidance.

**Remaining work.**

Keep #89 open. Wallet progress and saved reads were simulated. Physical screen readers, device switching and performance budgets require further testing. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: 7c7b52b | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: b26224e | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: b26224e | src/pages/AddFunds.flow.test.tsx | src/components/wallet/DepositRecovery.tsx
- TDD-red: 7b1592c | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 7b1592c | src/pages/AddFunds.flow.test.tsx | src/components/wallet/DepositRecovery.tsx

## 2026-12-12 - Iteration 228, Saved result guidance (#56)

Show a storage remedy and a warning against resending when Done cannot clear a saved result. Preserve the four specific recovery messages only on exact matches. Keep browser diagnostics out of the page and prevent obsolete callbacks or pending states from returning with a wallet.

**Red run.**

With .env.example at c12086c, 5 failed and 45 passed. Done showed raw diagnostics or unrelated save guidance. Review at 0294f92 found an old error, stuck busy state and an earlier dismissal clearing newer activity when returning to the same wallet (3 failed, 50 passed). Removing the no-resend warning at a031ff7 failed the strengthened page check (1 failed, 52 passed).

**Green run.**

Focused tests passed at 50 and then 53. The full suite passed 7,453 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 167 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All twelve changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Expose raw messages or allow prefix matches | Safe acknowledgement guidance |
| Drop other-tab, lock, read or blocked remedies | Specific recovery messages |
| Drop storage advice or no-resend warning | Failed Done and safe retry |
| Reuse the earlier identity or accept obsolete callbacks | Previous error and old Done |
| Ignore the current wallet visit for busy state | Unfinished dismissal |
| Allow earlier completion to update the current visit | Newer dismissal remains busy |

**Pre-submission review.**

Checked the full diff against db06da4, #56, the #339 search controls, journal storage and locking failures, and the Done action. Review found state and callbacks could revive after switching away and back. Fixed this test first by separating the stable query key from the current visit. Rechecked scoped reads, error matching, pending work, retry, unchanged results and no repeated transfer.

**Remaining work.**

Keep #56 open for the wider copy audit. Storage and wallet failures were simulated. No live transfers. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: c12086c | src/core/hooks/useDepositRecovery.test.tsx | src/core/hooks/useDepositRecovery.ts
- TDD-red: c12086c | src/core/hooks/useDepositRecovery.test.tsx | src/copy/depositRecovery.ts
- TDD-red: 0294f92 | src/core/hooks/useDepositRecovery.test.tsx | src/core/hooks/useDepositRecovery.ts

## 2026-12-12 - Iteration 227, Saved transfer search access (#89)

Make saved transfer checks, Stop, Retry, details and navigation easier to reach. Describe the unresolved state, failed check or stopped search at the controls. Keep keyboard focus on Search during reads, return from Stop and focus a resolved result when it replaces those controls.

**Red run.**

With .env.example at db9bb16, 4 failed and 17 passed. Search and Retry lacked descriptions, Search lacked busy state and controls lacked minimum height. Review at da20d62 reproduced lost focus after a confirmed refusal replaced Search or Stop (2 failed, 23 passed). The TDD guard could not trace the page through the form to the panel. Added direct panel coverage at d1a8611. Removing the busy guard called check once instead of zero times (1 failed, 25 passed).

**Green run.**

Focused tests passed at 21, 25 and finally 26. The full suite passed 7,440 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 167 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 17 changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Omit pending or failed descriptions | Saved search warning and failure |
| Remove busy or disabled state, Stop focus tracking or return | Keyboard Stop and search return |
| Drop stopped description or disabled state | Warning at Stop |
| Remove minimum height from details, Funds or withdrawal | Touch targets |
| Disconnect Retry from the failure | Saved read failure |
| Drop Search tracking, outcome reference or focusability | Result replacing search controls |
| Allow repeat checks or stops | Direct recovery panel keyboard repeats |

**Pre-submission review.**

Compared the full diff with 600d0f6, #89, the #338 reference controls and existing progress focus behavior. Followed normal recovery through failed reads, check, cancellation and resolved outcomes. Review found lost focus when results replaced the controls. Fixed it test first. Verified deliberate focus elsewhere is preserved, repeated keys are ignored and a search never resubmits funds. Rechecked both changed modules after adding panel coverage.

**Remaining work.**

Keep #89 open. Saved transfer tests use simulated reads. Browser regression checks do not qualify a physical screen reader, mobile switching or performance budgets. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: db9bb16 | src/pages/Transfer.recovery.test.tsx | src/components/wallet/DepositRecovery.tsx
- TDD-red: da20d62 | src/pages/Transfer.recovery.test.tsx | src/components/wallet/DepositRecovery.tsx
- TDD-red: da20d62 | src/pages/Transfer.recovery.test.tsx | src/components/wallet/TransferResult.tsx

## 2026-12-12 - Iteration 226, Transfer reference recovery (#89, #56)

Keep clipboard results beside the transfer reference. Connect each Copy button to its exact reference and manual recovery guidance. A retry copies only the reference. Keep an uncertain transfer unresolved and ignore duplicate clicks or replies for an earlier receipt.

**Red run.**

With .env.example at 6ef9954, 3 failed and 68 passed. The failure alert, exact reference description and busy state were absent. At 4a67b20 a restored transfer lacked a persistent named status (1 failed, 87 passed). Removing aria-disabled initially passed. The new assertion at 8a13f04 failed on that mutation (1 failed, 87 passed).

**Green run.**

71 focused tests passed before review and 88 after the restored transfer and disabled checks. The full suite passed 7,431 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 167 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All ten changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Replace the alert or remove its description link | Failed clipboard write and uncertain transfer |
| Remove the reference ID or write another value | Two distinct receipts |
| Remove busy, disabled, repeat guard or reference key | Duplicate activation and late reply |
| Remove the status label or success text | Restored reference announcement |

**Pre-submission review.**

Reviewed the diff against 036615f, #56, #89 and the #337 address flow. Traced TransferResult, DepositRecovery and RestoredFundingTracker. Review found success feedback was mounted only after completion, so a restored transfer now has a dedicated status before activation. Strengthened the test after a missed disabled-state mutation. Rechecked keyboard focus, independent receipts, refusal, retries and unchanged transfer state. No copy path checks, acknowledges or submits a transfer.

**Remaining work.**

Keep #56 and #89 open. The copy audit, device testing and physical screen reader qualification remain outstanding. Tests simulate clipboard permissions and transfer outcomes. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: 6ef9954 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferResult.tsx
- TDD-red: 4a67b20 | src/pages/Transfer.recovery.test.tsx | src/components/wallet/TransferResult.tsx

## 2026-12-12 - Iteration 225, Add funds receiving address (#89, #56)

Give Copy wallet address a 44px target and link it to the full receiving address. Keep focus and show the result beside the address. When the clipboard refuses, explain manual copying and make the whole address selectable with one click. Reset feedback when wallets change.

**Red run.**

With .env.example at fa8fea3, 4 failed and 64 passed. Copy lacked the touch target, pending state, success status and failure alert. Chrome at 310ffc5 measured 32 and 16 pixels instead of 44 (2 failed, 2 passed). Review at b4b1494 found that refocusing Copy after denial read only the address (1 failed, 67 passed).

**Green run.**

All 68 focused tests and four Funds browser cases passed. The full suite passed 7,427 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 167 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All twelve changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Remove minimum width, height or address ID | Copy touch target and description |
| Write another address or omit success | Exact keyboard copy |
| Remove manual advice or its accessible link | Denial and retry |
| Remove busy or disabled state, allow repeats or reuse the previous wallet component | Delayed copy during a wallet change |
| Remove select-all | Chrome selected an empty string at both sizes |

**Pre-submission review.**

Reviewed the full diff against 68c9e8f, #89, #56, the unknown address regression and the #335 keyboard work. Checked normal Add funds routing, wallet versus trading address, clipboard denial, retry, repeated activation and late completion. Linked the remedy on refocus test first. Rechecked keyboard focus, the complete selected address and reflow with 320px at 200% text and 1280px at 100%.

**Remaining work.**

Keep #89 and #56 open. Tests use fixture addresses and simulated clipboard permissions. Physical screen readers, device budgets and the wider copy audit remain outstanding. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: fa8fea3 | src/pages/AddFunds.flow.test.tsx | src/pages/Deposit.tsx
- TDD-red: fa8fea3 | src/pages/AddFunds.flow.test.tsx | src/copy/addFunds.ts
- TDD-red: 310ffc5 | e2e/layout/funds.spec.ts | src/pages/Deposit.tsx
- TDD-red: b4b1494 | src/pages/AddFunds.flow.test.tsx | src/pages/Deposit.tsx

## 2026-12-12 - Iteration 224, Bridge balance guidance (#56)

Show a balance check while the selected source loads. Explain Connect or Switch before reporting an inbound read error. Hide stale balances and Max during coin, direction and wallet changes. Keep an outbound source failure distinct from the missing receiving wallet.

**Red run.**

With .env.example at 47dcfaa, 6 failed and 74 passed. Four premature alerts appeared and native loading followed the token query. Review at 58cffdc found 5 failures and 80 passes. Max still showed the previous balance, a receiving wallet hid a source error, and loading started late. At 078778b, 6 failed and 81 passed including loading stuck true on disconnect.

**Green run.**

80 focused tests passed before review and 87 after fixes. The keyboard test now queries the new Max after the prior control unmounts and still fills 5 by keyboard. The full suite passed 7,422 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 14 changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Change balance wording, show an early alert or unlink status | Waiting for source funds |
| Ignore setup or unlink its action | Connect and Switch steps |
| Hide the outbound error | Missing receiving wallet |
| Ignore coin or direction, or keep the prior amount | Old source balance across coin, direction and refresh |
| Use token loading for native funds | Selected asset loading |
| Skip the scope check | First render on wallet change |
| Ignore disconnect | Unresolved read on disconnect |
| Leave failed reads pending or keep old IDs | Offline wallet metadata |

**Pre-submission review.**

Reviewed the diff against c4faa87, #56, #332 asset mapping, #334 wallet reads and #335 pending announcements. Traced both directions through setup, selection, loading, failure and recovery. Fixed the stale Max, hidden outbound error, first-render and disconnect findings test first. Rechecked preview isolation, the shared pending status, invalid amounts, keyboard Max and read failure cleanup.

**Remaining work.**

Keep #56 open for the wider journey copy audit. Wallet reads were simulated. Browser checks cover preview and cannot qualify real transfers. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: 47dcfaa | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 47dcfaa | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: 47dcfaa | src/components/bridge/BridgeProvider.test.tsx | src/components/bridge/BridgeProvider.tsx
- TDD-red: 58cffdc | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 58cffdc | src/components/bridge/BridgeProvider.test.tsx | src/lib/hyperbridge/useAllSubstrateBalances.ts
- TDD-red: 078778b | src/components/bridge/BridgeProvider.test.tsx | src/lib/hyperbridge/useAllSubstrateBalances.ts

## 2026-12-12 - Iteration 223, Bridge wallet prompts (#89)

Give Connect and Switch a 44px minimum height and identify both as dialog launchers. Announce pending bridge requests in a persistent status, mark Send busy and restore lost keyboard focus after the wallet responds.

**Red run.**

With .env.example at e70557d, 4 failed and 59 passed. Both prompt buttons lacked the minimum height and both directions lacked a status. In review the disabled button retained simulated focus at 6488253, so the corrected test verifies focus on the document before settlement. At 3f3d8e0, 1 failed and 64 passed. Send did not regain focus after refusal.

**Green run.**

63 focused tests passed before review and 66 passed after the focus fix. The full suite passed 7,408 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All ten changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Remove minimum height or dialog hint | Connect and Switch prompts |
| Mount another status in preview | Read-only route |
| Omit pending text, show it at rest or force busy false | Pending request by keyboard |
| Blur on return or clear the focus target too early | Lost focus after refusal |
| Always refocus a previously focused button | Moved focus after refusal |
| Capture an unfocused button | Pointer submission |

**Pre-submission review.**

Checked the full diff against 52e91e4, #89, #331 keyboard navigation, #333 fee descriptions and #334 unavailable funds. Followed both directions from prompt through submission and return. Review found that disabling Send could lose keyboard focus. Added a failing refusal case and restored focus only when it started on Send and returned to the document. Rechecked pointer input, deliberate focus changes, single submission, fee descriptions and preview isolation.

**Remaining work.**

Keep #89 open. Wallet calls were simulated. Browser checks cover preview. Actual wallet dialogs, physical screen readers, mobile switching, zoom and device budgets still need qualification. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: e70557d | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 3f3d8e0 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx

## 2026-12-12 - Iteration 222, EVM wallet balance checks (#56, #91)

Keep unread EVM balances distinct from zero so the existing balance guidance blocks inbound Send. Read native funds on the configured chain. Ignore obsolete token replies when the wallet, RPC, contract, precision or refresh changes.

**Red run.**

With .env.example at b791af2, 7 failed and 3 passed. Unread funds became zero, a late balance returned 9 instead of 2 and changed precision returned 1 instead of 0.02. At 4bb9a5c, 11 failed and 62 passed including cached native funds, a missing chain ID, the previous address and overlapping reads. Review found that returning to the first wallet revived stale funds at f1f3492 (1 failed, 73 passed, loading was false). A first-render probe at 8b5d426 showed 1 instead of undefined (1 failed, 74 passed).

**Green run.**

Focused tests passed at 73, 74 and finally 75. The full suite passed 7,401 tests in 297 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 13 changes failed the indicated tests and were restored.

| Change | Failing check |
| --- | --- |
| Default native funds, selected token or picker token to zero | Unread inbound WETH and USDC |
| Query chain 1 or ignore native failure | Bridge chain and cached data |
| Keep disconnected data | Drops cached native funds |
| Read the previous account | First connected address |
| Record zero on token failure | Real zero and unread token |
| Accept obsolete replies | Late wallet reply |
| Omit revision | Same-wallet refetch |
| Key by ticker alone | Contract and decimals changes |
| Keep the last snapshot | Quick switch back |
| Ignore scope during render | First amount before effects |

**Pre-submission review.**

Reviewed the diff against 20fc7a9, #56, #91, #332 precision and #333 fee guidance. Traced wallet connection, live form, picker data, balance guidance and submission. Fixed the native cache, address and rapid return findings test first. Rechecked new and delayed reads, zero, failed tokens alongside successful ones, refresh and the unchanged outbound and preview paths.

**Remaining work.**

Keep #56 and #91 open for the wider copy audit, transfer review, resumption, credit and operator qualification. Wallet and RPC reads were simulated. Browser checks cover preview, not live transfers. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: b791af2 | src/components/bridge/BridgeProvider.test.tsx | src/components/bridge/BridgeProvider.tsx
- TDD-red: b791af2 | src/lib/hyperbridge/useAllEvmTokenBalances.test.ts | src/lib/hyperbridge/useAllEvmTokenBalances.ts
- TDD-red: 4bb9a5c | src/components/bridge/BridgeProvider.test.tsx | src/components/bridge/BridgeProvider.tsx
- TDD-red: 4bb9a5c | src/lib/hyperbridge/useAllEvmTokenBalances.test.ts | src/lib/hyperbridge/useAllEvmTokenBalances.ts
- TDD-red: f1f3492 | src/lib/hyperbridge/useAllEvmTokenBalances.test.ts | src/lib/hyperbridge/useAllEvmTokenBalances.ts

## 2026-12-12 - Iteration 221, Bridge fee access (#89)

Group bridge fees by payer within a named region. Link Send to the current deduction, estimated receipt, source network fee and any missing fee balance. Present the correction when the amount is invalid.

**Red run.**

With .env.example at 0a061f8, 3 failed and 51 passed. The fee region, payer groups and Send description were missing. At 63f6c74, 5 failed and 51 passed including invalid amounts and separate forms. Chrome could not find the region in the new keyboard test, with 1 failure and 5 passes. Review at 171336c found the deduction missing and the Max hint attached to a pending request. 2 failed and 56 passed.

**Green run.**

All 58 focused tests passed. The full suite passed 7,387 tests in 296 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 52 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations were caught and restored before the full suite.

| Change | Failing check |
| --- | --- |
| Rename the region, remove the group role or break its heading link | Preview groups |
| Freeze the source coin or amount, or unlink the receipt | Current receipt and fee |
| Share an id across forms | Separate descriptions |
| Remove the funding remedy | Missing fee balance |
| Omit the amount correction | Invalid amount |
| Attach Max guidance during submission | Pending wallet |
| Remove the shortfall or deduction | Fee update after funding |

**Pre-submission review.**

Checked the full diff against 66b79a1, #89, #330 fee breakdown, #331 keyboard flow and #332 amount handling. Tested both directions and multiple forms. Review found incomplete fee details at Send and unrelated advice while waiting. Fixed both test first. The panel and button share a single cost calculation. Rechecked labels, changing balances, invalid amounts, preview isolation and submission guards on the final diff.

**Remaining work.**

Keep #89 open. Local semantic checks and a Chrome preview cannot establish physical screen reader behavior, device zoom, app switching or performance. No live transfers. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest version before release.

- TDD-red: 0a061f8 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 0a061f8 | src/pages/Bridge.test.tsx | src/components/bridge/BridgeFees.tsx
- TDD-red: 0a061f8 | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: 63f6c74 | e2e/wallet-draft/bridge-preview.spec.ts | src/components/bridge/BridgeFees.tsx
- TDD-red: 171336c | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 171336c | src/pages/Bridge.test.tsx | src/components/bridge/BridgeFees.tsx

## 2026-12-12 - Iteration 220, Bridge balance guidance and transfer scale (#56)

Name the selected coin in balance guidance, floor Max to the available precision and preserve decimal text through both transfer paths. Require a configured outbound asset matching the selected wallet network data. Verify its scale again before wallet access.

**Red run.**

With .env.example at 757e5cc, 7 failed and 2,044 passed. Max inserted 1e-8 or zero and empty balances had no remedy. At 7d2eb08, 26 failed and 2,044 passed on asset identity, scale and precision. At 52b9301, 33 failed and 2,043 passed including invalid units before wallet access. Review at 4565f62 found the provider never read the selected address, missing precision and stale balances. 5 failed and 2,090 passed. At da08087, 3 failed and 2,095 passed on ambiguous symbols and changed metadata.

**Green run.**

All 2,098 focused tests passed. The full suite passed 7,379 tests in 296 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 51 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

All 21 mutations failed their named checks and were restored. Removing only one scale ceiling still left the second guard active. Disabling both caught an invalid scale of 256.

| Change | Failing check |
| --- | --- |
| Revert field label, empty remedy or fee explanation | Empty bridge selection, capacity and gas shortfall |
| Insert exponent text, allow zero Max or round up | Tiny, below-precision and six-place Max |
| Skip mapping match or id validation | Wrong outbound mapping and invalid id |
| Force Ethereum scale or remove both scale ceilings | Metadata scaling and malformed precision |
| Round via Number, accept fractional units or bypass inbound validation | Long decimal, sub-unit and invalid USDC |
| Skip exact available balance comparison | Last digit over balance |
| Drop selected address, keep stale data or treat unread as zero | Wallet switch and failed read |
| Use Ethereum places in outbound form | Source precision |
| Allow duplicate ticker, ignore changed scale or drop expected scale | Duplicate metadata, before-wallet check and outbound request |

**Pre-submission review.**

Reviewed the full diff against 556167f, #331 form access, #330 fee display and both bridge adapters. The form passed Ethereum decimals into a Polkadex write and could fall back to WETH for another asset. At 18 versus 12 decimals the requested base units could be one million times too high. Removed the override and fallback. Review found the provider had no selected source address. Wired the profile, scoped reads to the wallet and rejected ambiguous or changed metadata test first. Rechecked the final diff, submission guards, disabled execution in preview and mainnet, and unknown reply handling.

**Remaining work.**

Keep #56 and #91 open. Balances and fee estimates still use numeric inputs. No real transfers, network metadata, wallet prompts or release deployment were qualified. Only configured outbound routes matching the discovered id and precision can proceed. Confirm deployed asset mappings before live testing. Used tracked UX learnings because the maintained Mitrio file was unavailable. Please supply the latest copy before release.

- TDD-red: 757e5cc | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 757e5cc | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: 757e5cc | src/lib/wallet/capacity.test.ts | src/lib/wallet/capacity.ts
- TDD-red: 7d2eb08 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 7d2eb08 | src/lib/hyperbridge/substrateToEthereum.test.ts | src/lib/hyperbridge/substrateToEthereum.ts
- TDD-red: 7d2eb08 | src/lib/hyperbridge/substrateToEthereum.test.ts | src/lib/bridge/units.ts
- TDD-red: 52b9301 | src/lib/hyperbridge/ethereumToSubstrate.test.ts | src/lib/hyperbridge/ethereumToSubstrate.ts
- TDD-red: 4565f62 | src/components/bridge/BridgeProvider.test.tsx | src/components/bridge/BridgeProvider.tsx
- TDD-red: 4565f62 | src/components/bridge/BridgeProvider.test.tsx | src/lib/hyperbridge/useAllSubstrateBalances.ts
- TDD-red: 4565f62 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: da08087 | src/components/bridge/BridgeProvider.test.tsx | src/lib/hyperbridge/useAllSubstrateBalances.ts
- TDD-red: da08087 | src/lib/hyperbridge/substrateToEthereum.test.ts | src/lib/hyperbridge/substrateToEthereum.ts
- TDD-red: da08087 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx

## 2026-12-12 - Iteration 219, Bridge form access (#89)

Connect bridge amount errors and disabled Max guidance to their controls. Describe both networks on the swap button, enlarge touch targets, wrap fee rows and keep route names visible. Hide the Max hint when preview has no Max button.

**Red run.**

With .env.example at 9c6d68f, 4 failed and 29 passed on error state, description and targets. At 031ad8e all four new Chrome cases failed. The swap button measured 32px and direction buttons measured 39.5px. Controls extended past 320px and route names were clipped. At 110a741, 6 failed and 29 passed including the empty balance and absent Max. Review at 4be2109 found the focused swap control lacked a route description. 1 failed and 35 passed.

**Green run.**

All 36 focused tests passed. The full suite passed 7,326 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 51 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Thirteen mutations were caught and restored. The minimum height probe needed desktop width because narrow labels already wrapped. Removing inherited wrapping alone did not reproduce clipping. Added card bounds and restored the original network truncation to test that failure directly.

| Change | Failing check |
| --- | --- |
| Drop invalid state or amount error link | Bad amount and correction |
| Remove the Max or amount description or insert zero on Max | Disabled maximum and keyboard reversal |
| Omit the empty balance reason | Empty source balance |
| Show Max guidance without Max | Signed-out preview |
| Shrink swap or Max | Touch targets |
| Reverse the network descriptions | Current route |
| Remove the direction minimum | Chrome 1280px |
| Truncate network names or force a single receipt line | Chrome 320px with 400% text |

**Pre-submission review.**

Reviewed the full diff against 46edbde, #89, #330 fee display, earlier preview behavior and wallet fixtures. Verified tab order, changing direction, correction, empty balance and unknown maximum. Fixed the missing route description test first. Checked both route names after reversal, the final diff and restored files. No change to amount calculations or submission.

**Remaining work.**

Keep #89 open. Chrome measured the signed-out preview. Max and live wallet states used component fixtures. Physical devices, screen readers, browser zoom, keyboard switching and performance remain unverified. Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the latest copy before release.

- TDD-red: 9c6d68f | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 031ad8e | e2e/wallet-draft/bridge-preview.spec.ts | src/pages/Bridge.tsx
- TDD-red: 031ad8e | e2e/wallet-draft/bridge-preview.spec.ts | src/components/bridge/BridgeFees.tsx
- TDD-red: 110a741 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 4be2109 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx

## 2026-12-12 - Iteration 218, Bridge fee guidance (#56)

Use checked copy for bridge fees, name the coin for each fee and direct people with no fee coin to another wallet. Show how much more a partial balance needs. Distinguish tiny positive fees and receipts from zero.

**Red run.**

With .env.example at 094a7df, 10 failed and 2,003 passed. The preview said Network fee on ETH. The helper used approve, pointed back to the blocked bridge and claimed a partial wallet held nothing. At f6de906, 12 failed and 2,003 passed including the rendered remedy and labels. Review tests at 1113520 found no missing amount and 0 ETH for a positive value. 3 failed and 2,027 passed.

**Green run.**

All 2,034 focused tests passed. The full suite passed 7,319 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Fifteen changes failed the named checks and were restored.

| Change | Failing check |
| --- | --- |
| Revert coin wording or confirmation hint | Both preview directions |
| Change the percentage or payer | Fee labels and wallet grouping |
| Suggest the blocked bridge or omit another wallet | Empty wallet helper and rendered recovery |
| Claim no balance or restore jargon | Partial conversion and plain language |
| Inline advice or receipt label | Checked copy |
| Substitute total for missing amount or reduce precision | Partial balance examples |
| Round tiny fee or receipt to zero separately | Small positive bridge amounts |
| Treat zero as a small positive number | True zero preview |

**Pre-submission review.**

Reviewed the full diff against eff9118, #56, 2f11813 preview and readiness, and 858902a fee recovery. Traced both directions, unquoted costs, empty, unread and partial wallets, and the disabled conversion path. Review found the missing top-up amount and rounding to zero. Fixed both test first. Verified the final diff leaves fee arithmetic, transaction submission, payer grouping and the conversion switch unchanged.

**Remaining work.**

Keep #56 open for broader vocabulary and independent review. Wallet fixtures do not qualify a live bridge. The existing fee threshold is a fixed estimate. Automatic conversion remains disabled. Next check bridge access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Please supply the current copy before release.

- TDD-red: 094a7df | src/lib/bridge/feeBreakdown.test.ts | src/lib/bridge/feeBreakdown.ts
- TDD-red: 094a7df | src/copy/copy.test.ts | src/components/bridge/BridgeFees.tsx
- TDD-red: 094a7df | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: f6de906 | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: 1113520 | src/pages/Bridge.test.tsx | src/components/bridge/BridgeFees.tsx
- TDD-red: 1113520 | src/pages/Bridge.test.tsx | src/copy/bridge.ts

## 2026-12-12 - Iteration 217, Startup recovery access (#89)

The startup network warning keeps its alert and a level-one heading. The heading names the main region. The retry button describes the reload and History check. Recovery and Help links have larger targets and long words can wrap.

**Red run.**

With .env.example at ef65dbd, 3 failed and 25 passed. The main region had no accessible name and the two links only had underline styling. At 81f8742 all four new Chrome cases failed. Links measured 24px high at normal text. At 320px and 400% text the page was 428px wide.

**Green run.**

All 28 focused tests and five startup browser cases passed. The full suite passed 7,288 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 165 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Ten mutations failed the named checks and were restored.

| Change | Failing check |
| --- | --- |
| Remove the landmark label, heading semantics, alert or description separately | Recovery landmark and reload |
| Redirect Exit to Help or Help to Exit | Hosted and static keyboard destinations |
| Remove wrapping | Chrome 320px with 400% text |
| Remove each link height separately | Chrome 320px at normal text |
| Disable the reload | Keyboard retry navigation |

**Pre-submission review.**

Reviewed the full diff against a19cbe5, #89, #328 retry guidance and the outer router in 2bdcee5. Checked keyboard order and both destination routes through AppRouter, retained legal routes and mainnet access handling, and measured the standalone screen without a trading header. Verified that retry reloads the same URL. Checked the final diff and restored files. No further findings.

**Remaining work.**

Keep #89 open. Chrome text scaling does not qualify actual browser zoom, screen readers, phone keyboards, app switching or performance. The failed startup state was simulated. No live network or wallet was used. The maintained Mitrio UX file was absent. Used tracked learnings. Please supply the latest version before release.

- TDD-red: ef65dbd | src/components/common/RpcUnavailable.test.tsx | src/components/common/RpcUnavailable.tsx
- TDD-red: 81f8742 | e2e/layout/startup-recovery.spec.ts | src/components/common/RpcUnavailable.tsx

## 2026-12-12 - Iteration 216, Connection and outage guidance (#56)

Explain that prices may be old and waiting trades may still go through. Ask people to check Funds and History and avoid another attempt if unsure. Use checked copy for all three connection labels, startup failure, the banner and service outages. Show the same next step once when several services fail together.

**Red run.**

2077920 covered copy, local warning and outages. Two feed fixtures lacked a render. After mounting the banner at 5a3451c, 5 failed and 1,973 passed with .env.example. The old notices said past trades or past sends, omitted the connection check and promised retries. At a9f3e84, 8 failed and 1,974 passed including real-name readability, startup and fallback. Review at 0093941 found History twice or three times instead of once and no warning against uncertain repeats. 3 failed and 1,987 passed.

**Green run.**

All 1,992 focused tests passed after restoration. The full suite passed 7,283 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 160 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

The first inline label probe escaped the source check because it only covered return statements. Added arrow function and state coverage. All 13 checks below caught their changes and sources were restored.

| Change | Failing check |
| --- | --- |
| Inline Connected | Checked copy and ready versus connecting |
| Substitute the network | Configured network name |
| Claim waiting trades are unaffected | No fallback alert |
| Remove the new trade pause or uncertain repeat warning | Avoid duplicate |
| Remove the connection check | Connection warning |
| Repeat History in fallback or omit it at startup | Fresh session and startup recovery |
| Ignore the gateway or network outage separately | Single service guidance |
| Repeat History during local failure or suppress it after reconnect | Simultaneous outages |

**Pre-submission review.**

Reviewed the full diff against d949c3a, #56, the provider identity checks, service feed changes in 3eebd25 and startup recovery in 53627b7. An identity error cannot guarantee a retry. Traced healthy, connecting, unavailable and restored states, fallback reload and service expiry. Fixed repeated advice test first. Kept service notices mounted through reconnect and rechecked the combined and single failures. No changes to submission or retry logic.

**Remaining work.**

Keep #56 open for the wider copy audit and independent review. These fixtures do not verify a live outage. Check startup recovery access next (#89). Used the tracked UX learnings because the maintained Mitrio copy was unavailable. Please supply the latest version before release.

- TDD-red: 2077920 | src/lib/chain/connectionStatus.test.ts | src/lib/chain/connectionStatus.ts
- TDD-red: 5a3451c | src/components/common/ConnectionBanner.test.tsx | src/copy/shell.ts
- TDD-red: a9f3e84 | src/components/common/ConnectionBanner.test.tsx | src/components/common/ConnectionBanner.tsx
- TDD-red: a9f3e84 | src/components/common/RpcUnavailable.test.tsx | src/copy/shell.ts
- TDD-red: 0093941 | src/components/common/ConnectionBanner.test.tsx | src/components/common/ConnectionBanner.tsx
- TDD-red: 0093941 | src/components/common/ConnectionBanner.test.tsx | src/components/common/ServiceStatus.tsx
- TDD-red: 0093941 | src/lib/chain/connectionStatus.test.ts | src/copy/shell.ts

## 2026-12-12 - Iteration 215, Device key choice access (#89)

Show full device key addresses when choosing a key after wallet selection. Use the stored name or device key fallback as the button name. Associate the address and any recovery guidance with that button. Wrap long text, keep a 44px minimum height and show the beginning of tall choices on keyboard focus.

**Red run.**

With .env.example at 5d8aa7d, 2 failed and 100 passed. Expected the full address for matching names and ends, and an accessible description for a missing key. At c6bc167, 5 failed and 99 passed. The backup description was missing, the unregistered name included its note and the tall choice never scrolled.

**Green run.**

All 104 connection tests passed. The full suite passed 7,268 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 160 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Ten changes each failed the named test and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove the name link, shorten the address, reuse the first description or select the first pair | Same-name keyboard selection |
| Enable unavailable keys or omit the note | Unavailable key recovery |
| Omit the local-only note | Unregistered key description |
| Drop the focus handler, wrapping or minimum height | Tall key keyboard focus |

**Pre-submission review.**

Reviewed the full diff against main f00192c, #89 and the wallet choices in #323. Matching names and abbreviated addresses hid which key Enter would select. Checked the registered and local list, missing keys, unregistered keys, recovery, setup, Back and second-key selection. The earlier backup test now finds the guidance by description and still checks the disabled state and destination. Verified unique links per row, retained selection guards and checked that the monospace style allows wrapping. No other findings.

**Remaining work.**

Keep #89 open. The tall key test simulates height and checks CSS classes. Actual device reflow, zoom, screen readers, app switching, mobile keyboards and performance qualification remain outstanding. The maintained Mitrio UX file was unavailable. Used tracked learnings. Please supply the latest copy before release.

- TDD-red: 5d8aa7d | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: c6bc167 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx

## 2026-12-12 - Iteration 214, Test coin guidance and limits (#56)

Use Test coins in both menus and on the form. Explain where funds go, how much to keep for fees and how to correct a pasted address. Name the destination network on success. Hide invalid or contradictory request counts.

**Red run.**

With .env.example at 2f840c2, 14 tests failed and 1,998 passed on labels, confirmation, shared copy and limits. Review tests at 781f68b caught four failures with partial hex addresses, letter guidance and readability using actual network names. 2,038 passed.

**Green run.**

All 2,042 focused tests passed. The full suite passed 7,264 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 160 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Allow fractional, negative or excess remaining counts separately | Remaining count cases |
| Allow fractional limits | Malformed daily limit |
| Revert menu label | Enabled navigation |
| Swap choice action or field label separately | Request journey |
| Replace local network name | Confirmation |
| Admit partial hex | Local paste |
| Drop valid letters | Sepolia remedy |
| Inline the network label | Checked copy |

**Pre-submission review.**

Reviewed the full diff against main 88398a5, #56, #325 form access and #324 request outcomes. Traced both menus, disabled routes, coin choice, address errors, request payload, ambiguous replies and confirmations. Fixed the partial hex and readability findings test first. Retained complete 32-byte keys, configured native symbol and network identifiers. Rechecked the final diff and restored sources.

**Remaining work.**

Keep #56 open for the broader vocabulary and remedy audit and independent review. Local fixtures do not qualify a live faucet or validate SS58 checksums. Next check device key choice access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 2f840c2 | src/pages/Faucet.test.tsx | src/pages/Faucet.tsx
- TDD-red: 2f840c2 | src/lib/faucet/faucet.test.ts | src/lib/faucet/faucet.ts
- TDD-red: 2f840c2 | src/copy/copy.test.ts | src/copy/faucet.ts
- TDD-red: 2f840c2 | src/copy/copy.test.ts | src/copy/terms.ts
- TDD-red: 2f840c2 | src/config/networkIsolation.test.ts | src/copy/shell.ts
- TDD-red: 781f68b | src/lib/faucet/faucet.test.ts | src/lib/faucet/faucet.ts
- TDD-red: 781f68b | src/lib/faucet/faucet.test.ts | src/copy/faucet.ts

## 2026-12-12 - Iteration 213, Test coin form access (#89)

The test coin form associates each field with its hint or correction. The request button retains keyboard focus while waiting and ignores repeat activation. The form announces progress and the result. Follow-up links have 44 px minimum targets and the form wraps at large text sizes.

**Red run.**

With .env.example at 1f8b76f, 3 failed and 15 passed in the page suite. Three Chrome tests failed. At 98f505f, 5 failed and 15 passed, plus three Chrome failures. At 47da409 one Chrome test failed and four passed after adding fourfold text scaling and Sepolia.

**Green run.**

All 20 page tests and five focused Chrome cases passed. The full suite passed 7,221 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 160 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop network hint | Selected network |
| Drop invalid flag | Wrong network |
| Drop address link | Correction |
| Remove busy state | Pending request |
| Omit pending text | Pending announcement |
| Remove status role | Confirmed amount |
| Drop refusal description | Retry action |
| Smooth scroll | Reduced motion |
| Disable focused button | Keyboard continuity |
| Shrink funds link | Phone targets |
| Shrink details link | Sepolia targets |
| Restore previous layout | Fourfold text |

Removing the outer width rule alone still passed. Restoring the earlier layout at 2eb2b49 reproduced overflow.

**Pre-submission review.**

Reviewed the full diff against main 77b8f5a, #89, #324 request outcomes, shared fields and the previous keyboard work. Removed duplicate confirmation text identified by existing tests. Review showed overflow at 320 px with fourfold text. Added a failing browser check, adjusted padding and wrapping and reviewed the final diff. Checked both networks, repeated activation, correction, focus and follow-up links.

**Remaining work.**

Keep #89 open. Requests were intercepted in Chrome. Text scaling does not qualify physical devices, assistive technology, 400% browser zoom or performance. Next check test coin vocabulary and limits (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 1f8b76f | src/pages/Faucet.test.tsx | src/pages/Faucet.tsx
- TDD-red: 1f8b76f | e2e/layout/test-coins.spec.ts | src/pages/Faucet.tsx
- TDD-red: 98f505f | src/pages/Faucet.test.tsx | src/pages/Faucet.tsx
- TDD-red: 98f505f | e2e/layout/test-coins.spec.ts | src/pages/Faucet.tsx
- TDD-red: 47da409 | e2e/layout/test-coins.spec.ts | src/pages/Faucet.tsx

## 2026-12-12 - Iteration 212, Test coin request outcomes (#56)

Test coin requests require an explicit success reply. The form distinguishes a refused request, a rate limit, an address setup problem and an unknown outcome. It keeps the destination fixed while waiting, clears stale results after edits and stops before requesting coins if the user leaves during setup.

**Red run.**

With .env.example at e1e38aa, 12 failed and 1,964 passed. At 6f498cf, 16 failed and 1,965 passed including mismatched replies and pending edits. At 59a97e7, 3 failed and 1,986 passed for departure, registration identity and an explicit refusal on HTTP 201.

**Green run.**

All 1,989 focused tests passed. The full suite passed 7,216 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 155 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Fourteen mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Accept malformed reply | Unconfirmed request |
| Ignore explicit refusal | HTTP 201 |
| Ignore asset mismatch | Different coin |
| Ignore token mismatch | Sepolia coin |
| Ignore address mismatch | Sepolia address |
| Drop rate limit branch | Wait remedy |
| Drop setup branch | Registration refusal |
| Treat lost reply as refused | Unknown outcome |
| Treat gateway failure as refused | Gateway error |
| Retain old result | Coin change |
| Allow address edits | Pending destination |
| Continue after leaving | Registration exit |
| Skip address comparison | Registration mismatch |
| Remove wait guidance | Shared copy |

The setup mutation initially passed because both messages mentioned the address. Tightened the assertion at 30c2366 and repeated all probes.

**Pre-submission review.**

Reviewed the full diff against main 4fa13b5, #56, #323 wallet changes, the client contract and both network flows. Review found that leaving during registration could still start a request. Registration for another address also advanced and a negative HTTP 201 reply lacked the correction step. Added failing tests, fixed all three and reviewed the final diff. No automatic retries.

**Remaining work.**

Keep #56 open for the wider wording audit and independent review. Responses were simulated. No live faucet or chain qualification. Next check test coin form access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: e1e38aa | src/pages/Faucet.test.tsx | src/pages/Faucet.tsx
- TDD-red: e1e38aa | src/lib/faucet/api.test.ts | src/lib/faucet/api.ts
- TDD-red: e1e38aa | src/copy/copy.test.ts | src/copy/faucet.ts
- TDD-red: 6f498cf | src/pages/Faucet.test.tsx | src/pages/Faucet.tsx
- TDD-red: 6f498cf | src/lib/faucet/api.test.ts | src/lib/faucet/api.ts
- TDD-red: 59a97e7 | src/pages/Faucet.test.tsx | src/pages/Faucet.tsx

## 2026-12-12 - Iteration 211, Wallet choice access (#89)

Wallet buttons expose a name and a separate readiness description. Address choices show the full wallet address so people can distinguish matching names and address ends. Long labels wrap. Keyboard focus shows the start of a choice taller than the viewport.

**Red run.**

With .env.example at 487a933, 2 failed and 98 passed in the component suite. Four hosted Chrome tests failed and one passed. At fcede04 the fixture used the displayed Polkadex address format with the same results. At d8657cf one Chrome case failed and four passed when tabbing to the next address at 400% text.

**Green run.**

All 100 component tests and five focused Chrome cases passed. The full suite passed 7,191 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 155 layout, 47 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Ten mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop wallet label | Wallet name |
| Drop wallet description | Readiness |
| Claim unavailable wallet ready | Disabled remedy |
| Enable unavailable wallet | Disabled action |
| Truncate address | Matching ends |
| Drop address label | Matching names |
| Reuse first address description | Second address |
| Choose first address | Keyboard selection |
| Prevent wrapping | Narrow layout |
| Skip focus scroll | Second large choice |

**Pre-submission review.**

Reviewed the full diff against main 0fb0560, #89, #322 discovery and the previous address and key focus flows. Checked unavailable wallets, duplicate names, selection, retry and Escape. The first keyboard check passed on entry but Tab placed the second label 240 px above the viewport at 400% text. Added a failing test, aligned oversized keyboard choices at the top and reviewed the final diff.

**Remaining work.**

Keep #89 open. Hosted Chrome used a simulated wallet. Text scaling does not qualify physical devices, screen readers, 400% browser zoom or performance. Next check test coin request outcomes (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 487a933 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 487a933 | e2e/tests/14-wallet-accounts.spec.ts | src/features/connect/ConnectWallet.tsx
- TDD-red: d8657cf | e2e/tests/14-wallet-accounts.spec.ts | src/features/connect/ConnectWallet.tsx

## 2026-12-12 - Iteration 210, Wallet discovery guidance (#56)

When a wallet is ready but another needs time, users can check again without reloading or granting access. Focus moves to the newly ready wallet. Shared guidance names the MetaMask Polkadot Snap without assuming why it is missing.

**Red run.**

With .env.example at d1fae6e, 5 failed and 2,021 passed. At b0fb4af, 7 failed and 2,021 passed including focus and a previous refusal. The first implementation failed readability and a test that also matched the route fixture output. At 8ebad87, 1 failed and 2,032 passed for a wallet lost during registration.

**Green run.**

All 2,033 focused tests passed. The full suite passed 7,189 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 155 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Hide partial retry | Late wallet |
| Focus another wallet on loss | Focused retry |
| Say no wallets exist | Mixed status |
| Prefer retry over new wallet | Partial recovery |
| Keep old refusal | Partial recovery |
| Click on discovery | Explicit choice |
| Drop unregistered wallet | Registration delay |
| Check while busy | Pending request |
| Remove Snap guidance | MetaMask |
| Remove next step | Incomplete wallet |
| Hardcode remedy | Copy suite |

**Pre-submission review.**

Reviewed the full diff against main f132942, #56, #321, earlier wallet selection and focus changes, and the empty, partial, busy and recovered flows. Scoped the status assertion to the wallet message. Review found a lost retry when discovery preceded provider registration. Added a failing test, retained the known names while checking live capability and reviewed the final diff. No access request runs on discovery.

**Remaining work.**

Keep #56 open for the wider copy audit and independent review. Wallet tests use fixtures. No real wallet or device qualification. Next check wallet choice access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: d1fae6e | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: d1fae6e | src/lib/connect/extensionList.test.ts | src/lib/connect/extensionList.ts
- TDD-red: d1fae6e | src/copy/copy.test.ts | src/copy/connectWallet.ts
- TDD-red: b0fb4af | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 8ebad87 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx

## 2026-12-12 - Iteration 209, Unlock dialog access (#89)

The unlock field describes the pending action and any password error. Failure returns focus to the field and brings the correction into view. The dialog clears old entries on close, key or purpose changes. Passwordless unlock resumes once during StrictMode mounting. Both actions have 44 px minimum targets.

**Red run.**

With .env.example at 83f2890, 3 failed and 10 passed in the component suite. Three Chrome tests failed. At 32be414, 5 failed and 10 passed including changed purpose and StrictMode. At 3302a48 one Chrome case failed and three passed after adding a reduced viewport.

**Green run.**

All 15 component tests and four focused Chrome cases passed. The full suite passed 7,177 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 155 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove initial description | Pending action |
| Drop error link | Failed password |
| Remove invalid state | Failed password |
| Keep error during edit | Correction |
| Lose input focus | Correction |
| Ignore key change | Old password |
| Ignore purpose change | Changed action |
| Repeat automatic attempt | StrictMode |
| Skip second opening | Reopen |
| Shrink dismissal | Phone targets |
| Shrink unlock | Phone targets |
| Skip scrolling | Reduced viewport |

Flex stretching kept a button tall when only its minimum was removed. The probes isolated each control from its taller neighbour.

**Pre-submission review.**

Reviewed the full diff against main b98853e, #89, #320 signing changes, existing dialog focus handling and cancellation. Tested keyboard entry, focus wrapping, Escape, reopening and dismissal. Review found that reducing height to 280 px hid the error at double text. Added a failing Chrome test, brought the field and warning into view and reviewed the final diff.

**Remaining work.**

Keep #89 open. The browser fixture cannot sign. A reduced viewport does not qualify physical keyboards, screen readers, phone switching, 400% zoom or performance. Next check wallet discovery guidance (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 83f2890 | src/components/account/UnlockModal.test.tsx | src/components/account/UnlockModal.tsx
- TDD-red: 83f2890 | e2e/layout/unlock-dialog.spec.ts | src/components/account/UnlockModal.tsx
- TDD-red: 32be414 | src/components/account/UnlockModal.test.tsx | src/components/account/UnlockModal.tsx
- TDD-red: 3302a48 | e2e/layout/unlock-dialog.spec.ts | src/components/account/UnlockModal.tsx

## 2026-12-12 - Iteration 208, Device signing guidance (#56)

The trading flow explains when to choose a key, unlock this device or switch wallets. Blank device keys and matching wallet addresses padded with spaces cannot pass as separate keys. Restoring a key or switching wallets clears an old refusal without replaying the action.

**Red run.**

With .env.example at 6b36501, 6 failed and 1,933 passed. At 665e882, 9 failed and 2,080 passed with padded wallet, blank key and locked order checks. At 7d4f749, 3 failed and 2,093 passed after adding restore and wallet round trips.

**Green run.**

All 2,096 focused tests passed. The full suite passed 7,172 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 151 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Accept whitespace | Blank unlocked key |
| Compare untrimmed wallet | Same wallet |
| Give write prompt for read | Orders and balances |
| Give read prompt for write | Distinct purpose |
| Lose wallet switch advice | Wrong wallet |
| Give unlock prompt without wallet | Connect guidance |
| Skip key choice | Connected wallet |
| Restore inline wording | Shared copy |
| Retain notice after key recovery | Restored key |
| Retain notice across wallets | Wallet round trip |
| Suppress current refusal | Connected wallet |
| Return generic locked message | Locked order |

**Pre-submission review.**

Reviewed the full diff against main fb242c3, #56, #319, the device and unlock wording, order placement, private reads and cancellation. The first green run still allowed a past refusal to reappear after a wallet switch or persist after key restore. Added failing tests, cleared the notice and reviewed the final diff. Locked orders sent no order or session request. Missing backup, delayed unlock and ambiguous submission handling remain separate.

**Remaining work.**

Keep #56 open for the wider copy audit and independent review. The service tests used local fixtures. No live wallet or venue qualification. Next check unlock dialog access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 6b36501 | src/lib/account/signingGate.test.ts | src/lib/account/signingGate.ts
- TDD-red: 6b36501 | src/lib/account/signingGate.test.ts | src/copy/unlock.ts
- TDD-red: 665e882 | src/lib/account/signingGate.test.ts | src/lib/account/signingGate.ts
- TDD-red: 665e882 | src/core/utils/orderbookService/venue/service.test.ts | src/copy/unlock.ts
- TDD-red: 7d4f749 | src/lib/account/useSigningGate.test.tsx | src/lib/account/useSigningGate.ts

## 2026-12-12 - Iteration 207, Advanced chart access (#89)

Advanced chart intervals and retry controls have 44 px minimum targets. They wrap with large text. Loading, empty periods and paused updates have status roles. If the focused retry button disappears, focus returns to the selected interval.

**Red run.**

With .env.example at bc57226, 4 failed and 19 passed in the component suite. Three Chrome tests failed. At 3c20c0f, 5 failed and 20 passed with automatic recovery added. Chrome still had three failures.

**Green run.**

All 25 component and four focused Chrome cases passed. The full suite passed 7,157 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 151 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop loading status | Loading context |
| Expose nested spinner | Single loading status |
| Drop empty status | Empty period |
| Drop paused status | Paused updates |
| Remove retry panel tracking | Automatic focus |
| Focus interval on every price arrival | Focus elsewhere |
| Target default interval | Daily retry |
| Shrink interval buttons | Phone targets |
| Shrink retry | Phone targets |
| Skip manual focus | Chrome Enter |
| Collapse plot | Double text |

A first probe removing the focus condition passed because the browser retained the outside target. Moving focus after bars arrived exposed the regression in the same test.

**Pre-submission review.**

Reviewed the full diff against main c604e30, #89, #317 reflow, #318 polling and the Advanced trade layout. Component focus checks passed before Chrome did. Explicit focus on retry fixed Enter in Chrome. Checked full visibility after vertical scrolling. Added a timed recovery check at 320 px with double text, including stale updates and price gaps. Rechecked the final diff and test evidence.

**Remaining work.**

Keep #89 open. Chrome used the real chart with simulated history. Screen readers, physical devices, 400% zoom, app switching and performance still need qualification. Next check device signing messages (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: bc57226 | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: bc57226 | e2e/layout/price-chart.spec.ts | src/components/trading/PriceChart.tsx
- TDD-red: 3c20c0f | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx

## 2026-12-12 - Iteration 206, Advanced chart recovery (#56)

Advanced charts retry the full history window after an initial failure or long gap. A failed read no longer looks like an empty market. Existing prices remain visible during retries. Chart messages and interval labels use shared copy.

**Red run.**

With .env.example at fa35ed9, 9 failed and 1,949 passed. Resetting queued responses at f14911a left 5 failures and 1,953 passes. At e2e28c6, 7 failed and 1,953 passed including backoff and framing. At 01c44eb, 2 failed and 1,969 passed for long gaps and the daily remedy.

**Green run.**

All 1,980 focused tests passed. The full suite passed 7,151 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 147 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Request short history on retry | Full range |
| Ignore missed periods | Long gap |
| Never resume short polls | Full range recovery |
| Hide failed poll | Empty state withdrawal |
| Keep stale warning | Successful empty update |
| Skip framing | First recovered bars |
| Bypass rate limit on visibility | Tab return |
| Drop backoff | Repeated refusals |
| Suggest longer daily interval | Daily remedy |
| Remove recovery advice | Failed read copy |
| Hardcode interval label | Copy coverage |

**Pre-submission review.**

Reviewed the full diff against main 994b30f, #56, #66, #317 narrow layouts, #314 pricing and existing polling. Checked first load, background recovery, empty responses, retry timing and zoom. Review found missed history after a long outage and an impossible suggestion on daily charts. Added failing tests before fixing both and reviewed the revised diff.

**Remaining work.**

Keep #56 open for the broader wording audit and independent review. Mocked chart reads cannot verify live indexer history for #66. Next check Advanced chart access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: fa35ed9 | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: fa35ed9 | src/lib/chart/udf.test.ts | src/lib/chart/udf.ts
- TDD-red: fa35ed9 | src/copy/copy.test.ts | src/copy/chart.ts
- TDD-red: e2e28c6 | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: 01c44eb | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: 01c44eb | src/components/trading/PriceChart.test.tsx | src/copy/chart.ts

## 2026-12-12 - Iteration 205, Markets list access (#89)

Markets announces empty search results and keeps failed reads as alerts. Available figures have named columns. Narrow layouts stack each pair with labelled figures. Favourite, pair and demo actions have 44 pixel minimum heights and the search field fits the available width.

**Red run.**

With .env.example at b7a5dae, 2 failed and 13 passed with four failing browser checks. The star measured 14 pixels and long names and prices were clipped. At 044445d, 4 failed and 13 passed plus four failed browser checks including missing column semantics.

**Green run.**

All 18 focused Markets tests and four Chrome list cases passed. The full suite passed 7,132 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 147 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop the status region or include failures in it | Empty and failed searches |
| Remove column roles or swap change and volume labels | Available market columns |
| Shrink the star or pair target separately | Action dimensions |
| Use a display label for favourites or navigation | Keyboard activation |
| Remove the demo minimum height | Phone action size |
| Hide stacked labels or force four columns on phones | Phone figures and reflow |

**Pre-submission review.**

Reviewed the full diff against main a828b6a, #89, #316 market search, #315 market navigation and #314 exact prices. Verified both two and four column states, keyboard order, long names and prices, search feedback and error priority. Added an activation check at 3ba2f74 to confirm Space toggles the favourite and Enter on the pair opens its market. It passed on the first run. Chrome covered 320, 640 and 1280 pixels including double text at 320. No order or wallet logic changed.

**Remaining work.**

Keep #89 open for screen reader, device, full zoom, performance and remaining journey checks. Local Chrome used simulated market data. Next check Advanced chart wording and failed reads (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: b7a5dae | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: b7a5dae | e2e/layout/markets-list.spec.ts | src/pages/Markets.tsx
- TDD-red: 044445d | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: 044445d | e2e/layout/markets-list.spec.ts | src/index.css

## 2026-12-12 - Iteration 204, Markets search and wording (#56)

Markets and the trading bar now search both coin names, symbols and pair labels. Surrounding spaces and case do not affect matches. Empty markets, no matches and connection failures have distinct messages. A blank pair name falls back to its id for search, selection and favourites. The page, favourite actions and list messages use shared copy.

**Red run.**

With .env.example at ea23a40, 7 failed and 1,928 passed. Correcting the failed read fixture at ea36018 left 6 failures and 1,929 passes. At 1e3a07d the expanded symbol checks reported 8 failed and 2,016 passed. At b8c3d7e, 2 failed and 2,029 passed for blank display names.

**Green run.**

All 2,031 focused tests passed. The full suite passed 7,128 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 143 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Keep surrounding spaces or remove the search label | Whitespace and named search |
| Use query presence for an empty venue or hide a failed read | Empty and failed list states |
| Omit the asset name, base symbol or quote symbol separately | Pair and finder searches |
| Drop fallback wording in the list or finder separately | Missing market names |
| Reverse the favourite action | Remove action wording |
| Retype the title | Shared page copy |

**Pre-submission review.**

Reviewed the diff against main c1a1f70, #56, #315 market navigation and #314 daily figures. Traced public list loading, failed reads, search clearing, favourites and the existing finder. Corrected the USD fixture that supplied VQ as its symbol. Found that blank names made a pair impossible to identify. Added failing tests and used the shared market label in both paths. Verified daily columns still depend on the full list. No signing or order changes.

**Remaining work.**

Keep #56 open for wider copy and remedy review. Market searches used simulated data. Next check Markets keyboard access and phone reflow (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: ea23a40 | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: ea23a40 | src/pages/Markets.test.tsx | src/components/common/ListState.tsx
- TDD-red: ea23a40 | src/lib/lists/listState.test.ts | src/lib/lists/listState.ts
- TDD-red: ea23a40 | src/lib/lists/listState.test.ts | src/copy/listState.ts
- TDD-red: ea23a40 | src/lib/markets/favourites.test.ts | src/lib/markets/favourites.ts
- TDD-red: ea23a40 | src/lib/markets/favourites.test.ts | src/copy/marketSwitch.ts
- TDD-red: 1e3a07d | src/lib/trading/marketOptions.test.ts | src/lib/trading/marketOptions.ts
- TDD-red: 1e3a07d | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: 1e3a07d | src/pages/Trade.pro.test.tsx | src/lib/trading/marketOptions.ts
- TDD-red: b8c3d7e | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: b8c3d7e | src/lib/trading/marketOptions.test.ts | src/lib/trading/marketOptions.ts

## 2026-12-12 - Iteration 203, Market bar access (#89)

Choosing a market returns keyboard focus to the selector. Selecting the current pair through search keeps the draft even on a friendly URL. Tab closes search when focus leaves the finder in either direction. The selector, finder, results, favourites and view controls have larger targets. Market notes and price labels follow text size settings.

**Red run.**

With .env.example, d7c4d15 reported 3 failed and 64 passed plus four failing browser cases. Switching lost focus, search stayed open after Tab and some targets measured only 24 pixels. At 22f234c one failed and 68 passed because reselecting the current pair by its id cleared a draft opened on a friendly URL.

**Green run.**

All 155 focused Advanced and draft tests and 14 Chrome market summary cases passed. The full suite passed 7,113 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 143 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Nine mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Compare against the URL alone or skip focus on the same pair | Friendly URL draft and focus |
| Drop the destination id | Selector focus after switching |
| Leave search open on exit | Forward Tab |
| Close search on internal focus movement | Reverse Tab |
| Drop focus restoration on Escape | Keyboard dismissal |
| Remove the view control minimum height | Phone view buttons |
| Shrink the search trigger | Phone finder size |
| Fix the daily note at 11 pixels | Double text on a phone |

**Pre-submission review.**

Reviewed the full diff against main b794f77, #89, #314 price reflow, #313 field access and #311 focus. Traced keyboard navigation, native selection, favourites and workspace resets. Found that the route can name the current pair by symbol while the finder uses the market id. Added a failing test and compared the resolved id before navigation. Verified real market changes still reset drafts, reverse Tab and Escape, and 320, 768 and 1280 pixel layouts. No order or signing changes.

**Remaining work.**

Keep #89 open for the remaining journeys, screen reader, full zoom, device and performance qualification. Chrome used simulated data. Next check Markets search, empty states and shared wording (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: d7c4d15 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: d7c4d15 | src/pages/Trade.pro.test.tsx | src/components/trading/MarketFinder.tsx
- TDD-red: d7c4d15 | e2e/layout/market-summary.spec.ts | src/pages/Trade.tsx
- TDD-red: d7c4d15 | e2e/layout/market-summary.spec.ts | src/components/trading/MarketFinder.tsx
- TDD-red: 22f234c | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx

## 2026-12-12 - Iteration 202, Market summary wording and precision (#56)

Markets, Simple, the trading summary and the Advanced book preserve the decimal last price reported by the venue. Small prices stay visible and long figures wrap. The summary and list use shared labels. Prices and volume reject negative values and malformed text. Signed changes remain valid.

**Red run.**

With .env.example at e570311, 8 failed and 2,036 passed. The 320 pixel Chrome check found neither exact price. At c3729dd, 10 failed and 2,036 passed including malformed prices in Simple and large rounded volumes. At 806cdae, one failed and 30 passed when availability and direction still accepted malformed readings.

**Green run.**

All 2,051 focused tests and 10 Chrome market summary cases passed. The full suite passed 7,110 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 139 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Convert through Number or cap default precision | Large and tiny prices |
| Round down instead of half up | Explicit volume rounding |
| Accept negative numbers or count negative volume separately | Availability |
| Reject signed changes | Signed direction |
| Round the trading header or book independently | Matching Advanced prices |
| Round Markets or Simple independently | Small last price on each screen |
| Retype the header label | Shared market wording |

**Pre-submission review.**

Reviewed the diff against main 3279275, #56, #52, #310 recent trades and #313 text scaling. Traced closeText through useMarkets to every tickerNumber consumer. Review found partial decimal parsing could still present a direction or imply daily data was available. Added a failing test and aligned the checks. Confirmed zero, missing values, explicit rounding and narrow screen wrapping. No order or signing changes.

**Remaining work.**

Keep #56 open for wider copy and remedy review. This preserves supplied prices and does not add daily data or establish live coverage for #52 or #66. Browser data was simulated. Next check market bar keyboard access and text scaling (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: e570311 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: e570311 | e2e/layout/market-summary.spec.ts | src/pages/Trade.tsx
- TDD-red: e570311 | src/copy/copy.test.ts | src/copy/dayFigures.ts
- TDD-red: e570311 | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: e570311 | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: e570311 | src/lib/trading/tickerDisplay.test.ts | src/lib/trading/tickerDisplay.ts
- TDD-red: c3729dd | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: c3729dd | src/lib/trading/tickerDisplay.test.ts | src/lib/trading/tickerDisplay.ts
- TDD-red: 806cdae | src/lib/trading/tickerDisplay.test.ts | src/lib/trading/tickerDisplay.ts

## 2026-12-12 - Iteration 201, Advanced field access (#89)

Advanced price and amount labels and validation messages now grow with text settings and wrap long units. Buy, Sell and Connect wallet actions have a minimum height of 44 CSS pixels.

**Red run.**

With .env.example, all five browser cases at 0a79fa5 failed on 40 pixel actions or labels and errors fixed at 11 pixels. Review found the same target size on the disconnected path. At 58e6a0c the wallet case failed at 40 pixels and the Advanced suite reported one failure and 64 passes.

**Green run.**

All 65 Advanced tests and 13 focused Chrome cases passed. The full suite passed 7,095 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 138 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Four mutations failed browser checks and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Fix label text at 11 pixels | 320 pixel phone with double text |
| Fix validation text at 11 pixels | 320 pixel phone with double text |
| Remove the minimum height for order submission | Phone at normal text size |
| Remove the minimum height for wallet connection | Disconnected phone |

**Pre-submission review.**

Reviewed the full diff against main 675dbb1, #89, #311 order controls and #312 pending actions. Traced both connected and disconnected paths. Tested focus through label activation, invalid price and zero amount messages, error removal after correction, long units and both wide forms. Checked 320, 1024 and 1280 pixel widths with double text at 320 and 1280. No validation, signing or order logic changed. No further findings.

**Remaining work.**

Keep #89 open for the remaining journeys, screen reader, full zoom, device and performance qualification. Local Chrome used simulated data and reduced motion. Next check shared market summary labels and last price precision (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 0a79fa5 | e2e/layout/advanced-fields.spec.ts | src/pages/Trade.tsx
- TDD-red: 58e6a0c | e2e/layout/advanced-fields.spec.ts | src/pages/Trade.tsx
- TDD-red: 58e6a0c | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx

## 2026-12-12 - Iteration 200, Advanced order wording (#56)

Advanced reuses the shared side, order type, field, action and unlock wording. Unavailable tickers leave no empty parentheses. Buy order and Sell order distinguish the actions from side choices when the coin name is missing. A pending action keeps its visible name and exposes its busy state.

**Red run.**

With .env.example at de8cc4e, 3 failed and 1,950 passed. The form had typed wording, blank units and an action named only Loading during placement. The first fix still announced Loading before the action name.

**Green run.**

All 2,039 focused copy, Advanced and draft tests passed. The full suite passed 7,094 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 132 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Replace either missing coin action with its side control label | Distinct Buy and Sell actions |
| Swap the price or amount wording separately | Unavailable units |
| Clear busy state or drop the action name separately | Pending placement |
| Retype Limit or the unlock purpose separately | Advanced copy guard |

**Pre-submission review.**

Reviewed the full diff against main 1f013d7, #56, #311 order choices and #310 unit handling. Checked both sides, keyboard controls, missing tickers and the existing review and unlock flows. Made the small spinner decorative so the name remains stable. Added a browser check at de88188 for a long ticker on a 320 pixel phone with 200% text. It passed on the first run and the full layout rerun. No changes to order checks, signing or submission. No further findings.

**Remaining work.**

Keep #56 open for the broader vocabulary and remedy audit and independent review. Pending placement used simulated data. Next check Advanced field and error accessibility (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: de8cc4e | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: de8cc4e | src/copy/copy.test.ts | src/pages/Trade.tsx

## 2026-12-12 - Iteration 199, Advanced order choice access (#89)

Advanced keeps keyboard focus on the chosen Buy or Sell button when switching forms. Side and order type buttons now share the waiting list controls’ 44 CSS pixel minimum height, wrapping and scalable text.

**Red run.**

With .env.example at 1f64fb5, one test failed and 61 passed. Switching to Sell left focus on the page body. All six browser cases failed. The initial browser run also revealed a missing current book reader in the fixture. At c7bfef7 the corrected fixture left six failures showing lost focus, 39.5 and 37.5 pixel targets and fixed 13 pixel text.

**Green run.**

All 62 Advanced tests and 13 focused Chrome cases passed. The full suite passed 7,091 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 131 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Skip focus restoration, focus the inactive side or restore Sell only | Bidirectional keyboard switch |
| Remove side control sizing | Phone side targets |
| Remove order type sizing | Phone Limit and Market targets |
| Force fixed 13 pixel text | Phone at 200% text |
| Drop sticky headers or hide overflow in recent trades separately | Previous recent trade keyboard scrolling checks |

**Pre-submission review.**

Reviewed the full diff against main e10d26e, #89, #307 waiting controls, #309 keyboard scrolling and #310 recent trade figures. Traced the keyed form change, busy state, shortcuts and both wide forms. Focus restoration is scoped to explicit side changes so keyboard shortcuts and the Simple handoff keep their behavior. Confirmed selection and tab order in Chrome at 320, 1024, 1279 and 1280 pixels including large text at 320 and 1280. No changes to order creation or signing. No further findings.

**Remaining work.**

Keep #89 open for the remaining journeys, screen reader, full zoom, device and performance qualification. The Chrome checks use simulated data and reduced motion. Next check Advanced order labels (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 1f64fb5 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 1f64fb5 | e2e/layout/advanced-form.spec.ts | src/pages/Trade.tsx
- TDD-red: 1f64fb5 | e2e/layout/advanced-form.spec.ts | src/index.css

## 2026-12-12 - Iteration 198, Exact recent trade figures (#56)

Advanced recent trades now show venue decimal prices and sizes from both initial and streamed fills. Figures keep significant places beyond the market minimum. Invalid text shows the shared unknown figure. Older records without decimal fields still use the previous numeric display.

**Red run.**

With .env.example at b4801a4, 5 failed and 248 passed across the mapper, service, type and screen tests. The mapper discarded decimal text and the table displayed rounded figures.

**Green run.**

All 256 focused tests passed including the recent trades hook. The full suite passed 7,090 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 125 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Round the price or lot size through Number separately | Large public fill mapping |
| Clear the numeric price | Existing numeric fill |
| Treat null price or size as absent separately | Unknown figures in Advanced |
| Swap quote or base precision separately | Zero padding in Advanced |
| Skip the previous numeric quantity | Legacy trade row |

**Pre-submission review.**

Reviewed the diff against main 59f876a, #56, #309 table access, #308 read states and #306 waiting details. Traced both read paths through the shared mapper and checked the numeric hook consumers, long values, explicit zero, malformed values and older records. No changes to the venue conversion scale, order entry, signing or trade direction. No further findings.

**Remaining work.**

Keep #56 open for the broader vocabulary and remedy audit and independent review. Simulated trades only. The venue price conversion still has its existing 38 decimal place limit. Next check Advanced form access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: b4801a4 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: b4801a4 | src/core/utils/orderbookService/types.test.ts | src/core/utils/orderbookService/types.ts
- TDD-red: b4801a4 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/venue/mapping.ts

## 2026-12-12 - Iteration 197, Advanced recent trade access (#89)

Advanced recent trades now form a keyboard-scrollable table with price and size headings. The headings show quote and base units when available and stay visible while scrolling. A cached table is linked to its warning. An empty list adds no extra focus stop.

**Red run.**

At 6ea4b82 with .env.example, 1 failed and 58 passed. Chrome failed all four cases because the recent trades had no accessible table. At 7965643, 2 failed and 58 passed including the missing units and cached warning case. Four Chrome cases still failed.

**Green run.**

All 2,034 focused tests passed. The full suite passed 7,087 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 125 layout, 43 hosted, 22 static-site and one maintenance case. Checked Home, End, arrow keys and Tab with reduced motion at 320px, 640px and 1280px, including double text and a twelve-character unit on a phone.

**Mutation probes.**

Nine mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove focusability or show an extra trade separately | Keyboard access and latest twenty trades |
| Swap each unit separately | Price and size column names |
| Unlink warning or retain blank units separately | Cached table description and headings |
| Render an empty table | Empty market |
| Remove sticky headings or disable scrolling separately | Phone keyboard navigation |

**Pre-submission review.**

Reviewed the full diff against main 5c538aa, #89, #308 read states and #307 responsive waiting rows. Traced the Advanced view, keyboard shortcuts, cached warnings, missing tickers and empty states. Added a browser check for overlap between a long heading and the last trade at double text. It passed. Confirmed that the existing row order, limit, values and order actions are unchanged.

**Remaining work.**

Keep #89 open for full journeys, screen readers, physical devices, mobile keyboards, switching apps, actual zoom and phone performance budgets. Chrome used simulated trades without signing. Next check exact recent trade figures in Advanced (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 6ea4b82 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 6ea4b82 | e2e/layout/advanced-recent.spec.ts | src/pages/Trade.tsx
- TDD-red: 6ea4b82 | src/pages/Trade.pro.test.tsx | src/copy/terminal.ts
- TDD-red: 7965643 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 7965643 | e2e/layout/advanced-recent.spec.ts | src/pages/Trade.tsx

## 2026-12-12 - Iteration 196, Advanced recent trade read states (#56)

Advanced now distinguishes an empty recent trade list from a read in progress, a paused connection or a failed read. A failed refresh keeps previous trades visible with a warning. Check trades retries the same pair, with focus on the heading while the control changes. The Advanced deck owns the order book heading.

**Red run.**

With .env.example, cb98638 reported 5 failed and 51 passed. At af171e1, 9 failed and 51 passed including paused reads and overlapping requests. At 03c80b7, 2 failed and 2,043 passed because the order book term belonged in Advanced. At 33684fa the retry focus check failed and 60 passed.

**Green run.**

All 2,046 focused tests passed. The full suite passed 7,084 tests in 293 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 120 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Lose focus on retry or drop the retry call separately | Keyboard retry |
| Conflate empty and failed reads or drop loading copy separately | Empty and initial read |
| Hide cached data warnings separately during a pause or a failed read | Paused and stale trades |
| Enable repeat actions while reading | Disabled retry |
| Allow a global error notification or hide the failure separately | Failed query and recovery |
| Cancel an in-flight refresh on repeat | Shared request count |
| Hide a paused initial read | Offline query state |

**Pre-submission review.**

Reviewed the full diff against main 4687ff7, #56, #307 keyboard access and #306 trade details. Traced the shared query, notification handler, ticker consumer, stream cache and Advanced shortcuts. Added checks for a paused connection, duplicate requests and recovery from a stream update. Review found that the retry could unmount under focus and leave Enter available to the order shortcut. Added a failing focus check, moved focus before fetching and retested. No order write or signing changes.

**Remaining work.**

Keep #56 open for wider copy checks and independent review. The read failures and stream updates were simulated. Next check keyboard access and reflow in the recent trade list (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: cb98638 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: cb98638 | src/pages/Trade.pro.test.tsx | src/copy/terminal.ts
- TDD-red: cb98638 | src/core/hooks/useRecentTrades.test.tsx | src/core/hooks/useRecentTrades.ts
- TDD-red: af171e1 | src/core/hooks/useRecentTrades.test.tsx | src/core/hooks/useRecentTrades.ts
- TDD-red: af171e1 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 03c80b7 | src/copy/copy.test.ts | src/copy/advancedTerms.ts
- TDD-red: 33684fa | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx

## 2026-12-12 - Iteration 195, Advanced waiting list access (#89)

Advanced order list buttons wrap, scale with text and have a minimum height of 44px. Shared list buttons expose the selected option. Waiting orders have table headings and cells. Each row stacks with visible labels when its panel narrows, including when the order book moves beside it. A blocked cancellation warning spans the row.

**Red run.**

At 1467ee3 with .env.example, 1 failed and 49 passed. Chrome failed four cases with 37.5px controls and overflowing lists. At 51740c7, 2 failed and 49 passed. All six browser cases failed, including fixed 13px text and cramped rows. Review at 7d70259 found a blocked warning squeezed under the label. One Chrome case failed and six passed.

**Green run.**

All 51 Advanced tests and seven focused Chrome cases passed. The full suite passed 7,062 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 120 layout, 43 hosted, 22 static-site and one maintenance case. Checked 320px at normal and double text, 640, 900, 1024 and 1280px with reduced motion.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Clear selection | Switch lists by keyboard |
| Remove a heading role or row role separately | Six named columns |
| Drop minimum height or freeze text separately | Phone button height and double text |
| Remove stacked labels | 1024px split layout |
| Disable stacking | Narrow row bounds |
| Remove full warning width | Blocked cancellation |

The first scale probe matched two rules. Restricted it to the list controls and reran all eight.

**Pre-submission review.**

Reviewed the full diff against main 3f38b75, #89, #306 exact waiting amounts and #305 single cancellation access. Followed the Advanced toggle into the order lists, Tab and reverse Tab, selection, exact values, cancellation focus and blocked states. Added a failing warning-width test and rechecked visible labels. The inline copy guard flagged a line of six deck references as prose. Listed them separately and reran all checks. No changes to signing or order writes.

**Remaining work.**

Keep #89 open for full journeys, screen readers, physical devices, mobile keyboards, switching apps, actual zoom and phone performance budgets. Chrome used simulated data with chart and submission disabled. Next check Advanced recent trade read states (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 1467ee3 | src/pages/Trade.pro.test.tsx | src/ui/index.tsx
- TDD-red: 1467ee3 | e2e/layout/advanced-waiting.spec.ts | src/pages/Trade.tsx
- TDD-red: 1467ee3 | e2e/layout/advanced-waiting.spec.ts | src/index.css
- TDD-red: 51740c7 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 51740c7 | e2e/layout/advanced-waiting.spec.ts | src/index.css
- TDD-red: 7d70259 | e2e/layout/advanced-waiting.spec.ts | src/index.css

## 2026-12-12 - Iteration 194, Advanced waiting order details (#56)

The Advanced waiting list now labels and shows the amount still waiting. It uses the reported remainder or, for older orders without that field, subtracts known fills exactly. Missing or invalid details show a neutral placeholder. Advanced and History share the same price, side, remainder and decimal display rules.

**Red run.**

At 656c3cd with .env.example, 8 failed and 40 passed. Advanced showed Sell for missing or unknown sides and the original size after partial fills. At b2aca16, 9 failed and 419 passed including a new failure for price and amount precision. The History comparison passed before extraction.

**Green run.**

All 2,303 focused Advanced, History and copy tests passed. The full suite passed 7,060 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 113 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Nine mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Default unknown sides to Sell or use the sell colour separately | Side and tone |
| Show the original quantity or restore the Amount heading separately | Still waiting |
| Remove subtraction for older rows or replace invalid amounts with estimates separately | Older fills and unreadable remainder |
| Round to market places or bypass exact price text separately | High precision rows |
| Substitute original size in History | Explicit zero |

**Pre-submission review.**

Reviewed the full diff against main dcbaa6b, #56, #305 cancellation controls and existing History screen and CSV behavior. Traced the venue mapping through partial fills and rows with and without exact text. Review added failing checks for values beyond safe integer precision, invalid price text and short market display precision. Rechecked explicit zero, neutral unknown sides, History exports and cancellation scope. CSV helpers retain their exports. No changes to order submissions or venue reads.

**Remaining work.**

Keep #56 open for wider copy checks and independent review. Rows were simulated. Next check Advanced waiting list reflow and keyboard access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 656c3cd | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 656c3cd | src/pages/Trade.pro.test.tsx | src/lib/trading/orderDetails.ts
- TDD-red: 656c3cd | src/pages/Trade.pro.test.tsx | src/copy/terminal.ts
- TDD-red: b2aca16 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: b2aca16 | src/pages/Trade.pro.test.tsx | src/lib/trading/orderDetails.ts
- TDD-red: b2aca16 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: b2aca16 | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx

## 2026-12-12 - Iteration 193, Single cancellation access (#89)

The shared Cancel button in Advanced and History has a minimum target of 44 by 44px. Its accessible description identifies the order, explains disabled states and links any inline alert. The pending action exposes its busy state and wraps in narrow columns.

**Red run.**

At 93d4714 with .env.example, 1 component test failed and 19 passed. Chrome failed all four cases. Targets measured 36.5 by 16px at normal size and descriptions did not identify orders. At 199c226, 5 failed and 53 passed across the component and Advanced. The pending Chrome case failed for the description and busy state. The failure persisted at 4057ea4 and 91a61ff while narrowing and verifying the 64px fixture.

**Green run.**

All 1,931 focused tests and five Chrome cases passed. The full suite passed 7,046 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 113 layout, 43 hosted, 22 static-site and one maintenance case. Checked keyboard navigation at 320 by 568, 640 by 360 and 1280 by 720 with reduced motion. Checked double text on the phone and inside the 64px pending cell.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop the minimum width or height separately | Adjacent Cancel buttons |
| Reuse one order number or send the first order separately | Keyboard selection of the second order |
| Remove busy state | Pending button |
| Unlink the inline alert | Failed cancellation description |
| Hide the disabled reason | Advanced waiting list |
| Remove word wrapping | Pending label in the 64px cell at double text |

**Pre-submission review.**

Reviewed the full diff against main 0ee0979, #89, #304 cancellation outcomes and #303 account-wide controls. Traced both order lists, row keys, signing gate and pending and error rendering. Added failing checks for the actual Advanced rows, busy state and alert association. Rechecked forward and reverse Tab, keyboard selection, unique descriptions and disabled reasons. No change to the request or eligibility rules.

**Remaining work.**

Keep #89 open for full table reflow, screen readers, physical devices, mobile keyboards, switching apps, actual zoom and phone performance budgets. Chrome used isolated controls without signing. Next check unknown order sides in Advanced (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 93d4714 | src/components/trading/CancelOrderButton.test.tsx | src/components/trading/CancelOrderButton.tsx
- TDD-red: 93d4714 | src/components/trading/CancelOrderButton.test.tsx | src/copy/terminal.ts
- TDD-red: 93d4714 | e2e/layout/single-cancel.spec.ts | src/components/trading/CancelOrderButton.tsx
- TDD-red: 199c226 | src/components/trading/CancelOrderButton.test.tsx | src/components/trading/CancelOrderButton.tsx
- TDD-red: 199c226 | src/pages/Trade.pro.test.tsx | src/components/trading/CancelOrderButton.tsx
- TDD-red: 199c226 | e2e/layout/single-cancel.spec.ts | src/components/trading/CancelOrderButton.tsx
- TDD-red: 91a61ff | e2e/layout/single-cancel.spec.ts | src/components/trading/CancelOrderButton.tsx

## 2026-12-12 - Iteration 192, Single cancellation outcomes (#56)

Single-order cancellations in Advanced and History share the same guidance in notifications and inline alerts. Unknown outcomes prompt a check of waiting orders. Missing orders point to History. Local recovery problems distinguish a busy tab, a full journal and an uncertain reply. Labels and disabled reasons come from the copy deck.

**Red run.**

With .env.example at b06d665, 11 failed and 53 passed. At 73f1896, 19 failed and 54 passed including storage, recovery and missing details. At e660458, 2 failed and 73 passed because uncertain replies lacked the route to saved stop requests.

**Green run.**

All 2,386 focused tests passed. The full suite passed 7,044 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 108 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Nine mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Show raw errors separately in the hook and button | Notification and inline guidance |
| Treat a named server failure as certain | Single cancellation with a 502 |
| Drop gateway or core missing order handling separately | History guidance |
| Lose market scope help | Device permission refusal |
| Conflate tab contention or a full journal with other local errors | Local recovery guidance |
| Remove the route to saved stop checks | Uncertain dispatch |

**Pre-submission review.**

Reviewed the full diff against main 66cbc6d, #56, #302 bulk outcomes and #303 cancellation access. Traced History and Advanced rows through the signing gate, service, journal and Simple recovery list. Review added failing checks for uncertain dispatch and disabled controls. Rechecked original promise rejection, no resubmission and the distinction between untrusted server messages and locally generated journal reasons. No change to signing, transport or persisted records.

**Remaining work.**

Keep #56 open for wider copy checks and independent review. Simulated writes only. Two local reason codes cover multiple cases, so their subcases use exact local deck values. Next check single cancellation accessibility (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: b06d665 | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCancelOrder.ts
- TDD-red: b06d665 | src/lib/orders/cancellable.test.ts | src/lib/orders/cancellable.ts
- TDD-red: b06d665 | src/components/trading/CancelOrderButton.test.tsx | src/components/trading/CancelOrderButton.tsx
- TDD-red: b06d665 | src/core/hooks/venueWrites.test.tsx | src/copy/terminal.ts
- TDD-red: 73f1896 | src/lib/orders/cancellable.test.ts | src/lib/orders/cancellable.ts
- TDD-red: 73f1896 | src/components/trading/CancelOrderButton.test.tsx | src/components/trading/CancelOrderButton.tsx
- TDD-red: e660458 | src/lib/orders/cancellable.test.ts | src/lib/orders/cancellable.ts
- TDD-red: e660458 | src/lib/orders/cancellable.test.ts | src/copy/terminal.ts

## 2026-12-12 - Iteration 191, Account-wide cancellation access (#89)

The account-wide cancellation trigger and both review actions have a minimum height of 44px. The trigger uses scalable text. This review opts into a scrollable sheet so the heading and consequences remain reachable when text grows or the window is short.

**Red run.**

At 5f8753b with .env.example, 1 component test failed and 3 passed. Chrome failed all 4 cases. Buttons measured 37.5 to 42px and the trigger stayed at 13px with double text. At f3f7570 all 6 browser cases failed. The heading could be entirely off screen near the 640px breakpoint.

**Green run.**

All 58 focused component and Advanced tests and 6 focused Chrome cases passed. The full suite passed 7,013 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 108 layout, 43 hosted, 22 static-site and one maintenance case. Tested 320 by 568, 639 and 640 by 360 and 1280 by 720, including double text and reduced motion.

**Mutation probes.**

Six mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove minimum height from each action separately | Touch sizes and focus return |
| Restore fixed small trigger text | 320px with double text |
| Remove sheet height limit | 639px review bounds |
| Drop the scrollable option on this review | 640px review bounds |

**Pre-submission review.**

Reviewed the full diff against main b40e474, #89, #302 bulk outcomes and #301 market cancellation controls. Traced the Advanced waiting orders header, account-wide trigger, review, dismissal and signing gate. Review added failing heading and dialog bounds checks around the breakpoint. Rechecked Tab and reverse Tab containment, Escape, Keep them and focus return. Other sheets keep their existing layout. No changes to order scope or submission.

**Remaining work.**

Keep #89 open for full journeys, screen readers, physical devices, mobile keyboards, switching apps, actual zoom and phone performance budgets. Chrome used a fixture without signing. Next check single cancellation outcomes (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 5f8753b | src/components/trading/AllMarketsCancel.test.tsx | src/components/trading/AllMarketsCancel.tsx
- TDD-red: 5f8753b | e2e/layout/all-markets-cancel.spec.ts | src/components/trading/AllMarketsCancel.tsx
- TDD-red: f3f7570 | e2e/layout/all-markets-cancel.spec.ts | src/ui/Sheet.tsx
- TDD-red: f3f7570 | e2e/layout/all-markets-cancel.spec.ts | src/components/trading/AllMarketsCancel.tsx

## 2026-12-12 - Iteration 190, Bulk cancellation outcomes (#56)

Market and account-wide cancellation now share plain guidance in alerts and notifications. Confirmed refusals give a next step. Lost replies and invalid counts direct people to check their waiting orders. An unavailable information notification falls back to the error channel.

**Red run.**

With .env.example at fb922e4, 5 failed and 27 passed. At f42cefb, 8 failed and 27 passed including invalid counts and gateway refusals. Copy checks caught jargon and readability in the first wording. Review found that a named reason could hide a server error. At 657c8b6 the 502 regression failed and 36 passed.

**Green run.**

All 1,946 focused tests passed. The full suite passed 7,012 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 102 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Show raw hook errors | Lost reply in both scopes |
| Allow negative counts, drop the fallback or hide local validation separately | Invalid count and missing market |
| Allow named 502 refusals or drop market guidance separately | Typed gateway outcomes |
| Show raw dialog errors separately | Market and account-wide alerts |

**Pre-submission review.**

Reviewed the full diff against main 3df4ff6, #56, #301 market cancellation access and #300 market scope. Traced confirmation through signing, mutation, counts and alerts in both scopes. Added failing tests for malformed counts and named server errors. Rechecked the corrected classification, missing market guard, original rejected promise and single request behavior.

**Remaining work.**

Keep #56 open for the broader vocabulary and remedy audit and independent review. Simulated writes only. Next check account-wide cancellation access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: fb922e4 | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCancelAllOrders.ts
- TDD-red: fb922e4 | src/core/hooks/venueWrites.test.tsx | src/lib/orders/bulkCancelError.ts
- TDD-red: fb922e4 | src/core/hooks/venueWrites.test.tsx | src/copy/terminal.ts
- TDD-red: f42cefb | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCancelAllOrders.ts
- TDD-red: 657c8b6 | src/core/hooks/venueWrites.test.tsx | src/lib/orders/bulkCancelError.ts
- TDD-red: fb922e4 | src/components/trading/AllMarketsCancel.test.tsx | src/components/trading/AllMarketsCancel.tsx
- TDD-red: fb922e4 | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/CancelAllOrdersButton.tsx

## 2026-12-12 - Iteration 189, Market cancellation access (#89)

The market cancellation trigger, Keep them and confirmation buttons have a minimum height of 44px. Labels scale with text size. Long market names wrap, and actions stack when they need more room.

**Red run.**

At fd52cfd with .env.example, CancelAllOrdersButton reported 1 failed and 7 passed for three missing minimum heights. Chrome reported 3 failed and 1 passed with 37.5px targets. At 7a0a2e3 Chrome reported 4 failed and 1 passed. All three actions stayed at 13px text after doubling the root font.

**Green run.**

All 60 focused cancellation and Advanced tests and five focused Chrome cases passed. The full suite passed 7,001 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. The first concurrent layout run lost a local script asset to a 404. Stopped that run and rebuilt the layout fixture separately. Chrome passed 102 layout, 43 hosted, 22 static-site and one maintenance case. Tested 320 by 568 at normal and double text, 640 by 360 and 1280 by 720 with reduced motion.

**Mutation probes.**

Six mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove minimum height from the trigger, Keep them or confirm separately | Touch sizes and focus return |
| Restore fixed small text on Keep them | Double text scaling |
| Prevent wrapping within long market names | Phone trigger bounds |
| Keep both actions on one line | Vertical separation at double text |

The initial bounds test missed the last mutation. At 981382e the new separation check failed on the unwrapped row. A restoration check also caught a leftover word wrap probe. Restored the source from the implementation commit, reran the row probe alone and verified a clean diff and five passing cases.

**Pre-submission review.**

Checked the full diff against main 8560915, #89, #300 market scope and #299 review layout. Traced opening the confirmation, tab order, Escape and Keep them through focus return. Review added failing long-name and font scaling checks. Rechecked final screen bounds, keyboard navigation and the simulated signing gate. Production changes are limited to button size and layout.

**Remaining work.**

Keep #89 open for full journeys, screen readers, physical devices, mobile keyboards, switching apps, actual zoom and phone performance budgets. Chrome used a fixture that cannot sign. Next check bulk cancellation outcomes and remedies (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: fd52cfd | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: fd52cfd | e2e/layout/market-cancel.spec.ts | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: 7a0a2e3 | e2e/layout/market-cancel.spec.ts | src/components/trading/CancelAllOrdersButton.tsx

## 2026-12-12 - Iteration 188, Market cancellation guidance (#56)

Market cancellation shows the waiting count found on the selected market and explains that the request applies to orders still waiting there when it arrives. Blank names fall back to the market ID. The unlock prompt names the market. Changing or losing the market discards the old confirmation and password prompt.

**Red run.**

With .env.example at fdc1a70, Trade.pro and cancelAll reported 3 failed and 46 passed. The prompt used open instead of waiting and accepted a blank label. At 70dfdf6 review tests caught stale confirmation. The locked fixture initially accepted an empty password. At 252536e the corrected fixture produced 7 failed and 47 passed including the generic password prompt and stale unlock. At 0ae93b7 one failed and 55 passed because the trigger stayed enabled during unlock.

**Green run.**

All 1,934 focused order, cancellation, copy and venue write tests passed. The full suite passed 7,000 tests in 292 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 97 layout, 43 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Break singular or plural wording or force a count of one | Waiting count cases |
| Skip trimming in the caption or button | Blank market fallback |
| Remove the timing explanation | Mixed-market Advanced confirmation |
| Replace the market name with its ID during unlock | Password purpose |
| Drop the market key | Review and unlock after switching |
| Enable the trigger during unlock | Pending password |
| Hide the pending label | Cancellation in flight |
| Submit the display label | Exact market ID after approval |

**Pre-submission review.**

Compared the complete diff against main 1563474, #56, the existing all-markets flow and signing gate. Traced market filtering, cancellation timing, Keep them, password prompts and the mutation arguments. Review found stale dialogs after a market switch or lost list and a second confirmation available during unlock. Added failing checks before each fix. Rechecked the final diff for market identity, unchanged all-market behavior and no write before confirmation.

**Remaining work.**

Keep #56 open for the broader vocabulary and refusal audit and independent review. Cancellation tests used simulated keys and writes. No live orders were changed. Next check market cancellation touch and keyboard access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: fdc1a70 | src/pages/Trade.pro.test.tsx | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: fdc1a70 | src/lib/orders/cancelAll.test.ts | src/lib/orders/cancelAll.ts
- TDD-red: fdc1a70 | src/lib/orders/cancelAll.test.ts | src/copy/terminal.ts
- TDD-red: 70dfdf6 | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: 252536e | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: 252536e | src/components/trading/CancelAllOrdersButton.test.tsx | src/copy/terminal.ts
- TDD-red: 0ae93b7 | src/components/trading/CancelAllOrdersButton.test.tsx | src/components/trading/CancelAllOrdersButton.tsx

## 2026-12-12 - Iteration 187, Advanced review access (#89)

Advanced order review stacks each value below its label on narrow screens. Wider sheets keep the pair on one row. Place order, Review again and Back each have a 44px minimum height.

**Red run.**

Chrome with .env.example at fa25f58 failed all six review cases. The primary button measured 40px and Back measured 42px. At 320px and double text the long value was only 76% visible and Value broke across four lines. At 296e848 all eight cases failed including landscape. The first component fixture replaced an active key and dismissed review. Corrected it to select the first key at 7c0774b and reran against main source. Vitest reported 1 failed and 89 passed with all three action heights missing. At 0526a83 all eight Chrome cases failed with the added narrow stacking check.

**Green run.**

All 90 draft and review tests and eight focused Chrome cases passed. The full suite passed 6,987 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 97 layout, 43 hosted, 22 static-site and one maintenance case. Covered 320 by 568 at normal and double text size, 640 by 360 and 1280 by 720 with reduced motion.

**Mutation probes.**

Five mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove minimum height from Place order, Review again or Back individually | Draft through stale review and Back |
| Restore the old narrow grid | Stacked caption and exact long value |
| Remove the wide two-column layout | Landscape and desktop row alignment |

**Pre-submission review.**

Reviewed the full diff against main 6eb8fa3, #89, #298 value labels and #294 expiry choices. Added landscape and keyboard wrap checks and corrected the stale fixture before final verification. Rechecked long values, forward and reverse Tab, independent refresh and place actions and returning to the same draft. Only presentation changed in production.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, actual zoom, mobile keyboards, app switching and phone performance budgets. Chrome used captured review terms with simulated readiness and no signing. Next check market cancellation wording (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: fa25f58 | e2e/layout/advanced-review.spec.ts | src/components/trading/AdvancedOrderReview.tsx
- TDD-red: 296e848 | e2e/layout/advanced-review.spec.ts | src/components/trading/AdvancedOrderReview.tsx
- TDD-red: 7c0774b | src/pages/Trade.drafts.test.tsx | src/components/trading/AdvancedOrderReview.tsx
- TDD-red: 0526a83 | e2e/layout/advanced-review.spec.ts | src/components/trading/AdvancedOrderReview.tsx

## 2026-12-12 - Iteration 186, Advanced value labels (#56)

Advanced drafts use the same value labels as review. Limit orders show the value at the chosen price. Market orders show a current estimate. A missing whole-order estimate reads Unknown for a valid amount while an empty draft keeps its placeholder.

**Red run.**

With .env.example, Trade.drafts.test.tsx at 91f57a3 reported 4 failed and 80 passed. The draft showed Total where the review used specific labels. At d6ff8e1 the same file reported 5 failed and 80 passed including the empty and incomplete quote case. Chrome with .env.ipfs.example could not find the limit value caption at 320px.

**Green run.**

All 1,983 focused draft, Advanced, sizing and copy tests passed. The full suite passed 6,986 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 43 hosted, 22 static-site and one maintenance case. At 320px and 200% text the exact value 18,014,398,509,481,986 VQ fit and switching to Market replaced it with Unknown.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Force either label for all drafts | Opposite order type and review |
| Keep the placeholder after losing the book | Market estimate withdrawal |
| Mark an empty market or limit value unknown | Empty draft |
| Show the base ticker | Limit draft and review value |
| Keep a missing estimate after correction | Whole-order estimate recovery |
| Round the long total through Number | Large-text browser value |

**Pre-submission review.**

Checked the full diff against main 5bc1ed2, #56, #297 fee descriptions and #296 draft corrections. Traced limit and market values through sizing, review capture and the confirmation sheet. Review added failing tests for insufficient depth, clearing and retyping an amount and a large value in a narrow browser. Rechecked exact units, Buy and Sell, stale data removal and unchanged order submission.

**Remaining work.**

Keep #56 open for the wider vocabulary and remedy audit and independent review. Tests used a local market and simulated funds. Next check the Advanced review sheet with long values at large text sizes (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 91f57a3 | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: d6ff8e1 | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: d6ff8e1 | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/OrderSizingControls.tsx

## 2026-12-12 - Iteration 185, Advanced fee access (#89)

Each Advanced maker and taker rate now shows its explanation without a mouse. Each rate has a named group and its own description, including when Buy and Sell appear together.

**Red run.**

With .env.example, Trade.drafts.test.tsx at 7d7fd3b reported 2 failed and 80 passed. Neither rate had a named group. Chrome with .env.ipfs.example could not find visible help at 320px. At 73e72fd both browser tests failed, including the missing desktop rate description.

**Green run.**

All 1,980 focused draft, Advanced, sizing and copy tests passed. The full suite passed 6,983 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 42 hosted, 22 static-site and one maintenance case. Help fit at 320px at normal and double text size. The four descriptions had separate IDs at 1280 by 720.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove the group role or name | Maker group lookup |
| Drop the description ID or reference | Maker description |
| Restore a hover title | Visible maker label |
| Swap either explanation | Respective maker or taker guidance |
| Derive IDs from labels shared by Buy and Sell | Four distinct desktop descriptions |

**Pre-submission review.**

Reviewed the full diff against main 12d7a71, #89, #296 share warnings and #295 sizing controls. Traced both fee labels through Advanced Buy and Sell. Review identified the risk of repeated description IDs and added a failing desktop check before implementation. Rechecked wrapping, rate values, entered amounts and unchanged order handling. Estimates, balances and totals still use the plain figure component.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, actual zoom, mobile keyboards, app switching, reduced motion and performance budgets. Chrome used a local fixture. Next check Advanced draft and review value labels (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 7d7fd3b | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: 7d7fd3b | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/OrderSizingControls.tsx
- TDD-red: 73e72fd | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/OrderSizingControls.tsx

## 2026-12-12 - Iteration 184, Small share guidance (#56)

When a share is below the market minimum, Advanced explains how to correct the amount. The slider references the status message only while relevant. Clearing a manual edit or recovering lost prices no longer brings back a rejected choice.

**Red run.**

With .env.example, Trade.drafts.test.tsx at 397cfde reported 2 failed and 75 passed. The warning omitted a next step and stayed visible after loss of the book. At 5c90107 the same file reported 5 failed and 75 passed including missing status semantics and obsolete advice returning after a manual edit or price recovery.

**Green run.**

All 1,978 focused draft, Advanced, sizing and copy tests passed. The full suite passed 6,981 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 40 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Ten mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove the next step | Amount correction |
| Omit status role | Invalid share after zero |
| Remove the ID or the slider reference | Slider description |
| Keep the reference or warning on a valid choice | Preset correction |
| Warn at zero | Silent reset |
| Allow an empty pick without sizing data | Lost book |
| Keep obsolete choices | Price recovery |
| Forget choices only during an outage | Manual edit and clear |

**Pre-submission review.**

Reviewed the complete diff against main 4104efd, #56, #295 sizing access and #294 duration guidance. Followed slider input through the minimum check, preset correction, manual edits and market data loss. Review caught stale warnings after recovery and a missing status role. Added failing tests before implementation. Rechecked zero, valid selections, description cleanup and unchanged draft and placement calculations.

**Remaining work.**

Keep #56 open for the wider journey vocabulary and remedy audit and independent review. Tests used simulated funds and market data. Actual screen reader announcements still need device checks. Next check access to maker and taker explanations without hovering (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 397cfde | src/pages/Trade.drafts.test.tsx | src/copy/orderOptions.ts
- TDD-red: 397cfde | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: 5c90107 | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx

## 2026-12-12 - Iteration 183, Advanced sizing access (#89)

Advanced sizing presets form a named Share of funds group on each side. The four buttons and slider have keyboard focus rings and at least 44px touch targets.

**Red run.**

With .env.example, Trade.drafts.test.tsx at 96179b6 reported 1 failed and 73 passed. The share group was missing. Chrome with .env.ipfs.example measured 26px buttons and a 16px slider. At 2c77657 Vitest reported 2 failed and 73 passed including the missing slider focus style. Chrome failed both cases including zero grouped buttons on desktop.

**Green run.**

All 119 focused draft, Advanced and sizing tests passed. The full suite passed 6,976 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 40 hosted, 22 static-site and one maintenance case. The controls fit at 320px with normal and double text size. Buy and Sell each had four grouped presets at 1280 by 720 and one group remained at 1279px.

**Mutation probes.**

Seven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove the group role or its name | Keyboard preset selection |
| Drop button focus styling | Focus indicator on each choice |
| Drop slider focus styling | Tab from the last preset |
| Force all choices to 25% | Enter on 50% |
| Remove button or range minimum height | Phone touch bounds |

**Pre-submission review.**

Compared the full diff with main 6438244, #89, #294 duration guidance and #293 option access. Traced preset selection, Enter handling, Tab order, range changes and missing funds. Review added failing slider focus and desktop group tests before implementation. Rechecked exact quantities and confirmed that Enter on a preset only edits the amount even with review skipped. No calculation or placement code changed.

**Remaining work.**

Keep #89 open for full journeys, screen readers, physical devices, mobile keyboards, switching apps, actual zoom, reduced motion and phone performance budgets. Chrome used signed-out controls. Keyboard selection used simulated funds. Next check the small share remedy and stale warnings (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 96179b6 | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: 96179b6 | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/OrderSizingControls.tsx
- TDD-red: 2c77657 | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: 2c77657 | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/OrderSizingControls.tsx

## 2026-12-12 - Iteration 182, Order duration guidance (#56)

Advanced order review no longer shows "Expires Never" for orders that must trade immediately or cancel. Waiting orders still show the chosen deadline or Never. Time in force help explains expiry and how to enable Post only and expiry for a waiting order.

**Red run.**

With .env.example, Trade.drafts.test.tsx at 9cde5ee reported 5 failed and 66 passed. Time in force lacked expiry or remedy text and both immediate choices showed Never on review. At 9de512c the same 5 failed and 68 passed with checks for retained waiting deadlines and both immediate execution rules.

**Green run.**

All 1,972 focused draft, Advanced, option, review and copy tests passed after shortening a 17-word sentence. The full suite passed 6,974 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 38 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Ten mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove expiry or cancellation from waiting guidance | Chosen expiry description |
| Drop Good until cancelled, Post only or expiry from the remedy | Disabled option guidance |
| Remove remainder cancellation or all-or-none wording | Respective immediate execution rule |
| Show expiry for every limit order | Both immediate reviews |
| Hide Never or replace the chosen timestamp | Waiting reviews with and without a deadline |

**Pre-submission review.**

Checked the full diff against main 3ee33d7, #56, #293 option descriptions and #292 keyboard guidance. Traced selection through option resets, review capture and the review sheet. Added tests before implementation to protect waiting orders with and without an expiry and preserve the difference between immediate choices. Rechecked the final wording, shared terms and review conditions. Order submission, timestamps and outcome handling are unchanged.

**Remaining work.**

Keep #56 open for the broader journey vocabulary and remedy audit and independent review. Local tests used simulated account data. Next check Advanced sizing controls at narrow widths and large text (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 9cde5ee | src/pages/Trade.drafts.test.tsx | src/components/trading/AdvancedOrderReview.tsx
- TDD-red: 9cde5ee | src/pages/Trade.drafts.test.tsx | src/copy/orderOptions.ts
- TDD-red: 9de512c | src/pages/Trade.drafts.test.tsx | src/components/trading/AdvancedOrderReview.tsx
- TDD-red: 9de512c | src/pages/Trade.drafts.test.tsx | src/copy/orderOptions.ts

## 2026-12-12 - Iteration 181, Order option access (#89)

Advanced limit orders link each option to its current explanation. Buy and Sell use separate IDs. Time in force and expiry selectors fit narrow screens and wrap below their labels as needed. Both selectors and the Post only label provide at least 44px touch targets.

**Red run.**

With .env.example, Vitest Trade.drafts.test.tsx at d88c635 reported 2 failed and 64 passed for missing descriptions. Chrome with .env.ipfs.example measured 31px selectors and a 16px checkbox label. At 200% text a selector extended to 411px on a 320px screen. At a892116 both browser tests failed, including empty descriptions for both sides and expiry at 1280px.

**Green run.**

All 107 focused draft, Advanced and option tests passed. The full suite passed 6,967 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 38 hosted, 22 static-site and one maintenance case. Rechecked 320px at normal and double text size and separate forms at 1280 by 720.

**Mutation probes.**

Ten mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Omit the time in force reference | Changing time in force |
| Remove the Post only or expiry help ID | Active option descriptions |
| Keep either optional reference after reset | Disabled options |
| Share time in force ID | Independent Buy and Sell help |
| Remove selector height or checkbox label height | Phone touch bounds |
| Remove width cap | Large text overflow |
| Prevent wrapping | Caption position at double text size |

The initial bounds check missed the last mutation. At 8b84cb4 the new caption check failed with wrapping removed and passed after restoration.

**Pre-submission review.**

Compared the full diff against main 2ed8236, #89, #292 keyboard guidance and #291 book controls. Review added failing checks for duplicate descriptions across forms and removed expiry help. Rechecked selection changes, labels, disabled controls, independent IDs, long choices and restored probes. Order constraints and placement are unchanged.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, mobile keyboards, switching apps, actual zoom, reduced motion and phone performance budgets. Local Chrome used a fixture. Next check time in force wording with expiry and disabled options (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: d88c635 | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderOptions.tsx
- TDD-red: d88c635 | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/OrderOptions.tsx
- TDD-red: a892116 | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/OrderOptions.tsx

## 2026-12-12 - Iteration 180, Advanced shortcut guidance (#56)

Advanced keyboard help explains that Enter opens review by default and sends after checks when review is disabled. It follows Settings and storage changes, hides that shortcut on disconnect and explains price selection separately.

**Red run.**

With .env.example, Vitest Trade.drafts.test.tsx at 477c86f reported 3 failed and 59 passed. The old help said "Enter submits" for review, direct placement and focused book prices. At 0074913, 4 failed and 59 passed including same-tab changes and focus. At 383a3b6 one failed and 63 passed for disconnect and order wording. Chrome with .env.ipfs.example showed "Enter opens a review" while signed out.

**Green run.**

All 1,958 focused draft, Advanced, Settings and copy tests passed after simplifying the text to meet the reading and vocabulary checks. The full suite passed 6,965 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 36 hosted, 22 static-site and one maintenance case. Signed-out help fit at 320px and 200% text.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Read once per render without subscription | Settings change while typing |
| Freeze the initial value | Storage change after skipping |
| Remove connection check | Wallet disconnect |
| Reverse preference | Default review |
| Omit focus scope | Amount field |
| Restore unconditional submission wording | Default review |
| Promise review when skipped | Direct placement |
| Drop price instructions | Enter on focused ask |

**Pre-submission review.**

Checked the full diff against main aca82cc, #56, #291 keyboard access and #290 price notices. Followed Enter from the active side through the review preference, readiness checks and focused controls. Review caught a signed-out shortcut with no corresponding button. Added failing disconnect and browser tests before fixing it. Rechecked conditional help, copy checks and changes from another tab. No order handling changed.

**Remaining work.**

Keep #56 open for the wider vocabulary and remedy audit and independent review. The browser used a local market. Placement used test doubles. Next check Advanced order option touch targets and reflow (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 477c86f | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: 477c86f | src/pages/Trade.drafts.test.tsx | src/copy/terminal.ts
- TDD-red: 0074913 | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: 0074913 | src/pages/Trade.drafts.test.tsx | src/copy/terminal.ts
- TDD-red: 383a3b6 | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: 383a3b6 | src/pages/Trade.drafts.test.tsx | src/copy/terminal.ts
- TDD-red: 383a3b6 | e2e/tests/13-wallet-draft.spec.ts | src/pages/Trade.tsx

## 2026-12-12 - Iteration 179, Book row access (#89)

Advanced book prices and the tick selector have at least 44px touch targets. Keyboard focus stays visible. Long numbers wrap in separate columns. Each side scrolls from the best price while preserving the row order and exact selection.

**Red run.**

With .env.example, Vitest at 48d78b0 reported 4 failed and 45 passed. At 59199e3 Chrome with .env.example layout and .env.ipfs.example hosted measured 20px rows and a 17px selector at normal text size. Large numbers overflowed and keyboard focus lacked a ring. At 775296f the far ask was in view and the columns had no gap.

**Green run.**

All 136 focused tests passed. The full suite passed 6,957 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 89 layout, 35 hosted, 22 static-site and one maintenance case. At 320px with normal and 200% text the selector and both rows fit. Keyboard focus reached the far ask and returned to the best prices.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove either minimum dimension from grouping | Tick selector |
| Remove row height or keyboard ring | Bid or ask access |
| Drop number wrapping | Long value selection |
| Remove depth limit or reverse scroll origin | Best and far ask visibility |
| Remove column gap | Browser cell separation |

**Pre-submission review.**

Reviewed the full diff against main 36463bb, #89, #290 announcements and #289 price and amount access. Enlarging 24 rows risked moving the best prices out of reach. Added failing checks for the visible range and column separation before implementation. Rechecked ask and bid order, Tab navigation, exact numeric values and regrouping. The order submission path is unchanged.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, actual zoom, reduced motion, app switching and phone performance budgets. Chrome used a local market and a separate row fixture. Next check Advanced shortcut guidance (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 48d78b0 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 48d78b0 | src/components/trading/OrderbookSide.test.tsx | src/components/trading/OrderbookSide.tsx
- TDD-red: 59199e3 | e2e/tests/13-wallet-draft.spec.ts | src/pages/Trade.tsx
- TDD-red: 59199e3 | e2e/layout/book-access.spec.ts | src/components/trading/OrderbookSide.tsx
- TDD-red: 775296f | e2e/layout/book-access.spec.ts | src/components/trading/OrderbookSide.tsx

## 2026-12-12 - Iteration 178, Book price guidance (#56)

When selecting a book price changes Market to Limit, the live region names the active Buy or Sell form, exact price and quote coin. It says no order was placed. The notice clears on a draft edit, side change, another pick or review. Bid and ask actions now use shared copy and omit blank units.

**Red run.**

With .env.example, Vitest Trade.pro and copy at 29996e0 reported 3 failed and 1,875 passed. The notice omitted the side and the copy checks lacked book actions. At 60f3bc4 eight tests failed including stale notices, whitespace and missing price in clickToFill. At e874133 the amount edit also retained the old notice. During review the Trade.drafts test at 247b1c9 expected an empty live region but still found the notice without review cleanup.

**Green run.**

All 1,985 focused trade, draft, readiness, book and copy tests passed. The full suite passed 6,953 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 34 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Swap either book action or skip trimming | Quote unit handling |
| Drop missing price text | Unpriced row |
| Replace the price, omit the unit or invert the side | Exact Buy and Sell announcements |
| Remove the no-order notice or repeat it on Limit | Keyboard selection |
| Ignore draft changes or clear the amount | Edits and draft preservation |
| Ignore review | Explicit review and Back |

**Pre-submission review.**

Compared the full diff with main 3605ed3, #56, #289 field access and #288 price guidance. Traced keyboard and pointer picks, opposite book sides, precision beyond safe integers and repeated picks. Review identified stale notices on edits and the transition to review. Added failing checks and verified the final diff preserves side, amount and explicit confirmation through Back.

**Remaining work.**

Keep #56 open for the wider copy audit. Local tests verify live region text. Screen reader speech and live orders remain unverified. Next check touch targets and long values in Advanced book rows (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 29996e0 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 29996e0 | src/copy/copy.test.ts | src/copy/terminal.ts
- TDD-red: 60f3bc4 | src/lib/trading/clickToFill.test.ts | src/lib/trading/clickToFill.ts
- TDD-red: 60f3bc4 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: e874133 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 247b1c9 | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx

## 2026-12-12 - Iteration 177, Advanced field access (#89)

Clicking an Advanced price or amount label focuses its input. Each input identifies its own error across Buy and Sell. Correcting one entry removes its invalid state and error reference while leaving other errors available.

**Red run.**

With .env.example, Vitest Trade.pro.test.tsx at 338c58d reported 3 failed and 25 passed. Neither label focused its field and invalid entries lacked aria-invalid. At 197d4ef Chrome found inactive focus, missing error descriptions and no invalid state across the 1280px breakpoint. At 16c39a1 Vitest reported 5 failed and 24 passed including keyboard price selection and order type changes.

**Green run.**

All 115 focused Advanced, draft, readiness and amount tests passed. The full suite passed 6,940 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 34 hosted, 22 static-site and one maintenance case. At 1280 by 720 the Buy price and Sell amount had independent corrections. At 320 CSS pixels and 200% text the active amount and warning fit, and the other draft retained its error on return.

**Mutation probes.**

Eight mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove the label association or input ID | Visible label focus |
| Omit the invalid state or the error reference | Simultaneous price and amount errors |
| Keep the invalid state or error reference after correction | Keyboard selection of a book price |
| Break the warning ID | Switch order type |
| Share one warning ID | Independent descriptions |

**Pre-submission review.**

Compared the full diff with main 2107eb1, #89, #288 price guidance and #287 transfer labels. Traced the shared input through both sides of the order form, narrow and wide layouts, draft retention and order type switches. Review added failing checks for keyboard book selection and restored price errors before implementation. Rechecked final focus, unique references and removal of stale errors. Submission logic is unchanged.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, actual zoom, reduced motion, app switching and phone performance budgets. Chrome used a local market fixture. Next check Advanced order book announcements and shared wording (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 338c58d | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 197d4ef | e2e/tests/13-wallet-draft.spec.ts | src/pages/Trade.tsx
- TDD-red: 16c39a1 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx

## 2026-12-12 - Iteration 176, Amount and price guidance (#56)

Advanced limit orders name the price when the price needs correction. Amount and price messages show a decimal example. Minimum and balance errors include a next step, with separate advice for zero balances. Transfer, bridge and trading use shared wording covered by the automatic copy checks.

**Red run.**

With .env.example at 83dbde0, Vitest Trade.pro, amountInput and copy reported 5 failed and 1,873 passed. The deck was missing, the price warning named the amount, and amount errors lacked an example and a remedy. At ff578fb adding Bridge and edge cases gave 9 failed and 1,894 passed. The first implementation exposed a missing readCurrent in the book fixture and the zero message failed the reading check at 1.67 syllables per word. Corrected the fixture and simplified the sentence.

**Green run.**

All 2,046 focused copy, amount, trade, bridge, transfer and funding tests passed. The full suite passed 6,936 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 22 static-site and one maintenance case.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Use amount advice in the price field or helper | Limit price corrections |
| Misname the price in format or zero advice | Limit price corrections |
| Misname a zero amount | Switch to Market |
| Remove the example | Bridge correction |
| Drop the smaller amount remedy | Over balance |
| Treat zero as positive or drop the balance check | Empty balance |
| Drop the coin or next step | Minimum amount |
| Treat a lone dot as an error | Half typed amount |

**Pre-submission review.**

Compared the diff with main e61230a, #56, #287 transfer corrections and #286 error guidance. Traced price and amount through Advanced, bridge and wallet transfers. Review found that a smaller positive amount cannot help with zero funds. Added failing checks for this case, minimums, bridge correction and switching to Market. Rechecked the final diff for leading dots, incomplete typing, optional tickers, amount checks and unchanged submission rules.

**Remaining work.**

Keep #56 open for the wider copy audit. Local checks do not establish live order or bridge execution. Next check Advanced price and amount label and error access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 83dbde0 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 83dbde0 | src/copy/copy.test.ts | src/copy/amountInput.ts
- TDD-red: 83dbde0 | src/lib/amount/amountInput.test.ts | src/lib/amount/amountInput.ts
- TDD-red: ff578fb | src/pages/Bridge.test.tsx | src/lib/amount/amountInput.ts
- TDD-red: ff578fb | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: ff578fb | src/lib/amount/amountInput.test.ts | src/copy/amountInput.ts

## 2026-12-12 - Iteration 175, Transfer form access (#89)

The transfer amount has a label separate from Max. The field describes the available balance and current amount errors. Correcting the amount clears the invalid state. History, network transfer and device setup links have a minimum height of 44 CSS pixels.

**Red run.**

With .env.example, Vitest Transfer.gate.test.tsx at ab6eb8e reported 5 failed and 61 passed. The name included Max and the balance, invalid amounts lacked aria-invalid and two links lacked minimum heights. At ea97fab Chrome with .env.ipfs.example measured 15 pixel links and a History width near 40 pixels, and found no invalid state or correction description. At 58d1f23 Vitest reported 10 failed and 61 passed including precision, fee capacity and setup checks.

**Green run.**

All 169 focused transfer, recovery and funding tests passed. The full suite passed 6,919 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 22 static-site and one maintenance case. At 320 CSS pixels the amount, History and network link met 44 by 44 at 100% and 200% text. Correcting zero cleared the description and retained focus.

**Mutation probes.**

Twelve mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Break the label or balance reference | Independent amount name and balance |
| Drop invalid state or keep it after correction | Amount correction on both routes |
| Break the format or precision reference | Invalid entry and Max |
| Break capacity or balance limit references | Fee reserve and insufficient balance |
| Treat setup as an amount error | Missing device |
| Drop any of three minimum heights | Setup, History and network touch targets |

**Pre-submission review.**

Compared the full diff with main 6cefd23, #89, #285 saved send access and #286 transfer errors. Traced both routes, the shared transfer form, its account and asset checks and Max. Review identified separate format, precision, balance and fee limits and a device setup warning that must not mark the amount invalid. Added failing cases before implementation. Rechecked the final diff for correction, unchanged destinations and submission guards. Chrome used a local development account with external services blocked.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, actual zoom, reduced motion, app switching and phone performance budgets. Next check amount helper wording outside the shared copy checks (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: ab6eb8e | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: ea97fab | e2e/ipfs/local-backup.spec.ts | src/components/wallet/TransferForm.tsx
- TDD-red: 58d1f23 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx

## 2026-12-12 - Iteration 174, Transfer error guidance (#56)

Transfer notices and inline errors use the same known remedies. Raw wallet errors stay out of notifications. A failed read during confirmation offers the saved send retry and holds confirmation through the reread. The form keeps a live deposit minimum and treats exceptions after submission or broadcast as uncertain.

**Red run.**

With .env.example, Vitest Transfer.gate.test.tsx at b4ce255 reported 6 failed and 40 passed. The alert said to try again and the notification included private wallet text. At 7ebe36e 18 failed including late read, remedy and uncertain outcome checks. At 3756323 useWithdraw.test.tsx expected false and received undefined. At 9f5f001 three checks failed for cached reads, error message access and structured deposit minimums in useWithdraw, Transfer.gate and venueFunds. At bde4adf the form still showed generic advice instead of the exact minimum.

**Green run.**

All 348 focused transfer, recovery, funds, hook and service tests passed. The full suite passed 6,909 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 21 static-site and one maintenance case.

**Mutation probes.**

Sixteen mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop pending, changed or storage advice | Saved send alerts |
| Drop coin or lock remedy | Known send and add funds corrections |
| Leak error descriptions or accept arbitrary text | Private wallet and storage errors |
| Skip the late read hold or ignore failed retry | Confirmation after late read failure |
| Drop submission tracking or broadcast reference guard | Uncertain progress and reference retention |
| Report every retry as successful or omit cached refresh state | Saved request hook tests |
| Lose the minimum at source, in copy or on screen | Structured minimum and displayed amount |

**Pre-submission review.**

Compared the full diff with main d631d66, #56, #284 saved send warnings and #285 retry access. Traced both transfer hooks, wallet confirmation, the saved request journal and deposit recovery. Review found that a late read needed a working action, cached reads could leave confirmation enabled, and generic filtering could discard the live minimum. Added failing checks before each fix. Rechecked the final diff for private text, known errors, stale data and exceptions after submission.

**Remaining work.**

Keep #56 open for the wider copy audit. Local tests use simulated wallet and service results and do not establish release settlement. Next check transfer form touch targets (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: b4ce255 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 7ebe36e | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 3756323 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 3756323 | src/core/hooks/useWithdraw.test.tsx | src/core/hooks/useWithdraw.ts
- TDD-red: 9f5f001 | src/core/hooks/useWithdraw.test.tsx | src/core/hooks/useWithdraw.ts
- TDD-red: 9f5f001 | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useDeposit.ts
- TDD-red: 9f5f001 | src/core/hooks/venueFunds.test.tsx | src/lib/wallet/transferProgress.ts
- TDD-red: 9f5f001 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: bde4adf | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx

## 2026-12-12 - Iteration 173, Saved send access (#89)

The saved send retry describes the failed read. It keeps keyboard focus during a pending read and ignores repeated activation. On success, focus moves to the recovered records or the coin selector if there are none. Moving focus away cancels that handoff. The retry and saved History link have a minimum height of 44 CSS pixels.

**Red run.**

With .env.example, Vitest Transfer.gate.test.tsx at 6083b72 reported 3 failed and 34 passed for missing target sizes and focus. At 0f74731 Chrome with .env.ipfs.example measured 42 and 24 pixels, an empty description and inactive focus on both the region and link. At b812dc2 Vitest reported 6 failed and 34 passed including missing description and lost focus during delayed reads.

**Green run.**

All 137 focused transfer, recovery, progress and funding tests passed. The full suite passed 6,885 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 21 static-site and one maintenance case. At 320 CSS pixels both controls met 44 by 44 at 100% and 200% text. Enter recovered a local record and Tab reached History.

**Mutation probes.**

Ten mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove either minimum height | Retry and History touch targets |
| Omit the retry description | Failed read description |
| Drop focus tracking or region tab index | Keyboard recovery |
| Hide retry during a read or drop disabled state or click guard | Pending read |
| Ignore blur or break the coin selector ID | Intentional blur and empty recovery |

**Pre-submission review.**

Compared the diff with main f4f4c44, #89, #284 saved send guidance and #283 transfer result access. Traced both routes, local storage failure, the query retry and the withdrawal History link. Review identified the pending read, deliberate blur and empty result cases. Added failing tests before implementation. Rechecked the final diff for initial focus, repeated activation, a missing record and read-only recovery. Chrome used local development data with remote services blocked.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, actual zoom, reduced motion, app switching and phone performance budgets. Next check transfer errors for technical details and conflicting retry advice (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 6083b72 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 0f74731 | e2e/ipfs/local-backup.spec.ts | src/components/wallet/TransferForm.tsx
- TDD-red: b812dc2 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx

## 2026-12-12 - Iteration 172, Saved send guidance (#56)

Saved sends warn against sending the same coins again when the reply is unclear, missing from storage or affected by a change in another tab. A failed read names the button that reads the record again. An accepted request points to the wallet and to History for possible collection without promising arrival.

**Red run.**

With .env.example, Vitest Transfer.gate.test.tsx and destinationNames.test.ts at 06ab3dd reported 3 failed and 69 passed. Pending lacked a warning and received lacked History and collection guidance. At 682f1a3 the same run reported 7 failed and 68 passed including missing warnings for changed and unsaved records and missing retry instructions.

**Green run.**

All 2,059 focused transfer, copy and service tests passed. The full suite passed 6,879 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 20 static-site and one maintenance case.

**Mutation probes.**

Seven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove pending guidance | Restored send on entry |
| Omit collection | Received request versus arrival |
| Hardcode History | Renamed destination for accepted sends |
| Drop the retry name or duplicate warning | Failed recovery read |
| Drop guidance after a tab change or lost reply | Warnings against sending again |

**Pre-submission review.**

Compared the diff with main 5df94ef, #56 and the transfer result guidance in #282 and #283. Traced both send routes, matching pending requests, refusal, the storage journal and the History withdrawals link to collection. Found additional retry wording risks on read failure, failed reply storage and concurrent changes. Added failing tests before fixing those cases. Rechecked the final diff for uncertain outcomes, shared names and read-only recovery.

**Remaining work.**

Keep #56 open for the wider copy audit. Local tests do not establish live settlement or device qualification. Next check saved send access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 06ab3dd | src/pages/Transfer.gate.test.tsx | src/copy/sendToWallet.ts
- TDD-red: 06ab3dd | src/copy/destinationNames.test.ts | src/copy/sendToWallet.ts
- TDD-red: 682f1a3 | src/pages/Transfer.gate.test.tsx | src/copy/sendToWallet.ts
- TDD-red: 682f1a3 | src/copy/destinationNames.test.ts | src/copy/sendToWallet.ts

## 2026-12-12 - Iteration 171, Transfer result access (#89)

Transfer result buttons and destination links have a minimum height of 44 CSS pixels. The check action describes its current status, keeps focus while busy and ignores further activation during a read. When the focused action disappears, focus moves to the report or changed wallet guidance. The report includes the balance caveat in its accessible description.

**Red run.**

With .env.example, Vitest useDepositProgress.test.tsx at bb50dc7 failed on size, description and lost focus. With .env.ipfs.example, Chrome at 6cf76ec measured 42 pixel buttons and 24 pixel links, an empty retry description and inactive report focus. At 6aad384 both delayed reads lacked a focusable aria-disabled action.

**Green run.**

All 1,934 focused flow, hook, recovery and copy tests passed. The full suite passed 6,875 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 20 static-site and one maintenance case. At 320 CSS pixels five controls met the 44 by 44 minimum at 100% and 200% text. Keyboard retry focused the report and Tab reached Copy.

**Mutation probes.**

Thirteen mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop any of five minimum heights | Transfer result touch targets |
| Omit status description | Current retry guidance |
| Remove busy state or click guard | In-flight read and pending input |
| Break balance description or omit focus tracking | Keyboard report |
| Drop blur handling or focus an initial report | Intentional blur and initial render |
| Skip wallet change handling | Context remedy |

**Pre-submission review.**

Compared the full diff with main fdc9889, #89, #282 progress guidance and #281 warning focus. Traced retries through the real hook and the saved receipt, including an in-flight read, an automatic update and wallet changes. Added review cases for deliberate blur, initial reports, wallet changes and clicks during a pending update. Rechecked final focus behavior, destination routes, shared reference button and read-only retry.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, actual zoom, reduced motion, app switching and phone performance budgets. Local Chrome used a simulated health reply. Next check saved send guidance for uncertain replies and pending collection (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: bb50dc7 | src/core/hooks/useDepositProgress.test.tsx | src/components/wallet/TransferResult.tsx
- TDD-red: 6cf76ec | e2e/ipfs/local-backup.spec.ts | src/components/wallet/TransferResult.tsx
- TDD-red: 6aad384 | src/core/hooks/useDepositProgress.test.tsx | src/components/wallet/TransferResult.tsx

## 2026-12-12 - Iteration 170, Confirmed transfer guidance (#56)

After network confirmation, a waiting or unavailable exchange update points to History and warns against sending twice. An exchange that has caught up still cannot confirm the wallet balance from this report. The screen points to Funds for that check. When the wallet or network no longer matches, instructions replace the inactive retry button.

**Red run.**

With .env.example, Vitest AddFunds.flow.test.tsx at 4d476a4 lacked History or Funds in all three states. At 5b7a3e0 the hook and result tests exposed an inactive check and missing context guidance. The copy guard rejected the word original. At 2e000e3 the matching wallet tests failed before simpler wording. At f1ea74d Vitest and Chrome with .env.ipfs.example still saw the claim that this transfer was added.

**Green run.**

All 1,925 focused flow, hook, recovery and copy tests passed. The full suite passed 6,866 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 20 static-site and one maintenance case. The local saved receipt went from an offline lookup to a simulated exchange report by keyboard. The History and Funds links retained their hash routes.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop History for either pending state, omit repeat warning or remove Funds | Confirmed transfer guidance |
| Restore the credit claim or remove balance caveat | Applied transfer guidance |
| Ignore context in hook or view, revert missing context message or drop network guidance | Context mismatch |
| Treat a failed read as a context change | Retry after wallet return |

**Pre-submission review.**

Reviewed the full diff against main 621745d, #56, a504fe5 destination naming and 96d8507 refusal guidance. Traced network confirmation, wallet and gateway changes, read-only retry, restored receipts and both destination links. Review found that the health report checks a sequence number without binding a credit to the wallet. Added failing flow and browser tests and corrected the claim. Rechecked the final diff, retry after returning to the same wallet, no duplicate submission and separate network and exchange outcomes.

**Remaining work.**

Keep #56 open for the wider copy audit. Browser and hook fixtures do not establish a live wallet credit. Next check transfer result controls and focus during a keyboard retry (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 4d476a4 | src/pages/AddFunds.flow.test.tsx | src/copy/transferProgress.ts
- TDD-red: 5b7a3e0 | src/core/hooks/useDepositProgress.test.tsx | src/components/wallet/TransferResult.tsx
- TDD-red: 5b7a3e0 | src/core/hooks/useDepositProgress.test.tsx | src/core/hooks/useDepositProgress.ts
- TDD-red: 2e000e3 | src/core/hooks/useDepositProgress.test.tsx | src/copy/transferProgress.ts
- TDD-red: f1ea74d | src/pages/AddFunds.flow.test.tsx | src/copy/transferProgress.ts
- TDD-red: f1ea74d | e2e/ipfs/local-backup.spec.ts | src/copy/transferProgress.ts

## 2026-12-12 - Iteration 169, Transfer file warning focus (#89)

Transfer file save and download errors receive keyboard focus when the user stays on the action or the browser drops focus while saving. A late failure respects focus moved to another control. Repeated failures remain reachable and the warning adds no Tab stop.

**Red run.**

With .env.example, Vitest DepositRecoveryFile.test.tsx at 472f1f4 found the warning unfocused after save, preparation and browser handoff failures. With .env.ipfs.example at d22f745 Chrome reported inactive focus on the save warning after a simulated lock failure.

**Green run.**

All 1,923 focused recovery, transfer and copy tests passed. The full suite passed 6,858 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 20 static-site and one maintenance case. At 320 CSS pixels and 200% text the warning came into view. Two Shift+Tab steps reached Use, and Enter restored the pending reference.

**Mutation probes.**

Eleven mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove save trigger, warning ref or negative tab index | Failed keyboard save |
| Omit preparation or handoff trigger, export ref or active button check | Download failure |
| Skip changed record trigger or depend only on message text | Repeated stale export |
| Ignore focus moved to the disclosure | Late failure |
| Remove document body fallback | Disabled button focus loss |

**Pre-submission review.**

Compared the full diff with main 6fb8344, #89, #278 downloads, #279 cancellation and #280 private lock guidance. Traced failed saves, downloads, late results and keyboard retry. Added repeated same-message and dropped-focus coverage. At f6b3198 jsdom ignored blur on a disabled button, so 8f08837 removed a focused stand-in to reproduce body focus. Rechecked final focus conditions, unchanged public file checks, no extra Tab stop and successful retry.

**Remaining work.**

Keep #89 open for full journeys, screen readers, physical devices, app switching, actual zoom, reduced motion and phone performance budgets. Chrome used an offline fixture. Next check Funds and History guidance after confirmed transfers (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 472f1f4 | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: d22f745 | e2e/ipfs/local-backup.spec.ts | src/components/wallet/DepositRecoveryFile.tsx

## 2026-12-12 - Iteration 168, Transfer file error guidance (#56)

Transfer file imports show only messages appropriate to the read, preview or save step. Unknown failures no longer display browser lock keys or file details. If saving cannot be confirmed, the message asks the trader to check saved details before trying again.

**Red run.**

With .env.example, Vitest DepositRecoveryFile.test.tsx at 1cbf845 displayed a private filename, a save message during a read and raw lock information. At 0050e9e a message with extra private text was visible and an uncertain save was described as a definite failure. Chrome with .env.ipfs.example exposed the simulated private lock error and journal key in the Use action description.

**Green run.**

All 1,917 focused file, recovery, form and copy tests passed. The full suite passed 6,852 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 20 static-site and one maintenance case. The simulated lock failure left no journal. An explicit keyboard retry after restoring browser locks saved the reference with an unknown outcome and cleared the error.

**Mutation probes.**

Thirteen mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Show raw preview or restore error | Unexpected preview or restore failure |
| Drop early size handling | Oversized file |
| Match only the start of a message | Private suffix |
| Accept wallet or save error on initial read | Browser read stage |
| Drop preview remedies | Known preview guidance |
| Omit lock, blocked or preview remedies during restore | Known restore guidance |
| Show a rejected string | Non-error rejection |
| Claim definite failure or omit check before retry | Save confirmation |

**Pre-submission review.**

Reviewed the full diff against main c086e5e, #56, #279 import descriptions and #278 transfer download outcomes. Traced file size, preview validation, wallet and network changes, lock acquisition and journal readback. Added checks for early size errors, a wallet message at the wrong step, non-error rejections and an explicit browser retry. Rechecked exact message matching, preview retention, journal state and unchanged transfer submission behavior.

**Remaining work.**

Keep #56 open for the wider copy audit. The browser fixture used a local development wallet and simulated lock failure without live venue qualification. Next check keyboard focus after transfer file failures (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 1cbf845 | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: 0050e9e | src/components/wallet/DepositRecoveryFile.test.tsx | src/copy/depositRecovery.ts
- TDD-red: 0050e9e | e2e/ipfs/local-backup.spec.ts | src/components/wallet/DepositRecoveryFile.tsx

## 2026-12-12 - Iteration 167, Transfer file import access (#89)

Transfer file import now associates help and validation with the file picker. Review warnings and save errors describe the Use action. Cancel returns focus to the picker or the file disclosure if the picker is disabled. Both disclosures, the picker and both review actions have a 44 CSS pixel minimum height.

**Red run.**

With .env.example, Vitest DepositRecoveryFile.test.tsx at 65f2cc1 failed on sizing, focus and invalid state. Chrome with .env.ipfs.example at ffaf785 measured 20, 26, 40 and 42 pixel heights, an empty description and lost focus. At 7caba0f storage retry lacked error guidance and cancelling a read lost focus. At ca2d888 the disabled picker left focus behind and Chrome measured a 16 pixel details disclosure. The component size check also failed at b058a0b.

**Green run.**

All 1,895 focused helper, file, form and copy tests passed. The full suite passed 6,830 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 20 static-site and one maintenance case. At 320 CSS pixels all five controls measured at least 44 by 44. They fit at 200% text. Keyboard cancellation returned focus without saving the fixture.

**Mutation probes.**

Fifteen mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove any of five size minima, break help, privacy, review or pause link | Transfer controls and instructions |
| Mark a save failure invalid or detach the retry message | Storage retry |
| Break error ID | Rejected file correction |
| Skip picker focus | Keyboard cancellation |
| Omit disabled fallback | Refresh during review |
| Allow late read after cancel | Cancelled file read |

**Pre-submission review.**

Compared the full diff with main 84cb628, #89, #272 removal file focus and #278 transfer downloads. Traced selection, correction, cancellation during a read and storage retry. Review found a small nested disclosure and a disabled focus destination. Added failing tests before fixing both. Rechecked the final diff, enlarged text, stale read suppression, separate error descriptions and absence of a journal write on cancel.

**Remaining work.**

Keep #89 open for full keyboard journeys, physical devices, screen readers, app switching, actual zoom, reduced motion and phone performance budgets. Offline Chrome used a local file fixture. Next review transfer file errors for private details and actionable guidance (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 65f2cc1 | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: ffaf785 | e2e/ipfs/local-backup.spec.ts | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: 7caba0f | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: ca2d888 | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: ca2d888 | e2e/ipfs/local-backup.spec.ts | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: b058a0b | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx

## 2026-12-12 - Iteration 166, Transfer download guidance (#56)

The transfer download action names the file, explains what it contains and points to browser downloads. A missing or changed record stops export and asks the trader to reload and check the saved transfer. An error during browser handoff leaves the download outcome uncertain. Download notices clear when the displayed public details change.

**Red run.**

With .env.example, Vitest DepositRecoveryFile.test.tsx at 04dc57b received Save transfer file and the same failure notice for missing records and browser errors. At 28413ee four same-hash changes reached FileSaver, the helper returned undefined or leaked an exception, and Chrome with .env.ipfs.example found no download guidance in the accessible description. At e61bac2 the previous download status stayed visible for a changed amount.

**Green run.**

All 1,890 focused file, recovery, transfer and copy tests passed. The full suite passed 6,825 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 19 static-site and one maintenance case. At 320 CSS pixels and 200% text Chrome downloaded by keyboard, verified the filename and full JSON and confirmed the pending journal was unchanged.

**Mutation probes.**

Thirteen mutations failed tests and were restored before the final suite.

| Change | Failing check |
| --- | --- |
| Revert action, claim success, break privacy link or return unknown on success | Named transfer download |
| Remove retry guidance, report a request on exception, swap error stages or retain old notice | Uncertain browser result |
| Omit reload remedy | Missing transfer |
| Change filename | Public reference |
| Skip public comparison | Changed transfer details |
| Omit amount dependency or reset on outcome | Feedback across updates |

**Pre-submission review.**

Reviewed the full diff against main 88a3587, #56, #274 removal downloads and #277 offline transfers. Traced both saved transfer states, public encoding, browser exceptions and retry. Review found a stale notice after a same-hash refresh. Added a failing rerender test and reset feedback on public detail changes. Rechecked the final diff, including progress exclusion, no private error text, keyboard feedback and journal preservation.

**Remaining work.**

Keep #56 open for the wider language audit. A download event cannot prove the file was kept. Chrome used a local fixture without a live venue. Next check transfer file import by keyboard and touch (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 04dc57b | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: 04dc57b | src/components/wallet/DepositRecoveryFile.test.tsx | src/copy/depositRecovery.ts
- TDD-red: 28413ee | src/lib/wallet/depositRecoveryIO.test.ts | src/lib/wallet/depositRecoveryIO.ts
- TDD-red: 28413ee | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: 28413ee | e2e/ipfs/local-backup.spec.ts | src/components/wallet/DepositRecoveryFile.tsx
- TDD-red: e61bac2 | src/components/wallet/DepositRecoveryFile.test.tsx | src/components/wallet/DepositRecoveryFile.tsx

## 2026-12-12 - Iteration 165, Saved transfer node access (#89)

Saved transfers now use the same accessible node controls as key removals. Both retain their own trust guidance, validation and lookup. The check action describes the limits of the lookup. Invalid links receive focus after the error appears. Each control has a 44 CSS pixel minimum height.

**Red run.**

With .env.example, Vitest Transfer.recovery.test.tsx at b711740 failed on size, missing description and focus. Chrome with .env.ipfs.example at a5a7097 measured 20 and 42 pixel targets, an empty description and lost focus. At 8f5e3bf the two-panel removal test passed before extraction while the three transfer tests remained red. The transfer failures drove extraction from RemovalNodeChoice. Its own behavior was already green and stayed unchanged.

**Green run.**

All 111 focused helper, hook and form tests passed. The final full suite passed 6,815 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 19 static-site and one maintenance case. At 320 CSS pixels, all three transfer controls measured at least 44 by 44. The controls and error fit at 200% text. The offline journal remained unchanged.

**Mutation probes.**

Thirteen mutations failed tests and were restored before the final suite.

| Change | Failing check |
| --- | --- |
| Remove disclosure, field or button minimum individually | Transfer touch targets |
| Break trust, verification warning or scope ID individually | Description before connecting |
| Omit focus, delay invalid state or keep error on edit | Repeated keyboard correction |
| Duplicate panel IDs | Two removal panels |
| Disconnect transfer or removal lookup | Explicit check after default failure or chosen node failure |
| Substitute a different hash | Corrected link for the same saved transfer |

**Pre-submission review.**

Compared the full diff with main 45b042a, #89, #275 removal access and #276 link guidance. Traced both forms, repeated invalid submission, privacy, busy state, normalized links and separate error handling. Added the enlarged text check during review. The first guard run could not reach the new form from page tests within two imports. Added a direct hook and form test for keyboard correction and the exact saved hash, then reran the checks. The sprint evidence check also required a row for the source of the extraction. Added it against the driving transfer failure. No guard exclusions.

**Remaining work.**

Keep #89 open for physical devices, screen readers, full keyboard journeys, app switching, actual zoom, reduced motion and phone performance budgets. Local fixtures do not qualify a live venue. Next check transfer file download outcomes (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: b711740 | src/pages/Transfer.recovery.test.tsx | src/components/wallet/DepositNodeChoice.tsx
- TDD-red: b711740 | src/pages/Transfer.recovery.test.tsx | src/components/account/RemovalNodeChoice.tsx
- TDD-red: b711740 | src/pages/Transfer.recovery.test.tsx | src/components/common/RecoveryNodeChoice.tsx
- TDD-red: a5a7097 | e2e/ipfs/local-backup.spec.ts | src/components/common/RecoveryNodeChoice.tsx

## 2026-12-12 - Iteration 164, Recovery link guidance (#56)

Saved transfers and key removals now give the same instructions for correcting a node link. The message shows the required prefix, site name or address, length limit and characters or credentials to leave out. It never repeats the entered link. Both copy decks use one fewer string with allowed jargon.

**Red run.**

With .env.example, Vitest at eda97b6 failed both node helper tests on missing username guidance. At c4cf682 both forms lacked the backslash and # remedy and neither wrapper explained the 2,048 character boundary. The first draft tripped copy checks on sign and node. Reworded it and lowered both jargon limits. At e6f6227 both helper tests failed because the draft implied that only a site name was valid.

**Green run.**

All 1,927 focused helper, form and copy tests passed. The full suite passed 6,810 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 18 static-site and one maintenance case. The form tests checked accessible descriptions and no connection for invalid input.

**Mutation probes.**

Ten mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Change prefix, omit address, reverse space rule, omit username or password | Rejected link guidance |
| Change maximum to 2,049 | Full link limit |
| Remove backslashes | Transfer after default node fails |
| Replace # with fragments | Removal keyboard correction |
| Disconnect either copy deck | Its rejected link guidance |

**Pre-submission review.**

Compared the full diff with main 494c4bc, #56, the shared validator from 51034ab and #275 keyboard error handling. Traced both forms through their wrappers and privacy notices. Review found that a numeric host works despite the draft asking for a name. Added a failing correction test plus a numeric host case and fixed the wording. Rechecked the final diff, length boundary, credential redaction and copy limits. Link parsing, network requests and saved outcomes are unchanged.

**Remaining work.**

Keep #56 open for the broader copy audit. These checks used local fixtures without live venue qualification. Next check alternate node selection by touch and keyboard on saved transfers (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: eda97b6 | src/lib/account/removalNode.test.ts | src/copy/deviceRemoval.ts
- TDD-red: eda97b6 | src/lib/wallet/depositNode.test.ts | src/copy/depositRecovery.ts
- TDD-red: eda97b6 | src/lib/account/removalNode.test.ts | src/copy/recoveryNode.ts
- TDD-red: c4cf682 | src/pages/Transfer.recovery.test.tsx | src/copy/recoveryNode.ts
- TDD-red: c4cf682 | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/copy/recoveryNode.ts
- TDD-red: e6f6227 | src/lib/wallet/depositNode.test.ts | src/copy/recoveryNode.ts

## 2026-12-12 - Iteration 163, Recovery node access (#89)

The saved key removal screen gives the alternate node disclosure, field and action at least 44 CSS pixels of height. The check button describes trust, the limits of network verification and the scope of this lookup. Invalid submissions publish the error before returning focus to the link. Editing clears the error and keeps privacy guidance.

**Red run.**

With .env.example, Vitest useDeviceRemovalRecovery.test.tsx at 51f7fbf failed on size, missing description and focus. The first Chrome fixture at ae28ceb tabbed during the automatic restore lookup while the field was disabled. At 837807c, reopening the pending request offline with .env.ipfs.example exposed 20 and 42 pixel targets, an empty description and lost focus. At 9220d5e the first focus event still saw aria-invalid=false.

**Green run.**

All 47 recovery tests passed. The full suite passed 6,804 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 18 static-site and one maintenance case. At 320 CSS pixels the restored request stayed pending after keyboard correction. All three controls fit and measured at least 44 by 44 CSS pixels.

**Mutation probes.**

Nine mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove disclosure, field or button minimum individually | Touch targets |
| Break trust, verification warning or scope ID individually | Accessible check description |
| Omit focus return | Invalid link submission |
| Delay invalid state until after focus | First and repeated errors |
| Keep error on edit | Privacy description after correction |

**Pre-submission review.**

Compared the full diff with main 27ed6f7, #89, 1280807 alternate node selection, 5d93730 privacy guidance and #274 file export. Traced the offline restore, reload, keyboard navigation and invalid submission. Review caught the first focus event arriving before the error was available. Added a failing focus listener test, then committed the error synchronously. Rechecked the final diff, repeated submission, input editing, busy controls, privacy and no node calls on invalid input.

**Remaining work.**

Keep #89 open for full journeys, physical devices, screen readers, mobile keyboard and app switching, actual zoom, reduced motion and phone performance budgets. Offline Chrome used development data without live venue qualification. Next clarify invalid node link instructions for both recovery forms (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 51f7fbf | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/components/account/RemovalNodeChoice.tsx
- TDD-red: 837807c | e2e/ipfs/local-backup.spec.ts | src/components/account/RemovalNodeChoice.tsx
- TDD-red: 9220d5e | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/components/account/RemovalNodeChoice.tsx

## 2026-12-12 - Iteration 162, Recovery download guidance (#56)

The download action names the request file and directs the trader to check downloads. A missing or changed request stops export and asks the user to reload and check the saved request. Browser errors keep the outcome uncertain and private. The public details must still match the displayed request when download begins.

**Red run.**

Vitest with .env.example on RemovalRecoveryFile.test.tsx at c32c1b0 received Save request file and the same claim that the download did not start for two different errors. At e64daa0 the malformed export also got that message and the success notice claimed File download started. Chrome with .env.ipfs.example initially compared two SS58 formats. After correcting the expected format at 7687faa, the downloaded contents matched but the accessible description lacked check downloads guidance. At d383b8d three changed records reached saveAs despite differing public details.

**Green run.**

All 2,005 focused file, recovery, page and copy checks passed. The full suite passed 6,800 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 18 static-site and one maintenance case. At 320 CSS pixels Chrome restored a public fixture offline, downloaded it by keyboard, checked the filename and full JSON and left the removal pending.

**Mutation probes.**

All 11 mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Revert action, claim file saved or return unknown on success | Named file and check downloads |
| Remove retry guidance, report a request on exception or swap error stages | Browser handoff error |
| Remove reload remedy or omit warning | Missing saved request |
| Alter the filename | Public fields download |
| Skip snapshot comparison | Changed request with unchanged hash |
| Leave the earlier notice visible | Invalid export clears feedback |

**Pre-submission review.**

Reviewed the full diff against main b40330c, #56, #269 private lookup errors and #272 recovery focus. Traced the saved request, public encoding, browser handoff and retry. A hash alone did not detect changed key, starting block or creation time. Added failing cases and compared the canonical public record before handoff. Rechecked the final diff, progress exclusion, warning focus, stale feedback and SS58 normalization.

**Remaining work.**

Keep #56 open for the wider language audit. A browser download event cannot prove the user kept a file. Chrome used a local development fixture without a live venue or signing. Next check keyboard and touch access for choosing another recovery node (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: c32c1b0 | src/components/account/RemovalRecoveryFile.test.tsx | src/components/account/RemovalRecoveryFile.tsx
- TDD-red: c32c1b0 | src/components/account/RemovalRecoveryFile.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: c32c1b0 | src/components/account/RemovalRecoveryFile.test.tsx | src/lib/account/removalRecoveryIO.ts
- TDD-red: e64daa0 | src/components/account/RemovalRecoveryFile.test.tsx | src/components/account/RemovalRecoveryFile.tsx
- TDD-red: 7687faa | e2e/ipfs/local-backup.spec.ts | src/copy/deviceRemoval.ts
- TDD-red: d383b8d | src/components/account/RemovalRecoveryFile.test.tsx | src/components/account/RemovalRecoveryFile.tsx

## 2026-12-12 - Iteration 161, Recovery file access (#89)

The recovery file picker describes public file contents, and the review action explains what importing will do. Cancelling returns focus to the picker. File, storage and download feedback is linked to the relevant control. A warning clears when its request disappears. Controls have a minimum height of 44 CSS pixels.

**Red run.**

Vitest with .env.example on RemovalRecoveryFile.test.tsx at 5290865 reported five failures for descriptions, focus, invalid state and touch height. At 06859fe Chrome with .env.ipfs.example on local-backup measured heights of 20, 26, 40 and 42 px at 320 CSS pixels. The review description was empty and the picker inactive after cancellation. At 3d3a630 eight tests failed, including storage, download and cross-tab checks. Review case 9eb192e lost disclosure focus on a delayed failure.

**Green run.**

All 165 focused account, recovery and file checks passed. The full suite passed 6,792 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 18 static-site and one maintenance case. At 320 CSS pixels all four import controls fit and measured at least 44 by 44. Keyboard cancellation returned focus to the picker.

**Mutation probes.**

All 18 mutations failed tests and were restored before the full suite.

| Change | Failing check |
| --- | --- |
| Omit help, privacy, review or blocking guidance | Picker and review descriptions |
| Skip focus return | Keyboard cancellation |
| Drop invalid state or error link | Invalid file warning |
| Remove minimum height from disclosure, picker, import or cancel | Import controls |
| Remove save height or failed download link | Failed download |
| Omit download status or repeated warning focus | Repeated download and retry |
| Skip storage warning focus | Storage error |
| Force focus after moving away | Delayed storage error |
| Keep obsolete download warning | Request cleared in another tab |

**Pre-submission review.**

Reviewed the diff against main 7e7af3f, #89, #268 status focus and #269 file guidance. Traced file selection, preview, keyboard cancellation, storage, download retry and cross-tab removal. Found obsolete download warnings could reach the picker and delayed storage errors could move focus from another control. Added failing tests before clearing feedback on request changes and limiting focus moves. Rechecked the final diff and narrow browser flow.

**Remaining work.**

Keep #89 open. Local Chrome previewed a development fixture without submitting a request. Physical devices, screen readers, zoom, app switching and performance budgets remain unverified. Next review recovery file download wording and uncertain results (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 5290865 | src/components/account/RemovalRecoveryFile.test.tsx | src/components/account/RemovalRecoveryFile.tsx
- TDD-red: 06859fe | e2e/ipfs/local-backup.spec.ts | src/components/account/RemovalRecoveryFile.tsx
- TDD-red: 3d3a630 | src/components/account/RemovalRecoveryFile.test.tsx | src/components/account/RemovalRecoveryFile.tsx
- TDD-red: 9eb192e | src/components/account/RemovalRecoveryFile.test.tsx | src/components/account/RemovalRecoveryFile.tsx

## 2026-12-12 - Iteration 160, Saved removal lookup guidance (#56)

Saved removal checks use checked guidance for history, receipt, network and timeout errors. Unknown errors keep the result pending and direct users to check their connection or chosen node. File preview and save failures give separate instructions. A node cleanup failure no longer hides a receipt mismatch.

**Red run.**

Vitest with .env.example on useDeviceRemovalRecovery.test.tsx at 70b64a3 showed private endpoint details, history text, a false confirmation and a private node path. At 7afb27c nine cases failed across the recovery hook and imported file flow. At 5059c68 eleven failed, including unexpected reader and storage replies. Review cases at eb29b56 received only the cleanup warning and showed a file size instruction during storage.

**Green run.**

All 93 focused controller, recovery and file checks passed. The full suite passed 6,783 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome regression checks passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

All 15 mutations failed tests and were restored before final checks.

| Change | Failing check |
| --- | --- |
| Return raw errors or omit history wording check | Unknown lookup errors |
| Ignore chosen node | Private node path |
| Drop history kind or reason, receipt kind or identity remedy | Lookup kind, reason and wording |
| Accept timeout from other sources | Chosen node timeout signal |
| Discard controller guidance | Stale restored observation |
| Hide mismatch during cleanup | Combined receipt and cleanup failure |
| Forward raw preview or storage replies | Reader diagnostics and unexpected storage |
| Drop file stage, conflict or reason checks | File errors in their original stage |

**Pre-submission review.**

Reviewed the full diff against main 65906c3, #56, #267 request errors and #268 status descriptions. Traced file import, saved status retry, default and chosen node checks and cleanup. Found the cleanup warning could hide a receipt mismatch and file guidance could cross stages. Added failing tests before fixing both. Rechecked request identity, the pending record, retry descriptions and no automatic fallback to another node.

**Remaining work.**

Keep #56 open for the wider copy audit. Tests simulated chain reads and storage. No live wallet or venue was used. Next check recovery file keyboard and touch access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 70b64a3 | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/core/hooks/useDeviceRemovalRecovery.ts
- TDD-red: 7afb27c | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/lib/account/deviceRemoval.ts
- TDD-red: 5059c68 | src/components/account/RemovalRecoveryFile.test.tsx | src/components/account/RemovalRecoveryFile.tsx
- TDD-red: eb29b56 | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/core/hooks/useDeviceRemovalRecovery.ts
- TDD-red: eb29b56 | src/lib/account/deviceRemoval.test.ts | src/lib/account/deviceRemoval.ts

## 2026-12-12 - Iteration 159, Saved removal status access (#89)

Saved key removal checks describe the current outcome, target key and retry warning. Failed checks focus the warning if the user has stayed on the action or lost focus. Network details, status, stop and storage retry controls have a minimum height of 44 CSS pixels. Errors and chosen node labels now follow the saved request hash within the wallet.

**Red run.**

Vitest with .env.example on useDeviceRemovalRecovery.test.tsx at acc2d9a reported three failures for missing descriptions, touch height and warning focus. At b8aeb7c seven tests failed, including stale errors after replacing a request and missing storage retry and stop targets. At 36f18c0 a previous node label remained on the replacement. At 49aff3f a later node failure unexpectedly took focus after a successful check.

**Green run.**

All 139 focused account, recovery and file checks passed. The full suite passed 6,764 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome regression checks passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

All 13 mutations failed tests and were restored before final checks.

| Change | Failing check |
| --- | --- |
| Remove outcome or target link | Status and target key |
| Remove details or action minimum height | Network details and status action |
| Drop storage retry height or description | Storage retry |
| Drop stop height in both states | Delayed lookup and storage refresh |
| Skip warning focus or retry link | Failed keyboard lookup |
| Ignore the current focus | Delayed lookup |
| Retain the trigger after success | Unrelated node failure |
| Match errors or node labels by wallet alone | Replacement request and previous node |

**Pre-submission review.**

Reviewed the diff against main 5093992, #89, #266 keyboard review and #267 request feedback. Checked stop, storage refresh, replacement requests, retries and node selection. Found a stale error and host could follow a different request under the same wallet. Also found a successful check left a focus target for later node failures. Added failing tests before matching request hashes and clearing that target. Rechecked the final diff, immediate retry and delayed failures while reading details.

**Remaining work.**

Keep #89 open. Tests use real hooks with simulated storage and network data. Chrome regression runs do not measure these specific controls on physical devices. Screen readers, zoom, app switching and performance budgets remain unverified. Next check saved removal lookup errors for private details (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: acc2d9a | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/components/account/DeviceRemovalStatus.tsx
- TDD-red: b8aeb7c | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/components/account/DeviceRemovalStatus.tsx
- TDD-red: b8aeb7c | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/core/hooks/useDeviceRemovalRecovery.ts
- TDD-red: 36f18c0 | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/core/hooks/useDeviceRemovalRecovery.ts
- TDD-red: 49aff3f | src/core/hooks/useDeviceRemovalRecovery.test.tsx | src/components/account/DeviceRemovalStatus.tsx

## 2026-12-12 - Iteration 158, Exchange removal feedback (#56)

Exchange key removal now gives a fee lookup remedy for unfamiliar estimate errors and asks traders to check status when a request outcome is unknown. Known fee, wallet and controller refusals retain their own guidance. The confirmation field shares the checked wording with the visible warning.

**Red run.**

Vitest with .env.example on TradingAccounts.test.tsx at c41ad62 showed internal fee detail, private wallet detail and a generic saved status message in four failing cases. At 46ef779 nine cases failed across the page and deviceRemoval.test.ts, including lookalike delivery claims and the missing controller helper. At 7a56ead a network error reproduced a wallet instruction and a changed error message exposed a private diagnostic.

**Green run.**

All 1,988 focused page, controller, fee, recovery and copy checks passed. The full suite passed 6,755 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome regression checks passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

All 11 mutations failed tests and were restored before final checks.

| Change | Failing check |
| --- | --- |
| Forward raw request errors or replace unknown status with generic failure | Unfamiliar request outcome |
| Hide a checked fee mismatch | Checked fee mismatch |
| Return raw estimate errors | Unfamiliar fee details |
| Read mutable diagnostics or drop the controller error class | Local preparation refusal |
| Accept network wallet lookalikes or lose the missing selection remedy | Checked remedies and untrusted claims |
| Drop fee kind, reason or copy checks | Checked remedies and untrusted claims |

**Pre-submission review.**

Reviewed the full diff against main b47de4a, #56, #265 local feedback and #266 accessible fee descriptions. Traced fee lookup, wallet selection, preparation, saved attempts and send uncertainty. Review found network text could resemble the wallet instruction and mutable controller messages could contain diagnostics. Added failing tests, preserved the original controller remedy separately and narrowed the plain Error case to the wallet hook message. Rechecked the final diff, retry focus and local removal.

**Remaining work.**

Keep #56 open for the wider copy audit. The missing selection hook still uses a plain Error with the exact checked wallet wording. Fee and signing checks used simulated providers. No live transaction was submitted. Next check saved removal status access (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: c41ad62 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 46ef779 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 46ef779 | src/lib/account/deviceRemoval.test.ts | src/lib/account/deviceRemoval.ts
- TDD-red: 7a56ead | src/lib/account/deviceRemoval.test.ts | src/lib/account/deviceRemoval.ts
- TDD-red: 7a56ead | src/pages/TradingAccounts.test.tsx | src/lib/account/deviceRemoval.ts

## 2026-12-12 - Iteration 157, Exchange removal fee review access (#89)

Opening exchange key removal focuses the review before typing. The confirmation field describes the consequences, waiting orders and current fee or warning. A rejected submission focuses its warning. Cancellation returns to the opener or to the key name if the opener became disabled. The review controls have a minimum height of 44 CSS pixels.

**Red run.**

Vitest with .env.example on TradingAccounts.test.tsx at f4bdba3 reported four failures for opening and return focus, a missing accessible description and missing minimum height. At 3d682fe two more failures showed an unfocused refusal and no loading description. The c669fd7 review case failed to focus the key name after a pending request disabled the opener.

**Green run.**

All 79 account page tests passed. The full suite passed 6,740 tests in 291 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome regression checks passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each of the 15 mutations failed tests and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Skip review focus or omit expanded state | Focus before typing |
| Skip return focus | Cancellation without submitting |
| Skip fallback focus or drop blocked description | Pending request disables opener |
| Omit consequence, orders warning or current estimate | Confirmation and estimate |
| Drop loading or lookup failure description | Loading and failed estimates |
| Omit expiry link | Clock change expires review |
| Skip warning focus or omit refusal link | Stale fee and retry |
| Remove refresh or opener minimum height | Touch targets |

**Pre-submission review.**

Reviewed the full diff against main a125725, #89, local focus in #264 and fresh confirmation in #265. Traced opening, background fee changes, rejection, refresh, cancellation and local removal. A pending request can disable the opener during review. Added the failing case before returning focus to that key name. Rechecked the final diff, fee freshness, wallet changes and disabled actions.

**Remaining work.**

Keep #89 open. Component tests use simulated fee and wallet providers and check classes. Chrome regression coverage does not measure the linked exchange controls. Physical devices, screen readers, zoom, app switching and performance budgets remain unverified. Next check exchange removal refusal wording (#56). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: f4bdba3 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 3d682fe | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: c669fd7 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx

## 2026-12-12 - Iteration 156, Local key removal feedback (#56)

The browser now names the key during removal and reports success once. If the provider throws, the page keeps technical details private, explains that the outcome is unknown and asks the user to reload and check the keys. A failed attempt clears the typed confirmation. A missing tool still has its own guidance.

**Red run.**

With .env.example, vitest on TradingAccounts.test.tsx at 68d13a6 exposed private storage detail and gave a generic saved status instruction for a non-Error. At 8881335 the page showed a chain prompt and a vague success message, and localRemoval.test.tsx received an extra provider alert. Review test e54f691 expected an empty field and received REMOVE twice. Moved the focus assertion before the second click at f9c4086 because a pointer interaction changes focus.

**Green run.**

All 1,905 focused page, provider and copy tests passed. The initial concurrent run hit a five-second timeout in serviceRpc.test.ts. Both RPC tests passed alone and the unchanged full suite passed 6,733 tests in 291 files on rerun. App and browser TypeScript, guards and build passed with the existing chunk warning. Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

All seven changes failed tests and were restored before verification.

| Change | Failing check |
| --- | --- |
| Forward the original error, use generic failure text or remove the reload instruction | Private local removal failures |
| Keep typed confirmation | Private local removal failures, fresh confirmation |
| Restore chain progress or remove the key from the success notice | Local progress and one success |
| Restore the second provider notice | Provider leaves feedback to the page |

**Pre-submission review.**

Reviewed the full diff against main e21c46f, #56, #262 export errors and #264 warning focus. Traced the local store, selection reset and session cleanup through the provider. Found the duplicate provider alert, chain wording during local removal and a confirmation still valid after failure. Added failing tests before each correction. Rechecked missing tools, retries, focus, copy checks and separation from exchange fee review.

**Remaining work.**

Keep #56 open for the wider language audit. Provider tests use a simulated store. Chrome checked cancellation with a development key. No live key was removed. Next check keyboard and touch access to the exchange removal fee review (#89). Used tracked UX learnings because the maintained Mitrio file was absent. Obtain its latest copy before release.

- TDD-red: 68d13a6 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 68d13a6 | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: 8881335 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 8881335 | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: 8881335 | src/core/providers/user/connectWalletProvider/localRemoval.test.tsx | src/core/providers/user/connectWalletProvider/index.tsx
- TDD-red: e54f691 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx

## 2026-12-12 - Iteration 155, Local key removal access (#89)

Opening local key removal focuses the confirmation field and describes the backup requirement. Only the active trading key warns of disconnection. Each key exposes its expanded state. Cancellation returns focus to its opener and failure focuses the warning. Controls have a minimum height of 44 CSS pixels.

**Red run.**

Vitest with .env.example on TradingAccounts.test.tsx at 2b900ed produced four failures. Opening, cancelling and failure missed focus and the controls lacked the minimum height. Chrome with .env.ipfs.example on local-backup at c250870 reported inactive focus, an empty description and a 37.5 px control. Review test b02f222 expected aria-expanded=true and received null.

**Green run.**

All 69 account page tests passed. Full suite passed 6,727 tests in 290 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case. At 320 CSS pixels the four controls fit and measured at least 44 by 44.

**Mutation probes.**

Each mutation failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Skip input focus, drop the backup description or omit the session warning | Confirmation field and consequences |
| Skip focus return | Keyboard cancellation |
| Remove minimum height from the opener or the panel controls | Touch targets |
| Skip error focus | Unavailable tool warning |
| Mark every key expanded | Only the open key |

**Pre-submission review.**

Reviewed the diff against main 50c2e7f, #89, the #261 backup opener and #262 retry flow. Checked selected and unselected keys, keyboard cancellation after typing REMOVE, and separation from exchange removal and its fee checks. Review found missing expanded state for multiple keys. Added the failing two-key case before fixing it. TypeScript caught a read-only opener ref. Corrected its nullable type and rechecked the final diff.

**Remaining work.**

Keep #89 open. Chrome cancelled removal of a restored development key and checked it remained after reload. Physical screen readers, phones, zoom, app switching and performance budgets remain unverified. Local removal still exposes provider error text. Next address this in #56. Used tracked UX learnings because the maintained Mitrio file was absent. Obtain the latest copy before release.

- TDD-red: 2b900ed | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: c250870 | e2e/ipfs/local-backup.spec.ts | src/pages/TradingAccounts.tsx
- TDD-red: b02f222 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx

## 2026-12-11 - Iteration 154, Backup export guidance (#56)

Setup and the device page use the same download action. The new file password is distinct from the key unlock password. Known unlock errors focus the correct field. Unknown errors stay private and direct the user to check downloads. Missing keys have recovery guidance.

**Red run.**

With .env.example ran vitest on TradingAccounts.test.tsx at b0f7493. Three cases failed on actions, missing keys and uncertain downloads. At 8cc9581 nine cases failed across the page, connection flow and backup helper. Chrome with .env.ipfs.example and local-backup received a download but lacked a reminder to check it. At e8890e1 Chrome failed to focus the rejected unlock password. At 58462ce editing a different field lost the unlock warning and the missing key message lacked context.

**Green run.**

Focused page, wallet, backup and copy checks passed 2,014 cases. The focused Chrome download and retry passed. The full suite passed 6,722 tests in 290 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Replace the action or omit the new password distinction | Checked actions |
| Revert the missing key message | Missing key remedy |
| Return raw errors | Unknown export details |
| Ignore an unlock refusal, clear it early or skip focus | Rejected key password |
| Omit download guidance | Uncertain failure |
| Omit the key context | Recovery helper |
| Diverge from the shared action or claim a saved file | Setup download |

**Pre-submission review.**

Reviewed the full diff against main aa8283c, #56, #259 restore labels and #261 export focus. Traced setup, key lookup, unlock, file creation and download. Checked helper use in signing and cancellation. Added tests for raw errors and confirmed a real wrong password with a development key in Chrome. Review found an unrelated edit cleared the warning and recovery text lacked a subject. Fixed both after failing tests and rechecked retry and download feedback.

**Remaining work.**

Keep #56 open for the wider copy audit. The Chrome test observes a download and filename for a development key. It cannot confirm a user retained the file. Next check local removal keyboard and touch access (#89). Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: b0f7493 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: b0f7493 | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: 8cc9581 | src/lib/account/backup.test.ts | src/lib/account/backup.ts
- TDD-red: 8cc9581 | src/features/connect/ConnectWallet.test.tsx | src/copy/setupReview.ts
- TDD-red: e8890e1 | e2e/ipfs/local-backup.spec.ts | src/pages/TradingAccounts.tsx
- TDD-red: 58462ce | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 58462ce | src/lib/account/backup.test.ts | src/copy/deviceRemoval.ts

## 2026-12-11 - Iteration 153, Backup export access (#89)

A local key can be backed up while the chain is loading. Removal stays unavailable during that read. Backup controls have a minimum height of 44 CSS pixels. Password guidance and errors are linked to the fields. Cancel and download return focus to the button for the chosen key.

**Red run.**

With .env.example ran vitest on TradingAccounts.test.tsx filtered by backup export. At 803e272 four cases failed on help, touch sizing, validation and return focus. At fa2c26d two further failures covered switching keys and repeated errors. Chrome with .env.ipfs.example timed out finding Back up while disconnected. At d85d6db a pending read reproduced the missing button. Review at 8730426 showed a failed attempt remained visible after editing the unlock password.

**Green run.**

Page and backup hook checks passed 73 cases. The focused Chrome case passed. The full suite passed 6,710 tests in 290 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Hide local keys or expose removal during loading | Pending chain read |
| Remember the first key only | Key switch |
| Omit return focus | Download request |
| Shrink download | Touch targets |
| Remove password guidance | Keyboard cancellation |
| Misdirect weak password focus or unlink mismatch | Invalid fields |
| Ignore repeated errors | Failed export retry |
| Keep stale feedback or drop unlock help | Unlock edit |

**Pre-submission review.**

Reviewed the full diff against main bbc53e0, #89, #258 restore focus and #259 password labels. Traced pending and completed reads, key switching, keyboard cancellation, validation, failed export and download request. Added tests for the blocked offline path and stale unlock error before fixing each. Checked that a completed read preserves the active input and removal stays hidden while loading. Rechecked 320 CSS pixel targets using a restored development key.

**Remaining work.**

Keep #89 open. Chrome measured controls and checked validation and cancellation. The unit tests mock the download provider and cannot confirm a file was saved. Physical devices, zoom, screen readers, mobile keyboards, app switching and performance remain open. Next check export wording under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 803e272 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: fa2c26d | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: d85d6db | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 8730426 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: fa2c26d | e2e/ipfs/local-backup.spec.ts | src/pages/TradingAccounts.tsx

## 2026-12-11 - Iteration 152, Backup restore guidance (#56)

The restore form names the password for the saved file and keeps the optional password hint visible while typing. File and cancel labels use checked copy. The Restore key button keeps its name while a separate status reports progress until the local operation finishes.

**Red run.**

With .env.example ran vitest on TradingAccounts.test.tsx. At b8686ab seven cases failed on the missing checked label, password wording and progress. At a542353 opening restore and export together showed the saved file needed a distinct label. The first wording failed copy readability at 1.60 syllables per word. At a701390 the simpler label was missing.

**Green run.**

Page, file parser, import hook and copy tests passed 1,906 cases. Both focused Chrome cases passed. The full suite passed 6,702 tests in 290 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Replace file label, restore jargon or change cancel | Checked restore labels |
| Use the export password label | Both forms open |
| Remove hint or description separately | Guidance while typing |
| Drop status role, suppress progress or use vague text | Pending restore |

**Pre-submission review.**

Reviewed the full diff against main 53ca2d2, #56, #257 recovery messages and #258 restore access. Checked simultaneous export and restore, empty and replaced files, password retry, progress, cancellation and successful reload. Added the two form regression before separating the password labels and checked the revised wording against the existing copy rules. Rechecked that errors take precedence in the accessible description and success still waits for the provider.

**Remaining work.**

Keep #56 open for the wider copy audit. The encrypted restore used a development key in local Chrome. Physical devices and screen reader evidence remain open. Next check keyboard and touch access for saving backups (#89). Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: b8686ab | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: a542353 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: a701390 | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts

## 2026-12-11 - Iteration 151, Backup restoration access (#89)

The backup form focuses the file picker on entry. Cancel and successful restore return focus to the trigger. Late replies respect focus elsewhere. File and password problems have linked descriptions. A general error focuses the alert. Controls have a minimum height of 44 CSS pixels and actions can wrap.

**Red run.**

With .env.example ran vitest on TradingAccounts.test.tsx filtered by backup restoration. At 13c0561 four cases failed on focus, size and invalid file handling. At d861138 three additional failures covered success, uncertain results and missing password guidance. At aa91d4b local Chrome using .env.ipfs.example failed backup-restore and local-backup against the original page. Controls measured 22 and 37.5 CSS pixels. Focus and error descriptions were missing.

**Green run.**

Page, file parser and import hook tests passed 78 cases. Both focused Chrome cases passed. The full suite passed 6,696 tests in 290 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop entry focus or help | File and keyboard order |
| Forget the trigger | Successful restore |
| Shrink the trigger | Touch size |
| Drop invalid state | Unreadable file |
| Skip password focus or error clearing | Rejected password and edit |
| Remove alert focusability | Uncertain result |
| Force focus on delayed failure or success | Focus elsewhere |

**Pre-submission review.**

Reviewed the full diff against main fc3a969, #89, #256 recovery access and #257 ownership checks. Traced file replacement, cancellation, password retry, duplicate keys, ambiguous errors and late results. Added delayed reply tests and checked the original page in Chrome before committing the fix. Rechecked keyboard return, 320 CSS pixel layout, encrypted development key restoration and reload. Import and selection logic are unchanged.

**Remaining work.**

Keep #89 open. Local Chrome used a development key with external connections blocked for the encrypted file case. Physical devices, zoom, screen readers, mobile keyboards, app switching and performance remain open. Next check restore wording under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 13c0561 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: d861138 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: aa91d4b | e2e/wallet-draft/backup-restore.spec.ts | src/pages/TradingAccounts.tsx
- TDD-red: aa91d4b | e2e/ipfs/local-backup.spec.ts | src/pages/TradingAccounts.tsx

## 2026-12-11 - Iteration 150, Recovery guidance and ownership checks (#56)

Recovery names the Back destination and the exact backup link in Funds. Before saving a key, the import hook checks that its owner matches the chosen wallet. An unavailable check, a mismatched wallet and an uncertain save get different guidance. Only the form reports success.

**Red run.**

With .env.example ran vitest on ConnectWallet.test.tsx. At 31b5a53 three cases failed on Back, the backup destination and blaming the words. Adding useImportProxyMnemonic.test.tsx at c40e83a exposed writes before ownership checks, removal, acceptance of another wallet and a second message. At cabec19 and e88fb32 the form lacked the mismatch and failed check error types.

**Green run.**

Wallet, import hook and copy tests passed 1,918 cases. The full suite passed 6,688 tests in 290 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Revert Back or omit backup link | Recovery navigation and guidance |
| Blame the words | Uncertain result |
| Drop chosen wallet | Limits review and import |
| Accept any owner or write before reading | Wrong wallet and failed read |
| Compare address text only | Alternate encoding |
| Emit a second success message | Hook completion |
| Ignore mismatch or unavailable check separately | Wallet remedy and retry |
| Skip selection | Selection failure after local save |

**Pre-submission review.**

Reviewed the full diff against main db90774, #56, #255 backup guidance and #256 recovery consent. Traced the form through the provider, owner lookup, local save and selection. Found a write before the owner read and a removal on missing ownership. Added hook tests first and moved verification ahead of storage. Split failed checks from uncertain writes after testing retry. Rechecked address encoding, no removal on refusal, no automatic retry, single completion and the return to addresses.

**Remaining work.**

Keep #56 open for the wider copy audit. Recovery tests use a simulated wallet and owner read. Live wallet and chain behavior remain unqualified. Next check backup restoration keyboard and touch access (#89). Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 31b5a53 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 31b5a53 | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts
- TDD-red: 31b5a53 | src/features/connect/ConnectWallet.test.tsx | src/copy/setupReview.ts
- TDD-red: c40e83a | src/core/hooks/useImportProxyMnemonic.test.tsx | src/core/hooks/useImportProxyMnemonic.ts
- TDD-red: cabec19 | src/features/connect/ConnectWallet.test.tsx | src/lib/account/importedKey.ts
- TDD-red: cabec19 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ImportKey.tsx
- TDD-red: e88fb32 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ImportKey.tsx

## 2026-12-11 - Iteration 149, Key recovery access (#89)

Recovery starts at the instructions. Invalid words get a linked error and focus. Check, consent and use have a minimum height of 44 CSS pixels. Results guide focus without interrupting edits. A changed warning clears consent and has a live region. A failed import focuses the alert.

**Red run.**

With .env.example ran vitest on ConnectWallet.test.tsx filtered by key recovery. At 4403681 four cases failed on entry, invalid words and both consent paths. At b28f7ad four more failures exposed carried consent, missing focus on checking and failure, and a missing description for delayed warnings. At e1c5a4f a changed warning lacked a live region.

**Green run.**

Wallet and copy tests passed 1,906 cases. The full suite passed 6,676 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Skip heading focus | Recovery entry |
| Drop invalid focus, description or error clearing separately | Invalid words and editing |
| Shrink check, use or consent separately | Entry and consent touch checks |
| Retain a previous tick across warnings | Changed limits |
| Drop the known result target | Checking to known limits |
| Force focus on a late result | Editing during a read |
| Skip alert focus | Failed import |
| Remove the live region | Changed warning |

**Pre-submission review.**

Reviewed the full diff against main c2ce3b2, #89, #254 focus handling and #255 device guidance. Traced entry, editing, delayed results, failure and confirmation. Found that a previous tick could authorize a changed warning and added a failing test before fixing it. Review also found that a focused checkbox could keep focus while the reason changed silently. Added the live region test first and bound consent to the reason. Rechecked keyboard order, no import before confirmation and focus during late reads.

**Remaining work.**

Keep #89 open. Recovery tests use simulated keys and check markup and focus. Physical devices, zoom, screen readers, mobile keyboards, app switching and performance remain open. Next check recovery navigation and failure wording under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 4403681 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ImportKey.tsx
- TDD-red: b28f7ad | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ImportKey.tsx
- TDD-red: e1c5a4f | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ImportKey.tsx

## 2026-12-11 - Iteration 148, Device key guidance (#56)

Back to addresses names the destination. New and unnamed keys use Device key. Saved names stay intact. The linked keys page matches This device in navigation. Unavailable keys give checked guidance, including the backup destination in Funds.

**Red run.**

With .env.example ran vitest on ConnectWallet.test.tsx and tradingAccounts.test.ts. After fixing a test import at ed858d1, six cases failed for key labels, Back and missing shared guidance. At f491da6 two TradingAccounts.test.tsx cases failed on the page title and unnamed key. Review found the backup instruction lacked a destination. At f653295 the disabled key failed the Funds assertion.

**Green run.**

Wallet, key helper, linked device and copy tests passed 1,947 cases. The full suite passed 6,667 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Revert Back | Unknown key list |
| Revert chooser fallback or hide names | Named and unnamed keys |
| Revert registration name | First setup |
| Omit backup destination | Unavailable key in chooser |
| Replace either shared note | Other browser and local key tests |
| Revert page title or fallback | Linked keys page |

**Pre-submission review.**

Reviewed the full diff against main 2340727, #56, #253 address selection and #254 focus return. Checked first setup, disabled choices, old saved names and keyboard navigation. Replaced vague file instructions after a failing test. Verified the Funds link leads to the device page. Updated the onboarding expectation for a remote key and retained the named legacy fixture for scripted orders. Rechecked selection and registration arguments.

**Remaining work.**

Keep #56 open for the wider copy audit. Live chain onboarding was not run. Local tests use fixtures. Next check recovery keyboard and touch access under #89. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: a82f4b4 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: a82f4b4 | src/features/connect/ConnectWallet.test.tsx | src/copy/setupReview.ts
- TDD-red: a82f4b4 | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts
- TDD-red: ed858d1 | src/lib/account/tradingAccounts.test.ts | src/lib/account/tradingAccounts.ts
- TDD-red: f491da6 | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: f653295 | src/features/connect/ConnectWallet.test.tsx | src/copy/setupReview.ts

## 2026-12-11 - Iteration 147, Device key focus and touch access (#89)

The device key chooser focuses the first usable key or the recovery action. With no available key action it focuses Back. Returning from setup restores the setup button. Returning to addresses restores the chosen address. Recovery and setup have a 44 CSS pixel minimum height.

**Red run.**

With .env.example ran vitest on ConnectWallet.test.tsx filtered by device key. At d789860 the Back locator also matched setup. At 2e78aa4 four cases failed on focus and target size. At 0a09b4f the unknown list lacked focus and the review required opening Change limits to reach Back. At fca40e2 all six failed for the expected focus or size assertion.

**Green run.**

Wallet and copy tests passed 1,890 cases. The full suite passed 6,658 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Include disabled keys | Enter on usable key |
| Remove recovery selector | Recovery focus |
| Shrink recovery or setup separately | Touch targets |
| Ignore chosen address or reuse Back | Second address focus |
| Forget setup return | Back from limits editor |
| Drop fallback button | Unknown key list |

**Pre-submission review.**

Reviewed the full diff against main 1e231f3, #89, #252 wallet focus and #253 address selection. Traced account choice, unavailable keys, Enter, recovery, setup cancellation and Back. Added coverage for unread keys and cancellation before implementation. The first fix left focus on a reused Back button. Giving the address list its own React key fixed that failure. Rechecked the focus guard, original selection and no registration during cancellation.

**Remaining work.**

Keep #89 open. The chooser assertions use simulated keys and check touch classes. Physical devices, zoom, screen readers, mobile keyboards, app switching and performance qualification remain open. Next check key labels and navigation under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: d789860 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 2e78aa4 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 0a09b4f | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: fca40e2 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx

## 2026-12-11 - Iteration 146, Wallet address guidance (#56)

Wallet discovery and address selection use checked copy. Back to wallets names the destination. Choose an address appears only after sharing. Empty and whitespace names fall back to Wallet address while the address and wallet label stay intact.

**Red run.**

With .env.example, vitest on ConnectWallet.test.tsx at 8904a94 failed three cases for discovery and unnamed addresses. At ffdc548 the Chrome 14-wallet-accounts case with .env.ipfs.example failed at Back because the missing label matched multiple buttons.

**Green run.**

Wallet and copy tests passed 1,884 cases. The full suite passed 6,652 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Revert detection, Back or heading separately | Wallet destination and choice |
| Accept whitespace or restore Account | Unnamed address |
| Add account jargon | Checked copy |
| Show the heading before sharing | Chrome SubWallet retry |

**Pre-submission review.**

Reviewed the full diff against main 6af01d0, #56, #252 wallet focus and #251 setup. Checked discovery, missing extension, refusal, retry, shared names, blank names and Back. Added browser coverage for the empty state before implementation. Verified that only the chosen extension supplies addresses, Back preserves the sell draft and focus, and selection passes the original address object. No further findings in this change.

**Remaining work.**

Keep #56 open for the wider copy audit including device key labels. Next check keyboard and touch access for device key selection (#89). Local checks use simulated wallets. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 8904a94 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 8904a94 | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts
- TDD-red: ffdc548 | e2e/tests/14-wallet-accounts.spec.ts | src/features/connect/ConnectWallet.tsx

## 2026-12-11 - Iteration 145, Wallet selection access (#89, #56)

Wallet selection moves focus to the first shared address or the retry action. Back restores the chosen wallet. If it disappeared, focus goes to discovery. Back and retry have 44 CSS pixel minimum targets. A switch disables conflicting choices until it finishes. Failed switches give a checked message and return focus to the attempted address.

**Red run.**

With .env.example ran vitest on ConnectWallet.test.tsx. At e7cd749 two cases lost account focus or lacked a full Back target. At c4f4f34 four cases failed. Chrome with .env.ipfs.example and 14-wallet-accounts found inactive controls and 20 and 42 pixel targets. At 1d331d8 three more cases exposed missing wallet focus and competing selections. At 5dac893 a rejected switch produced an unhandled rejection and no alert.

**Green run.**

Wallet and copy tests passed 1,877 cases. The full suite passed 6,645 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop address marker or forget the chosen extension | Keyboard selection and Back |
| Remove empty wallet marker | Empty list and newly shared address |
| Shrink Back | Touch target |
| Force focus after a delayed reply | Close retains focus |
| Allow simultaneous switches | Second address disabled |
| Forget attempted address | Failed switch |
| Remove discovery fallback | Wallet disappears |
| Add jargon | Checked copy |
| Skip focus on retry refusal | Chrome SubWallet retry |

**Pre-submission review.**

Reviewed the full diff against main 1add3da, #89, #56, the modal behavior from #250 and saved setup handling in #251. Traced discovery, refusal, empty accounts, delayed sharing, Back and account selection. Added tests for competing choices and failed switches before fixing them. TypeScript caught a generic fallback element and passed after narrowing the selector to a button. Rechecked the sell draft, request count and no setup on Back or failure.

**Remaining work.**

Keep #89 open for physical devices, zoom, mobile keyboards, app switching, screen readers and performance. Chrome uses a simulated wallet. Next check address chooser wording under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: e7cd749 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: c4f4f34 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 1d331d8 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 5dac893 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: c4f4f34 | e2e/tests/14-wallet-accounts.spec.ts | src/features/connect/ConnectWallet.tsx
- TDD-red: 5dac893 | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts

## 2026-12-11 - Iteration 144, Saved device scope (#56)

A saved device setup can include the full reviewed list of markets priced in one coin. Recovery preserves their order, checks the original receipt and can use another listed market from that scope if the first disappeared. Unreadable records show a linked-device check instead of a connection error.

**Red run.**

Ran vitest with .env.example on pendingDevice.test.ts and ConnectWallet.test.tsx. At ad952a1 eight cases failed including valid multi-market approvals rejected as unreadable. Added hook, device review and copy tests. At 6d21eb2 twenty failed including reopening a lost send. At d34fc5c twenty-three failed including numeric limits. Review at f8dd033 found three failures for denied storage, primitive errors and a check in progress. At 072828b and abeeb8d the pending and numeric type probes exposed missing coverage for a fresh confirmation and small numeric values.

**Green run.**

All 1,951 focused tests passed. The full suite passed 6,637 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Restore single-market restriction or remove check-only | Direct and sponsored recovery |
| Drop cap, uniqueness or shared quote separately | Oversized, duplicate and mixed lists |
| Drop type, expiry, ordering or positivity separately | Invalid saved limits |
| Ignore empty records or eagerly access storage | Empty and blocked storage |
| Only match the first market | Later listed market |
| Allow another confirmation | Mid-review read failure |
| Substitute network guidance or introduce jargon | Wallet alert and copy checks |

The first type probe survived because the oversized per-trade value also exceeded the total. A smaller number isolated the type check and caught the repeat probe.

**Pre-submission review.**

Reviewed the full diff against main 6bc6ca3, #56, the scope builder in #247, recovery in #249 and the original saved setup checks in cbf5de4. Traced a lost reply through storage, reopening, wallet review and receipt lookup. Confirmed a single signature and send with the simulated venue. Rechecked legacy single-market records, receipt identity, malformed limits, blocked storage and no unrelated market substitution. A saved request still requires at least one reviewed market available to the screen.

**Remaining work.**

Keep #56 open for the wider wording audit. Local tests do not qualify live wallet or network recovery. Next check wallet selection keyboard access and touch targets (#89). Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: ad952a1 | src/lib/account/pendingDevice.test.ts | src/lib/account/pendingDevice.ts
- TDD-red: ad952a1 | src/lib/account/pendingDevice.test.ts | src/copy/deviceSetup.ts
- TDD-red: ad952a1 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 6d21eb2 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/DeviceSetup.tsx
- TDD-red: f8dd033 | src/features/connect/DeviceSetup.test.tsx | src/features/connect/DeviceSetup.tsx
- TDD-red: 072828b | src/features/connect/DeviceSetup.test.tsx | src/features/connect/DeviceSetup.tsx
- TDD-red: 6d21eb2 | src/lib/account/pendingDevice.test.ts | src/lib/account/pendingDevice.ts
- TDD-red: d34fc5c | src/lib/account/pendingDevice.test.ts | src/lib/account/pendingDevice.ts
- TDD-red: f8dd033 | src/lib/account/pendingDevice.test.ts | src/lib/account/pendingDevice.ts
- TDD-red: abeeb8d | src/lib/account/pendingDevice.test.ts | src/lib/account/pendingDevice.ts

## 2026-12-11 - Iteration 143, Device setup access (#89)

Changing device limits focuses the coin selector. Returning to review or retrying a fee read focuses the heading when the previous control disappeared. Moving to another control while waiting preserves that choice. Setup controls and payer labels have 44 CSS pixel minimum targets.

**Red run.**

With .env.example ran vitest on DeviceSetup.test.tsx. At 4f0a19e three cases lost focus. At c64f695 all three Chrome device-setup cases failed, with controls 16 to 42 pixels high. At f1ff819 corrected test timing to wait for the review region. Chrome still lost heading focus when the modal caught focus during a fee read. At cc5414c one retry case still left the heading unfocused.

**Green run.**

DeviceSetup and useAddProxyAccount passed 49 tests. The full suite passed 6,607 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 88 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove selector ref | Edit limits by keyboard |
| Remove heading tab index | Return to the updated review |
| Forget the fee retry | Focus after retry |
| Always redirect focus | Delayed fee read with focus on Close |
| Ignore fallback focus on the modal | Chrome direct review |
| Drop minimum size | Chrome at 320px |

**Pre-submission review.**

Reviewed the full diff against main 234f3c3, #89, #247, #249 and DialogPanel focus handling. Traced wallet setup through sponsored and direct review, limit changes and fee retries. Found and fixed modal fallback and retry focus after adding tests. Rechecked payer labels, double text, delayed reads and no signature on edit. Chrome uses the real modal and setup screen with fixture data.

**Remaining work.**

Keep #89 open for physical devices, zoom, mobile keyboards, app switching, screen readers and performance. Review also found that saved setup reads require one market even though a review can include several. Next check recovery and guidance under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 4f0a19e | src/features/connect/DeviceSetup.test.tsx | src/features/connect/DeviceSetup.tsx
- TDD-red: c64f695 | e2e/layout/device-setup.spec.ts | src/features/connect/DeviceSetup.tsx
- TDD-red: f1ff819 | e2e/layout/device-setup.spec.ts | src/features/connect/DeviceSetup.tsx
- TDD-red: cc5414c | src/features/connect/DeviceSetup.test.tsx | src/features/connect/DeviceSetup.tsx

## 2026-12-11 - Iteration 142, Wallet setup guidance (#56)

A missing browser key store, wallet, address or signer stops a new device setup before signing. The review gives a local remedy. A saved request stays in check mode, with guidance to restore a missing key. Checking a saved receipt still works without a signer.

**Red run.**

With .env.example ran vitest on useAddProxyAccount.test.tsx. At e69d873 both missing prerequisites showed a pending request. Adding venueFunds.test.tsx, DeviceSetup.test.tsx and copy.test.ts exposed eight failures at f8e78e0 and nine at 3bbeb94 including inconsistent wallet refusal wording. Copy checks rejected jargon and a hard to read sentence. At 4defd05 a missing signer still reached the mock transaction. At 7527b81 the positive receipt check failed when signer checks were applied to reads.

**Green run.**

All 1,909 focused tests passed. The full suite passed 6,603 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 85 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Replace local store or missing key reason with pending | Saved receipt checks for each |
| Accept a blank address or missing signer | New setup with each missing prerequisite |
| Require signer on reads | Saved receipt without signer |
| Replace approval or resume guidance | Missing limits and saved setup guards |
| Give a pending message for a declined signature | Setup message refusal |
| Clear pending on local failure | Saved request remains check-only |
| Replace wallet guidance with pending | Missing wallet during a check |
| Restore jargon | Device copy check |

**Pre-submission review.**

Reviewed the full diff against main f06f367, #56, the reviewed limits flow in 6c291f3 and guidance in #247. Traced new setup, a lost reply and reopening the saved receipt through DeviceSetup and useAddProxyAccount. Review found missing address and signer checks, inconsistent refusal wording and the need to preserve read-only checks. Added tests before fixes. Rechecked no new signature or send, saved receipt identity, and unchanged uncertain write handling.

**Remaining work.**

Keep #56 open for the wider wording audit. Next check device review keyboard access and touch targets (#89). Wallet behavior uses test doubles. Live qualification remains open. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: e69d873 | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: e69d873 | src/core/hooks/useAddProxyAccount.test.tsx | src/features/connect/DeviceSetup.tsx
- TDD-red: e69d873 | src/core/hooks/useAddProxyAccount.test.tsx | src/copy/deviceSetup.ts
- TDD-red: f8e78e0 | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: f8e78e0 | src/core/hooks/useAddProxyAccount.test.tsx | src/copy/deviceSetup.ts
- TDD-red: f8e78e0 | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: 3bbeb94 | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: 4defd05 | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: 7527b81 | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts

## 2026-12-11 - Iteration 141, Simple review reflow (#89)

Simple buy and sale reviews keep the funding notice, amounts and controls in one scrollable area. Long amounts wrap and Back and Check again have minimum 44 CSS pixel targets.

**Red run.**

Ran vitest on SimpleTrade.test.tsx with .env.example. The initial test assumed Shift+Tab reached Back. Correcting that assumption at 344c80a exposed two missing Back targets. At 98811b3 the reverse path exposed two missing Check again targets. With Review exported to the layout fixture, six Chrome simple-review cases failed. Buttons measured 16 and 20 pixels high and enlarged headings were above the viewport. The funded case added at 14f6ee4 failed when the notice was removed.

**Green run.**

All 49 Simple component tests and eight focused Chrome cases passed. The full suite passed 6,588 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 85 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Remove Back minimum width | Buy and sell review keyboard loop |
| Remove Check again minimum height | Reverse tab from confirm |
| Remove scrolling | Chrome review at 320px with double text |
| Hide funded balance | Chrome funded buy |
| Remove wrapping | Chrome long amounts at double text |

**Pre-submission review.**

Reviewed the full diff against main 35068ae, #89, retry focus in #244 and result scrolling in #246. Traced Simple buy and sale through the review, including the funding and device conditions. Review found a second small control and off-screen amounts. Added keyboard and browser coverage before fixing them. Rechecked focus return, draft preservation and Back without a submission. Chrome measures the real Review and Sheet with fixture quotes. Component tests enter through the trade form.

**Remaining work.**

Keep #89 open for physical devices, zoom, mobile keyboards, app switching, screen readers and performance. Next check device setup errors before signing (#56). Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 344c80a | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 98811b3 | src/features/simpleTrade/SimpleTrade.test.tsx | src/components/trading/OrderReadinessStatus.tsx
- TDD-red: 98811b3 | e2e/layout/simple-review.spec.ts | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 14f6ee4 | e2e/layout/simple-review.spec.ts | src/features/simpleTrade/SimpleTrade.tsx

## 2026-12-11 - Iteration 140, Device setup guidance (#56)

Device setup now distinguishes missing network timing, market details, unsupported precision or size, and invalid limits. The review only displays errors from the checked scope builder. Users can correct a limit and review the exact units before confirming.

**Red run.**

Ran vitest with .env.example on DeviceSetup.test.tsx and deviceScope.test.ts. At 1fe5ba0 ten failures included network and market errors asking users to change limits. Adding copy.test.ts and correction cases at 5efa54e exposed 15 failures including excess precision and size. After an initial fix, at 7a4a280 three cases gave size guidance for negative, blank or nonnumeric limits. The boundary test at 1c63b75 failed when the upper bound allowed one extra unit.

**Green run.**

All 1,864 focused tests passed. The full suite passed 6,586 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 77 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Allow one extra unit or reject equal limits | Exact maximum |
| Replace empty or excessive market guidance separately | Empty list and market cap |
| Give limit guidance for market errors | Duplicate market |
| Accept another decimal place | Rolling precision |
| Treat zero as a size problem | Invalid per-trade amount |
| Ignore the fractional scale | Exact large amount |
| Replace timing guidance or suppress checked errors | Invalid window and setup review |
| Forward any error | Unexpected internal detail |
| Drop network from the remedy | Timing alert |

**Pre-submission review.**

Reviewed the full diff against main 334a0db and #56, including the default review from 6c291f3 and retry handling from cbf5de4. Traced initial and edited reviews through fee estimation and confirmation. Added tests after finding misleading size guidance for malformed limits. Rechecked fractional units, equal limits, overflow, correction without early signing, unchanged approval values and uncertain outcomes. The scope still refuses empty lists and never truncates amounts.

**Remaining work.**

Keep #56 open for the wider copy audit. Next check Simple review reflow and keyboard access (#89). Local tests do not qualify live wallet prompts. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 1fe5ba0 | src/features/connect/DeviceSetup.test.tsx | src/features/connect/DeviceSetup.tsx
- TDD-red: 1fe5ba0 | src/features/connect/DeviceSetup.test.tsx | src/copy/deviceSetup.ts
- TDD-red: 5efa54e | src/features/connect/DeviceSetup.test.tsx | src/copy/deviceSetup.ts
- TDD-red: 1fe5ba0 | src/lib/account/deviceScope.test.ts | src/lib/account/deviceScope.ts
- TDD-red: 5efa54e | src/lib/account/deviceScope.test.ts | src/lib/account/deviceScope.ts
- TDD-red: 7a4a280 | src/lib/account/deviceScope.test.ts | src/lib/account/deviceScope.ts
- TDD-red: 1c63b75 | src/lib/account/deviceScope.test.ts | src/lib/account/deviceScope.ts

## 2026-12-11 - Iteration 139, Simple result touch targets (#89)

Simple trade results give retry, Funds, History, Markets and device help actions a minimum width and height of 44 CSS pixels. Long results scroll inside the sheet so the headline stays reachable at double text size.

**Red run.**

Ran vitest on SimpleTrade.test.tsx with .env.example. At ebfc3e5 eight cases lacked minimum target sizes. At 97c922f three more device cases failed. After wiring the result fixture (250f0ba and export f6079e0), all eight Chrome simple-result cases failed. Controls measured 20 or 40 pixels high, Funds was 38.33 pixels wide, and at double text size a headline had zero visible area after scrolling.

**Green run.**

All 47 focused tests and eight focused Chrome cases passed. The full suite passed 6,563 tests in 289 files. App and browser TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 77 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Drop minimum height on result links | Refusal destinations |
| Drop minimum width on retry | Keyboard editing |
| Drop minimum height on device help | Device next steps |
| Remove result scrolling | Chrome device headline at 390px and double text |

**Pre-submission review.**

Reviewed the full diff against main 1aa8948, #89, the refusal handling in #241 and retry focus in #244. Traced buy and sell through review, refusal and uncertain outcomes. Review found device links and clipped headings, so added checks before changing either. Rechecked unchanged navigation, single submission and keyboard focus. The layout harness renders the real result in a Sheet with simulated errors and no signing. Component tests exercise the trade flow.

**Remaining work.**

Keep #89 open for physical devices, mobile keyboards, app switching, screen readers, zoom and phone performance. Next check device setup errors under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: ebfc3e5 | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 97c922f | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/DeviceTradeHelp.tsx
- TDD-red: 250f0ba | e2e/layout/simple-result.spec.ts | src/features/simpleTrade/SimpleTrade.tsx

## 2026-12-11 - Iteration 138, Transfer validation (#56)

Send to wallet and Add funds check the entire amount before cutting excess decimal places. Both reject units outside the unsigned 128-bit range. Add funds checks refreshed coin details. Pre-sign errors now use checked copy for missing wallet, coin and amount problems.

**Red run.**

With .env.example ran vitest on service.test.ts. At bae712a four cases failed. The service echoed an asset ID and the malformed amount 12..3 reached the mock signer. At 94ca773 added units.test.ts, venueFunds.test.tsx and copy.test.ts to the run. Fifteen failures included ignored suffixes, overflow and raw deposit errors. At e786d2b four more cases exposed a fractional precision conversion error, wrong guidance and a blank ticker reaching submission in the mock.

**Green run.**

All 2,020 focused tests passed. The full suite passed 6,563 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each probe failed the indicated check and was restored before the full suite.

| Change | Failing check |
| --- | --- |
| Skip full decimal validation | Check all digits before cutting places |
| Allow one above the maximum | Final unit bound |
| Substitute pending for missing coin or malformed amount separately | Send guidance for each |
| Permit zero | Zero send |
| Change zero to one in guidance | Zero send wording |
| Replace connect, coin details and precision guidance separately | Missing wallet, missing coin and sub-unit deposit |
| Remove blank ticker, integer, low and high precision checks separately | Refreshed deposit details for each |

**Pre-submission review.**

Reviewed the full diff against main ea34f72, #56, #243, the local balance checks in fbf934c and recovery in c4ff2e8. Traced TransferForm through useWithdraw and useDeposit, including pre-send errors and the uncertain result path. Finding a shared conversion helper led to the additional deposit, metadata and boundary tests before fixes. Rechecked valid Max flooring, exact maximum, missing wallet, no signature or submit on invalid inputs, and unchanged recovery after send. The malformed inputs were reproduced at the service and hook boundaries. There is no evidence that the normal form sent them live.

**Remaining work.**

Keep #56 open for the wider journey audit. Next check Simple result touch targets (#89). Local checks do not qualify a live deployment. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: bae712a | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: bae712a | src/core/utils/orderbookService/venue/service.test.ts | src/copy/sendToWallet.ts
- TDD-red: 94ca773 | src/core/utils/orderbookService/venue/units.test.ts | src/core/utils/orderbookService/venue/units.ts
- TDD-red: 94ca773 | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useDeposit.ts
- TDD-red: e786d2b | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useDeposit.ts

## 2026-12-11 - Iteration 137, Simple refusal keyboard focus (#89)

After a refused Simple buy or sale, Try again focuses the preserved amount. Each form links its own guidance to the field. Keyboard focus has a visible outline.

**Red run.**

With .env.example ran vitest on SimpleTrade.test.tsx. At bbea243 both buy and sale lost editing focus. Back passed. At 4aaf88f the second form also lacked the correct description. Chrome with .env.ipfs.example and wallet-draft.config.ts reported a transparent outline in the Simple keyboard case.

**Green run.**

All four focused tests and the Chrome keyboard case passed. Under concurrent builds the Advanced history test timed out waiting for the empty list and two browser servers missed startup limits. Reruns passed all 6,545 tests in 289 files and 120 local Chrome cases (69 layout, 33 hosted, 17 static-site and one maintenance). App and browser TypeScript checks, guards and build passed with the existing chunk warning.

**Mutation probes.**

Each change failed the named check and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Restore old retry callback | Buy and sale focus |
| Clear on retry | Preserved amount |
| Focus amount on Back | Opener focus |
| Share one description ID | Second form guidance |
| Drop the outline color | Chrome keyboard case |

**Pre-submission review.**

Reviewed the full diff against main ccacace, #89, #237, #240 and #241. Traced the review and result dialogs through focus restoration. Added keyboard traversal, guidance and outline checks after finding a shared ID and transparent focus. Rechecked editing after refusal, single submission and Back without sending. Chrome checks visible keyboard focus. The refusal itself uses a simulated venue in component tests.

**Remaining work.**

Keep #89 open for device testing, mobile keyboards, app switching, screen readers, zoom and phone performance. Next check send validation wording under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: bbea243 | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 4aaf88f | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 4aaf88f | e2e/tests/13-wallet-draft.spec.ts | src/features/simpleTrade/SimpleTrade.tsx

## 2026-12-11 - Iteration 136, Order input corrections (#56)

Advanced now uses the same checked corrections for zero quantity and zero price as the logged refusal path. Lot and tick messages come from the order options deck with the exact step and asset ticker.

**Red run.**

With .env.example ran `vitest run src/core/utils/orderbookService/venue/service.test.ts src/lib/trade/orderFailure.test.ts`. At c25419d six tests failed. The local corrections still said Enter an amount or price above zero instead of the checked trade wording. Review found two more sentences in the service. At 8d9a385 eight failed, including missing amountStep and priceStep in the checked deck.

**Green run.**

Both focused files plus src/copy/copy.test.ts passed 1,956 tests. The full suite passed 6,541 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each change failed a service.test.ts check and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Restore venue quantity wording | Local zero amount |
| Restore venue price wording | Local zero price |
| Use price wording for the lot | Off-step amount |
| Use amount wording for the tick | Off-step price |
| Convert the lot to a number | Exact 18-place step |
| Replace the quote ticker | Off-step price unit |

**Pre-submission review.**

Reviewed the full diff against main 4195c6f, #56, the local validation boundary from #110 and refusal mapping in #238 and #241. Traced orderFields through the placement service and Advanced error callback. Added tests for both step messages before moving them. Rechecked buy and sell, market and limit inputs, valid tick multiples, tiny steps, and refusal before order submission. Signing, wire values, withdrawal validation and the venue protocol are unchanged.

**Remaining work.**

Keep #56 open for the broader journey audit, including send validation. Next check keyboard focus after returning from a refused Simple trade (#89). Local checks do not qualify a live deployment. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: c25419d | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 8d9a385 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 8d9a385 | src/core/utils/orderbookService/venue/service.test.ts | src/copy/orderOptions.ts

## 2026-12-11 - Iteration 135, Pending sends on Home (#61)

Home reads the connected wallet’s saved sends. A pending request adds one link to Send, including after reload or without a trading key. Home withholds the empty message while a request is unresolved or local storage is loading or unreadable. The exchange list remains separate.

**Red run.**

With .env.example ran `vitest run src/pages/Home.test.tsx`. At 8def280 five failed and 14 passed. Home claimed no sends or lacked the saved request link. At b73f616 six failed including a missing recovery link when the exchange read failed.

**Green run.**

All 20 Home tests passed. The full suite passed 6,534 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each change failed a Home.test.tsx case and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Disable the saved request read | Recovery after remount |
| Show empty while pending | Recovery with a trading key |
| Ignore loading | Reading saved requests |
| Ignore storage failure | Failed saved request read |
| Trust stale attempts after failure | Independent source failures |
| Require a trading key | Recovery without a key |
| Link to Funds instead of Send | Saved request destination |
| Keep the link after acceptance | Journal resolution |
| Hide the link during exchange failure | Independent source failures |

**Pre-submission review.**

Reviewed the full diff against main 1f61a05, #61, the original Home implementation #123, the send tracker #184 and the finding in #239. Traced the connected wallet, account and network query key, storage change events, venue rows and Send route. Extended failure coverage before implementation. A separate Codex reviewer rechecked the fix and found no blocking implementation issues. Accepted that review and verified the final diff. Live rows lack the local request nonce, so Home offers one journal link without adding a second amount, guessing identity from amounts or resending.

**Remaining work.**

The implementation finding for #61 is resolved. Tests use fixtures and a remounted Home. Live FC-11 qualification, daily figures (#52) and exact lost-reply reconciliation (#59) remain separate. Next is local order validation copy under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 8def280 | src/pages/Home.test.tsx | src/pages/Home.tsx
- TDD-red: 8def280 | src/pages/Home.test.tsx | src/copy/home.ts
- TDD-red: b73f616 | src/pages/Home.test.tsx | src/pages/Home.tsx

## 2026-12-11 - Iteration 134, Generic order refusal guidance (#56)

When the venue confirms a refusal without a recognised reason, both trade views ask the user to check the order details. Simple returns to the draft without resending. The shared helper now points uncertain writes to History before considering any hint about the cause.

**Red run.**

With .env.example ran `vitest run src/features/simpleTrade/SimpleTrade.test.tsx src/features/simpleTrade/messages.test.ts src/lib/trade/orderFailure.test.ts`. At 6558118 four failed. The helper said Please try again for an unknown result and neither form suggested reviewing the order. At 1ce1811 ten failed, including unavailable and failed log replies that suggested a pause. The first full run caught a readability problem. At aee46ef the fallback and copy checks both failed at 1.57 syllables per word.

**Green run.**

All 109 focused trade checks passed. After the readability fix, the Advanced and copy suites passed 1,811 tests. Final suite passed 6,527 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 33 hosted, 17 static-site and one maintenance case.

**Mutation probes.**

Each change failed the named check and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Remove the order check | Simple refused buy draft |
| Restore the harder wording | Advanced fallback readability |
| Remove the unknown result check | Uncertain network write |
| Trust storage hints after a lost reply | Uncertain network write with storage hint |
| Treat a future error type as definite | Uncertain future kind |
| Show the raw server message | Simple refused buy draft |

**Pre-submission review.**

Reviewed the full diff against main 609ca09, #56, the named Advanced refusals in #238 and the Simple result flow. The screens already guard uncertain results. Direct helper calls could still advise another attempt or follow an unrelated storage hint. Expanded the tests before changing the shared mapping. Fixed the reading limit with a focused failing regression and repeated the review. Checked retained drafts, one submission, hidden technical details, named refusals and unknown responses. No trading or signing control changed.

**Remaining work.**

Keep #56 open for the wider copy audit, including local zero price and quantity wording. Next is the Home pending withdrawal gap in #61. Local checks do not qualify a live deployment. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 6558118 | src/features/simpleTrade/SimpleTrade.test.tsx | src/copy/simpleTrade.ts
- TDD-red: 6558118 | src/lib/trade/orderFailure.test.ts | src/lib/trade/orderFailure.ts
- TDD-red: 1ce1811 | src/features/simpleTrade/messages.test.ts | src/lib/trade/orderFailure.ts
- TDD-red: aee46ef | src/lib/trade/orderFailure.test.ts | src/copy/simpleTrade.ts

## 2026-12-11 - Iteration 133, Simple tab accessibility (#89)

The Simple side selector has the accessible name Buy or sell. Both tabs point to the amount panel, which takes its name from the active tab. Each form has distinct IDs.

**Red run.**

The original test commit f20b958 preceded the audit merge. The evidence guard requires a test commit descended from the current base. Replayed the tests on e9e58ee and confirmed identical test and implementation trees. At 7cff6a9 reran `vitest run src/features/simpleTrade/SimpleTrade.test.tsx -t "Simple tab accessibility"` and Chrome `playwright test --config=e2e/wallet-draft.config.ts -g "Simple tab accessibility"`. The two component cases could not find the named tablist or tabpanel. Chrome could not locate the Buy or sell tablist on the Simple trade route.

**Green run.**

Both component cases and the focused Chrome test passed. The full suite passed 6,519 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 33 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Each change failed a Simple tab accessibility test and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Remove selector name | Named tab list |
| Point tabs at another ID | Controls relationship |
| Keep Buy as the label after switching | Sell panel name |
| Remove panel role | Panel lookup |
| Reuse a fixed ID | Two mounted forms |

**Pre-submission review.**

Reviewed the full diff against main e9e58ee, #89 and the keyboard changes in #237. Checked the actual Simple route, keyboard and pointer selection, the amount label and Tab after switching. Rechecked unique IDs across forms and confirmed the shared panel has no extra tab stop. The amount field and order logic are unchanged. No blocking findings.

**Remaining work.**

Keep #89 open. Chrome role and focus checks cannot establish real screen reader behaviour. Physical devices, app switching, zoom and phone performance qualification remain open. Next review generic refusal guidance under #56. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 7cff6a9 | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 7cff6a9 | src/features/simpleTrade/SimpleTrade.test.tsx | src/copy/simpleTrade.ts
- TDD-red: 7cff6a9 | e2e/tests/13-wallet-draft.spec.ts | src/features/simpleTrade/SimpleTrade.tsx

## 2026-12-11 - Independent review of Project 1 at 5f255d9

Three separate Codex reviewers checked journey features, CI and hosting, and
the earlier layout and wording fixes. The author checked their findings
against main and the regression evidence. The following merged scopes passed
with no outstanding findings. This supersedes their earlier pending review
notes. Live FC qualification and human sign-offs remain separate.

| Issue | Merged PR | Verified scope |
| --- | --- | --- |
| #62 | #118 (12c5fdf) | Demo funds and storage are isolated. The practice journey handles refusals, partial fills and lost replies without wallet signing. |
| #67 | #120 (7d2939f) | Exact sizing, fees, market search and favourites work. Clicking a book level edits the draft without submitting. |
| #68 | #121 (78cc8f7) | Advanced review defaults on. Approval is rechecked around signing. Unknown and zero fills avoid success notices. Simple still requires review. See also #120 and #238. |
| #71 | #119 (11ea50f) | Nginx enforces headers on nested routes. The static build checks its CSP and uses local fonts with external requests blocked. |
| #72 | #119 (11ea50f) | Drive and retired dependencies are removed. Bundle comparisons are recorded and encrypted local restoration works after reload. |
| #75 | #116 (f0efe9d) | CI runs the guards. Automatic deck discovery and the zero allowance for inline sentences pass. Coverage limits remain under #56. |
| #84 | #126 (0bb87e2) | Searchable help works on static hosting without external services. Diagnostics use an allowlist and a preview before copying. |
| #85 | #127 (ca4e90f) | CI exercises mainnet exclusions and profile isolation. Deployment compatibility remains with #76. |
| #100 | #107 (2fde066) | Header tests cover phone branding, sticky positioning from 768px and the one-row tablet layout with Add funds starting at 1024px. |
| #101 | #107 (2fde066) | The missing-day summary wraps at 320px and 390px with enlarged text. #106 supplied regression coverage. #52 still needs the daily feed. |
| #102 | #110 (532495c) | Local input corrections stay distinct from gateway messages. Zero fills and unknown results use informational notices. Collection is described as conditional. |

**Review response.** Accepted the Home finding under #61. When the saved
withdrawal is pending and the venue has no row yet, Home can report no
sends in progress. Check the local journal before making that claim.
Keep #69 open for #64 history coverage. Keep #58, #60, #63 and #76 open
for correlated funding, balance reconciliation, deployed indexer and
operator-confirmed network evidence respectively.

**Verification.** Main CI and Layout passed at 5f255d9. Local checks passed
6,516 tests in 289 files, both TypeScript checks, guards and build. Chrome
passed 69 layout, 32 hosted, 17 static and one maintenance case. The profile
and IPFS suites passed 27 and 12 tests. The tagged release tests initially
rejected inherited development URLs. With the release workflow environment
they passed 26 Node and 21 Python tests. No release or live transactions
were made. The separate Mitrio UX file was unavailable for comparison.

## 2026-12-11 - Iteration 132, Advanced refusal guidance (#56)

Advanced order refusals now suggest reducing the amount for insufficient funds, changing the limit price for a post-only order that would trade immediately, trying a smaller amount when the whole order could not trade at once, or choosing a later expiry. A lost reply still directs the user to History.

**Red run.**

At d44e6ea ran `vitest run src/core/hooks/venueWrites.test.tsx src/lib/trade/orderFailure.test.ts`. Four failed and 26 passed. The error callback received the reason alone in each case. The expected amount, limit price, smaller amount and later expiry actions were missing. The lost reply case passed before the change.

**Green run.**

Both focused files plus src/copy/copy.test.ts passed 1,828 tests. The full suite passed 6,516 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 32 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Each change failed the named useCreateOrder case in venueWrites.test.tsx. Restored all five before running the suite.

| Change | Failing check |
| --- | --- |
| Remove the amount remedy | InsufficientFunds |
| Remove the price remedy | PostOnlyWouldCross |
| Remove the smaller amount suggestion | FillOrKillUnfillable |
| Remove the later time suggestion | AlreadyExpired |
| Treat an unknown result as insufficient funds | Lost reply with refusal text |

**Pre-submission review.**

Reviewed the full diff against main ad4a46e, #56, the Advanced options copy in 6a8f534 and the refusal mapping introduced in 9236330. Traced the Advanced confirmation through useCreateOrder to orderFailureText and the error callback. Checked the available amount, price and expiry choices, one write per case, no success notice and a lost reply with misleading text. Rechecked that only the confirmed refusal deck changed in production. No changes to submission, signing or automatic retry.

**Remaining work.**

Keep #56 open for the broader copy audit, including generic refusal guidance. The hook tests simulate venue responses. They do not qualify a release deployment. Next check how Simple Buy and Sell identify their form for assistive technology (#89). Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: d44e6ea | src/core/hooks/venueWrites.test.tsx | src/copy/advancedOrder.ts

## 2026-12-11 - Iteration 131, Simple keyboard navigation (#89)

Simple Buy and Sell share one tab stop. Left and Right wrap between sides. Home selects Buy and End selects Sell. Tab reaches the amount and Shift+Tab returns to the selected side. Modified shortcuts keep their browser behaviour.

**Red run.**

At eafc82f ran `vitest run src/features/simpleTrade/SimpleTrade.test.tsx -t "Simple keyboard"` and Chrome `playwright test --config=e2e/wallet-draft.config.ts -g "Simple keyboard"`. Both component cases failed toHaveFocus. Right left focus on Buy and Tab stopped on Sell before the amount. Chrome reported Sell inactive after ArrowRight. Review added repeated Home and End and modifier checks at 9a88b3d. All three component cases failed, including End returning true instead of false for default handling.

**Green run.**

All three focused cases and the Chrome flow passed. The full suite passed 6,511 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 32 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Each probe failed a Simple keyboard navigation test and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Put both buttons in the tab order | Tab to amount |
| Omit focus transfer | Right arrow focus |
| Omit side selection | Selected state |
| Drop Left | Arrow wrap |
| Toggle on End | Repeated End |
| Handle Alt+Left | Modified shortcuts |
| Allow scrolling on End | Default prevention |

**Pre-submission review.**

Reviewed the full diff against main 6bfc97a, #89, the reflow change f3b9b8b and existing phone touch tests. Traced the Simple trade route, draft updates, disabled fieldset, amount and order review. Added endpoint and shortcut coverage before implementation to catch accidental side changes. Rechecked the final diff for keyboard and click selection, focus returning from the field and unintended submission. Keyboard and pointer changes share the same draft setter.

**Remaining work.**

Keep #89 open. Desktop Chrome and component tests do not establish screen reader, physical device, app switching, zoom or performance qualification. Next is Advanced refusal guidance (#56). Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: eafc82f | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: eafc82f | e2e/tests/13-wallet-draft.spec.ts | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 9a88b3d | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx

## 2026-12-11 - Iteration 130, unavailable market guidance (#56)

Simple and Advanced now suggest checking the connection when the market list fails. After a successful lookup with no matching pair, the alert names the pair and suggests checking the link or browsing Markets. The checked market switcher deck supplies both messages and the link label.

**Red run.**

Ran `vitest run src/pages/Trade.unknown.test.tsx src/lib/trading/marketState.test.ts` with .env.example. At 3e3c2db three tests failed. The helper offered no action and a failed read suggested delisting. Review found a conflicting status claiming the user was still on a market. At 726fb62 six tests failed across the helper, missing link and failed reads in both saved views with and without cached pairs.

**Green run.**

All 12 focused tests passed. The full suite passed 6,508 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 31 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Each probe failed a focused test and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Remove the next action | Missing link guidance |
| Replace the requested ID | Helper identity |
| Ignore read failure | Connection guidance |
| Ignore failure with cached pairs | Cached list cases |
| Send Browse markets home | Markets destination |
| Restore the misleading status | Empty list cases |

**Pre-submission review.**

Reviewed the full diff against main 043b152, #56, the earlier History guidance in #234 and pending state in #235. Traced useMarkets, the saved view, market readiness and switcher options. The extra tests caught the conflicting switcher status before the copy change. Rechecked loading, missing and failed paths, including a cached unrelated pair. The requested ID remains selected and no order form opens for an unknown pair. A resolved pair still uses the original trading path.

**Remaining work.**

Keep #56 open for Advanced refusal guidance and the broader copy audit. Next is keyboard navigation between Simple Buy and Sell (#89). The local checks do not qualify a release deployment. Used repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 3e3c2db | src/pages/Trade.unknown.test.tsx | src/pages/Trade.tsx
- TDD-red: 3e3c2db | src/lib/trading/marketState.test.ts | src/lib/trading/marketState.ts
- TDD-red: 3e3c2db | src/lib/trading/marketState.test.ts | src/copy/marketSwitch.ts
- TDD-red: 726fb62 | src/pages/Trade.unknown.test.tsx | src/copy/marketSwitch.ts

## 2026-12-11 - Iteration 129, reduced motion for loading indicators (#89)

The shared loading indicator fades in once and stays visible when reduced motion is enabled. It resumes spinning when the preference is switched off. The accessible Loading status remains in place.

**Red run.**

In Chrome with .env.example, ran `playwright test --config=e2e/layout.config.ts -g "market loading indicator"`. At 45d36e5 the test received spin and infinite instead of opacity-only and one iteration. At d768455 both cases failed. Switching motion settings still left a rotation matrix. With reduced motion set before opening Advanced, both keyframes lacked opacity values.

**Green run.**

Both focused cases passed. The full suite passed 6,501 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 69 layout, 31 hosted, 17 static-site and one maintenance test. The CSS change is covered by browser measurements.

**Mutation probes.**

Each probe failed a market-summary.spec.ts case and was restored before the full run.

| Change | Failing check |
| --- | --- |
| Rotate once instead of fading | Initial reduced motion, missing opacity keyframes |
| Repeat the fade indefinitely | Preference change, infinite iterations |
| Apply the fade to all users | Default preference, expected spin |

**Pre-submission review.**

Reviewed the full diff against main f8b184d, #89 and the dialog fade from #233. Traced the real Advanced loading state with the market list pending in the layout fixture. Checked the shared indicator in trade, wallet and transfer screens for dependencies on animation completion. Added a first-render regression before editing CSS because changing a preference alone did not check the actual keyframes. Rechecked the final diff, switching preferences in both directions, the visible status after the fade and returning to Simple. No production loading logic changed.

**Remaining work.**

Keep #89 open. The browser tests use a simulated preference and pending market list. Actual screen readers, physical devices, zoom, app switching and performance need separate evidence. Next is missing market guidance in the shared copy deck (#56). Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 45d36e5 | e2e/layout/market-summary.spec.ts | src/index.css
- TDD-red: d768455 | e2e/layout/market-summary.spec.ts | src/index.css

## 2026-12-11 - Iteration 128, failed transfer guidance in History (#56)

Failed deposits and withdrawals in History suggest checking the balance in Funds. New notifications use the same words. On reload the browser shows the updated wording for matching old transfer errors without rewriting stored records. Unrecognized outcomes stay unknown.

**Red run.**

At e50f349 the two History.test.tsx cases for failed transfers received only "This did not go through." Both expected a balance check in Funds. At 09463c9 the focused History, notifications and notificationStore run had five failures and ten passes. Both new notices and the stored error lacked the check. A review probe dropping the General category guard initially survived. At 19258b8 the new announcement fixture failed against that mutation because its text changed.

**Green run.**

All 15 focused cases passed after restoration. The full suite passed 6,501 tests in 289 files. App and browser TypeScript checks, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 31 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Restored each change and repeated the probes after adding the announcement case.

| Change | Failing checks |
| --- | --- |
| Drop the balance check | Both History tabs and both new failure notices |
| Give unknown transfers the failure guidance | Both History tabs and the unrecognized withdrawal notice |
| Omit deposits or omit withdrawals, separately | Saved transfer failures on reload, missing add or send guidance |
| Drop the error type or the route check, separately | Saved transfer failures on reload, unrelated notice changed |
| Match a prefix instead of the whole old message | Saved transfer failures on reload, longer description changed |
| Change the read flag | Saved transfer failures on reload, read state changed |
| Drop the General category guard | Saved transfer failures on reload, announcement changed |

**Pre-submission review.**

Compared with main 6086189, #56 and the transfer guidance from #228. Reviewed History status mapping, Home filtering, notice creation, stored notices and the existing expiry and collection corrections. The shared wording alone left old errors unchanged. Added failing coverage before handling them. Verified the final diff preserves read state, dates, IDs, links, announcements and unrelated entries. Home still excludes failed transfers from In progress. The change does not retry transfers or infer that funds were returned.

**Remaining work.**

Keep #56 open for the wider copy audit. Next is reduced motion for loading indicators (#89). These checks use local fixtures. Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the current file before release.

- TDD-red: e50f349 | src/pages/History.test.tsx | src/copy/transferStatus.ts
- TDD-red: 09463c9 | src/core/constants/notifications.test.ts | src/copy/transferStatus.ts
- TDD-red: 09463c9 | src/core/providers/public/settings/notificationStore.test.ts | src/core/providers/public/settings/helpers.ts
- TDD-red: 19258b8 | src/core/providers/public/settings/notificationStore.test.ts | src/core/providers/public/settings/helpers.ts

## 2026-12-11 - Iteration 127, reduced motion for trade and wallet controls (#89)

With reduced motion enabled, the price sheet and wallet dialog fade in without moving. Controls using the shared transition class change immediately. The default motion setting keeps the original entry effects and transitions.

**Red run.**

With .env.ipfs.example in Chrome, a3fd67a failed the reduced motion case in 12-nova-wallet.spec.ts. Sell and Connect wallet transitioned for 0.15 seconds. The dialog used fade, which also translates it. The first test expected no animation. Review of UX section 4 showed that an opacity fade should stay. At 45f9639, running `playwright test --config=e2e/wallet-draft.config.ts -g "Simple trade motion"` gave one failure and one pass. Both Set my price and Connect wallet included a transform with reduced motion on. Both controls still took 0.15 seconds. A separate check of the browser test project found six errors. At 534a67a, `npm --prefix e2e run typecheck` reported four missing Vite and runtime globals and two unresolved JavaScript declarations.

**Green run.**

Both browser cases passed. The standalone browser type check passed with the existing Vite declarations and type inference for imported JavaScript helpers. The full suite passed 6,496 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 31 hosted, 17 static-site and one maintenance test. The CSS change uses browser checks for its test evidence.

**Mutation probes.**

Each change was restored before the full run. The first three probes use 12-nova-wallet.spec.ts. The last two use the browser project type check.

| Change | Failing case |
| --- | --- |
| Remove the transition override | Simple trade motion with reduce, both controls |
| Remove the opacity-only animation name | Simple trade motion with reduce, both panels |
| Apply the reduced rules to all users | Simple trade motion with no-preference, both panels and controls |
| Drop the Vite declarations | Four missing globals |
| Disable JavaScript imports | Two missing declaration errors |

**Pre-submission review.**

Compared the diff against main e5511e6, #89, UX section 4 and the focus and touch work in #222 and #229. Traced Sell, Set my price, Connect wallet, keyboard dismissal and focus return. Corrected the initial test before changing production CSS. Pausing playback in the test lets it inspect the original keyframes without timing a screenshot. Rechecked the final diff for the shared sheet and modal and verified that default motion remains intact. Kept strict TypeScript enabled and repeated all local checks after fixing the browser project configuration.

**Remaining work.**

Keep #89 open. Loading indicators, screen readers, real zoom, physical devices, app switching and performance need separate checks. Next is failed transfer guidance in History (#56). Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 45f9639 | e2e/tests/12-nova-wallet.spec.ts | src/index.css

## 2026-12-11 - Iteration 126, direct exit refusal guidance (#56)

After a confirmed direct exit refusal, the status explains how to check for coins again. It uses the existing Check again and Find my coins labels. The second step only applies if it is available. A missing reply keeps its own warning.

**Red run.**

Ran Vitest on src/pages/ExitRecovery.test.tsx. At 73346ef the receipt distinct filter had one failure and one pass. At d89134e the filter `receipt distinct|refused exit` had two failures and one pass. Both refusal cases received only "The network turned down this request." They expected the next steps, including "if available" when the next check finds a dispute. At d7ed144 the full copy suite rejected the long word "available". At f5457a6 the shorter wording check failed with "if available" instead of "if shown".

**Green run.**

All three focused cases passed. With "if shown", all 1,805 exit page and copy tests passed without changing the copy rules. The full suite passed 6,496 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 29 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Repeated all probes with the final wording. Each change failed a case in ExitRecovery.test.tsx and was restored before the full run.

| Change | Failing case |
| --- | --- |
| Remove the suggested actions | failed receipt distinct from payment |
| Remove the availability condition | dispute blocks the next check |
| Show the refusal on an unknown receipt | unknown receipt distinct from payment |
| Clear the result without reading the gate | dispute blocks the next check |

**Pre-submission review.**

Reviewed the full diff against main c1fcd94 and #56, including earlier refusal work in #228 and #230. Traced the exit receipt, the review and wallet prompt, the status and the read-only lookup. A dispute can block the lookup after a refusal. Added that failing case before editing the message. With an open gate the address can be checked again and the next step is review. With a closed gate the reason is shown. Both paths submit once. Rechecked the final diff after restoring probes. Signing and receipt classification are unchanged.

**Remaining work.**

Keep #56 open for the wider copy audit. Next is reduced motion in Simple and wallet setup (#89). The tests use fixtures and provide no live payment or release qualification. Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the latest file before release.

- TDD-red: 73346ef | src/pages/ExitRecovery.test.tsx | src/copy/exitRecovery.ts
- TDD-red: d89134e | src/pages/ExitRecovery.test.tsx | src/copy/exitRecovery.ts
- TDD-red: f5457a6 | src/pages/ExitRecovery.test.tsx | src/copy/exitRecovery.ts

## 2026-12-11 - Iteration 125, market finder and stacked tabs (#89)

The Favourites only label in the market finder now has a minimum height of 44 CSS px. On narrow screens the bottom tabs can scroll inside 40% of the current viewport height when enlarged labels stack. All four destinations remain available.

**Red run.**

With local Chrome and .env.ipfs.example, ran `playwright test --config=e2e/wallet-draft.config.ts -g "Market finder touch and reflow"`. All three cases failed at e9bcd85. At 320 CSS px the filter was 20 px high at normal text and 40 px at double text. At 400% text the bottom tabs intercepted the filter tap. At 67328ce all three failed again. The stacked tabs occupied 91.1% of the viewport.

**Green run.**

All three cases passed at 320 by 844 with 100%, 200% and 400% text. They check tab focus, finder bounds, touch sizes, search, a filter tap and Escape returning focus. The full suite passed 6,495 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 29 hosted, 17 static-site and one maintenance test. Both layout-only modules use the browser-test exception to the import check.

**Mutation probes.**

Each change failed the market finder case in 13-wallet-draft.spec.ts and was restored before the full run.

| Removed | Failing measurement |
| --- | --- |
| Minimum label height | Favourites only at 100% text |
| Tab height limit | At 400% text the tabs cover most of the screen and intercept the tap |
| Vertical scrolling | At 400% text the focused Trade tab is outside the viewport, ratio 0 |

**Pre-submission review.**

Reviewed the full diff against main b390ec0 and #89, the earlier #227 reflow work and #229 touch sizing. Traced the finder shared by Simple and Advanced, the label, search results and keyboard dismissal. The first failure at 400% came from shared mobile navigation. Added a failing check of the space it occupies and verified focus on all four links before changing the layout. Rechecked the final diff and the static site navigation tests. No changes to routes, filtering or trade logic.

**Remaining work.**

Keep #89 open. These Chrome tests simulate touch and change root text size. Actual browser zoom, mobile keyboards, physical devices, screen readers, app switching and performance need separate evidence. Next is guidance on direct exit payment refusal (#56). Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the current file before release.

- TDD-red: e9bcd85 | e2e/tests/13-wallet-draft.spec.ts | src/components/trading/MarketFinder.tsx
- TDD-red: 67328ce | e2e/tests/13-wallet-draft.spec.ts | src/components/layout/AppShell.tsx

## 2026-12-11 - Iteration 124, refused device removal (#56)

A refused device removal now directs the user to check which linked keys still have access. The existing note about keeping the key and backups appears once. Pending requests keep their own status check.

**Red run.**

Ran Vitest on src/pages/TradingAccounts.test.tsx with filter `refused removal|removal recovery visible`. At b45ed55 one case failed and one passed. At f0e1c80 two failed and one passed. Both refusal cases expected "check your linked keys" but received "The chain refused this request. Your key and backups were kept." The first full run at a85f20a then failed the copy check. It counted 27 device removal strings with jargon against the previous limit of 28.

**Green run.**

All three focused cases passed. Replacing chain with network let us tighten the jargon limit to 27. The combined page and copy run passed 1,833 tests. The full suite passed 6,495 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 26 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Restored each change before running the full suite.

| Change | Failing case |
| --- | --- |
| Remove the suggested check | helps check linked keys |
| Replace the refusal with a receipt | helps check linked keys |
| Repeat the retention note | keeps a refused removal distinct from a failed linked key lookup |
| Display a pending request as refused | keeps removal recovery visible |
| Remove the retention note | helps check linked keys |
| Restore chain in the refusal | copy.test.ts freezes how many strings in each deck use it |

**Pre-submission review.**

Reviewed the full diff against main dde2433 and #56, including the refusal guidance in #228 and #226. Traced the removal receipt and saved record through DeviceRemovalStatus and the linked keys page. The earlier message duplicated the retention note. Review also found that a failed lookup replaces Check for changes with Try again. Added the offline test before editing copy. Both paths reread access without another signature or removal. Rechecked the final diff with probes restored. No changes to permissions, storage or wallet calls.

**Remaining work.**

Keep #56 open. Exit recovery still needs guidance on a network refusal. Next is the open market finder on touch screens (#89). Fixture checks do not qualify a release deployment. Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the current file before release.

- TDD-red: b45ed55 | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: f0e1c80 | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts

## 2026-12-11 - Iteration 123, Simple trade touch targets (#89)

On touch devices the shared market controls, Simple trade form and wallet draft actions now have a minimum target of 44 by 44 CSS px. The rule also works with a mouse attached to a touch screen.

**Red run.**

In local Chrome with .env.ipfs.example, ran `playwright test --config=e2e/wallet-draft.config.ts -g "Simple trade touch targets"`. All three cases failed at a2fd451. At 320 px the finder measured 26 by 26, Buy and Sell were 40 high, the amount was 36 high, percentage buttons were 34 high and Check again was 16 high. Review found more undersized controls. All three cases failed again at 91d14fc. The market selector was 25 high, the price guard 32, the draft disclosure and link 20, Save 38 and the file input 26.

**Green run.**

All three cases passed at 320 and 768 px with normal text and 390 px with double text. They check both dimensions, horizontal bounds, opening and closing the draft and tapping Sell and Buy. The full suite passed 6,493 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 26 hosted, 17 static-site and one maintenance test. The two layout-only files use the browser-test exception to the import check.

**Mutation probes.**

Each change failed the 320 px Simple trade touch targets case in 13-wallet-draft.spec.ts and was restored before the full run.

| Removed | Failing measurements |
| --- | --- |
| Market bar scope | Selector, finder width and height, Simple and Advanced |
| Simple form scope | Both tabs, amount, price check, readiness check, percentage shortcuts, Max, price guard and both view actions |
| Draft scope | Disclosure, market link, save and file input |
| Link selector alone | Market link height |

**Pre-submission review.**

Reviewed the full diff against main 8943772, #89, the #225 wallet targets and #227 large-text reflow. Traced the shared market bar, Simple and Advanced boundary, trade sides, price and readiness checks, amount shortcuts and wallet draft. Added failing checks for the selector, guard and expanded draft before changing styles. Rechecked the final diff and reran the earlier reflow tests. The rule uses the existing coarse-pointer query. It leaves mouse-only sizing, checkbox appearance and trade logic unchanged.

**Remaining work.**

Keep #89 open. These Chrome checks simulate touch. Physical devices, screen readers, app switching, actual browser zoom and performance still require evidence. Next is guidance after device removal is refused (#56). Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the current file before release.

- TDD-red: a2fd451 | e2e/tests/13-wallet-draft.spec.ts | src/pages/Trade.tsx
- TDD-red: a2fd451 | e2e/tests/13-wallet-draft.spec.ts | src/index.css
- TDD-red: 91d14fc | e2e/tests/13-wallet-draft.spec.ts | src/pages/Trade.tsx
- TDD-red: 91d14fc | e2e/tests/13-wallet-draft.spec.ts | src/index.css

## 2026-12-11 - Iteration 122, next steps for refused transfers (#56)

When the network refuses a transfer, the status now suggests checking the wallet balance in Funds and reviewing the amount. It retains the possible fee warning. The same message appears when the user reopens a saved refusal. It makes no claim about the cause.

**Red run.**

At fc955c4, Vitest on AddFunds.flow.test.tsx reported one failure and one pass. At 5b4bf6d, running that file with Transfer.recovery.test.tsx and filter `definitively refused|uncertain send|restored refusal|bounded read-only` reported two failures and two passes. Both refusals expected "Check your wallet balance in Funds and review the amount" but received only "The network refused this transfer. A network fee may still apply."

**Green run.**

All four focused cases passed. The full suite passed 6,493 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 23 hosted, 17 static-site and one maintenance test.

**Mutation probes.**

Restored each change before running the full suite.

| Change | Test that failed |
| --- | --- |
| Drop the suggested check | definitively refused amount and restored refusal |
| Remove the possible fee warning | definitively refused amount |
| Give an unknown result the refusal message | uncertain send |
| Point View Funds to the deposit form | definitively refused amount |

**Pre-submission review.**

Reviewed the full diff against main 73d2eb4, #56 and the balance guidance in #226. Traced TransferResult, DepositRecovery and the wallet balance in Funds. The first pass identified a second entry after reload, so the restored refusal test failed before the shared copy changed. Verified that returning preserves the amount and acknowledging the saved result does not submit again. Exchange refusals keep their own wording. Uncertain sends and unsuccessful lookups retain their unresolved status. Rechecked the final diff after restoring probes.

**Remaining work.**

Keep #56 open for the broader copy audit, including guidance when device removal is refused. Next are Simple touch targets (#89). The browser and component checks use fixtures. They do not qualify the release network. Used the repository UX learnings because the maintained Mitrio file was absent. Obtain the current file before release.

- TDD-red: fc955c4 | src/pages/AddFunds.flow.test.tsx | src/copy/transferProgress.ts
- TDD-red: 5b4bf6d | src/pages/Transfer.recovery.test.tsx | src/copy/transferProgress.ts

## 2026-12-11 - Iteration 121, Simple trade at large text sizes (#89)

On Simple, the amount and coin can move to separate lines. The side tabs, shortcuts and market controls wrap as text grows. The view switch scales with text. The wallet button and open draft picker stay inside the phone width.

**Red run.**

In Chrome with .env.ipfs.example, ran `playwright test --config=e2e/wallet-draft.config.ts -g "Simple trade reflow"`. Both sizes failed at 42937d2 and 4945d6d. At 200% text the open file picker widened the 320 CSS px page to 604 px. At 400% the page already measured 562 px before opening the draft. The amount scrolled and Advanced stayed at 13 px. After fixing the trade area, the page still measured 562 px. At 05000bf the dedicated header assertion failed with Connect wallet ending at 411 px.

The first CI layout run on b1c90ab stranded the missing day summary at 390 px and 200% text. Varying selector widths locally did not reproduce it. At cf18f0c the same row check failed with 0.12em spacing on Advanced. Kept the original default metrics check as well.

**Green run.**

Both focused Chrome cases and the day summary case passed after grouping Last with the missing summary. Repeated all local checks after the fix. The full suite passed 6,492 tests in 289 files. TypeScript, guards and build passed with the existing chunk warning. Local Chrome passed 67 layout, 23 hosted, 17 static-site and one maintenance test. The four layout-only modules use the browser-test exception to the import check.

**Mutation probes.**

The first four changes failed the 400% case in 13-wallet-draft.spec.ts. The last failed market-summary.spec.ts. All were restored before the full run.

| Change | Failing measurement |
| --- | --- |
| Restore the single header action row | Connect wallet right edge |
| Force amount and coin onto one line | Amount field overflow |
| Restore the original file label and input widths | Open draft width |
| Remove the relative text size | Advanced font size |
| Ungroup Last and the missing day summary | Wider labels at 390 px and 200% text |

Reverting the label alone still passed. Reverting both file widths reproduced the problem.

**Pre-submission review.**

Compared with main 1a89059 and #89, including wallet entry and focus from #225 and #222 and the draft handoff. Reviewed Simple amount entry, side and view controls, the shared market bar and header and keyboard access to the file picker. Isolated residual header overflow with a failing measurement before fixing it. Rechecked the diff after restoring probes. Rechecked the CI fix against the market bar with and without day data. With data the wrapper uses display contents. No changes to transfer, signing or draft handling.

**Remaining work.**

Keep #89 open. These tests change root text size in local Chrome. They do not qualify actual browser zoom, physical devices, app switching, screen readers or performance. At normal size Check again measured 16 px high and Buy and Sell were 40 px high, below the 44 px target. Next is network refusal guidance for transfers (#56).

- TDD-red: 4945d6d | e2e/tests/13-wallet-draft.spec.ts | src/pages/Trade.tsx
- TDD-red: 4945d6d | e2e/tests/13-wallet-draft.spec.ts | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 4945d6d | e2e/tests/13-wallet-draft.spec.ts | src/features/simpleTrade/WalletDraftFile.tsx
- TDD-red: cf18f0c | e2e/layout/market-summary.spec.ts | src/pages/Trade.tsx
- TDD-red: 05000bf | e2e/tests/13-wallet-draft.spec.ts | src/components/layout/Header.tsx

## 2026-12-11 - Iteration 120, next steps after a refused order (#56)

Simple links to Funds after a balance refusal and keeps the amount available for editing. A closed or unknown pair leads to Markets. A halt across the exchange asks the user to check back. Price, amount, step and expiry refusals say what to review. A saved rejection suggests a balance and amount check without inferring the cause. A lost response still points only to History.

**Red run.**

With .env.example, ran Vitest on SimpleTrade, messages, OrderRecovery and destinationNames at c8da91e. 18 failed and 106 passed. The result had no link named Funds or Markets, the halt used the closed-pair message and the saved refusal lacked a balance check. At ed03a5f, including copy and orderFailure, seven tests failed. The first link displaced Try again for both sides, the legacy halt still suggested another pair and the zero price and amount sentences exceeded the reading limit.

**Green run.**

All 1,932 focused tests and 6,492 Vitest tests across 289 files passed. TypeScript, yarn guards and yarn build passed with the existing chunk-size warning. Local Chrome passed 67 layout, 21 hosted, 17 independent static-site and one maintenance test. Rendered refusal coverage uses local fixtures.

**Mutation probes.**

Restored each deliberate break after observing the named Vitest failure.

| Restored change | Failing test (substring) |
| --- | --- |
| Remove ZeroPrice guidance | gives a concrete remedy for ZeroPrice |
| Remove PriceNotOnTick guidance | gives a concrete remedy for PriceNotOnTick |
| Remove ZeroQty guidance | gives a concrete remedy for ZeroQty |
| Remove QtyNotOnLot guidance | gives a concrete remedy for QtyNotOnLot |
| Remove AlreadyExpired guidance | gives a concrete remedy for AlreadyExpired |
| Remove InsufficientFunds guidance | gives a concrete remedy for InsufficientFunds |
| Remove VenueHalted guidance | gives a concrete remedy for VenueHalted |
| Remove MarketDisabled guidance | gives a concrete remedy for MarketDisabled |
| Remove UnknownMarket guidance | gives a concrete remedy for UnknownMarket |
| Lose the legacy halt | keeps a legacy halt |
| Lose the legacy balance check | says a failure plainly |
| Route balance checks to Add funds | points a refused buy to the right place for InsufficientFunds |
| Route unavailable pairs to Funds | points a refused sell to the right place for UnknownMarket |
| Trust an ambiguous refusal name | keeps a lost response unknown |
| Remove amount editing | points a refused sell to the right place for InsufficientFunds |
| Remove the saved refusal remedy | gives a next check |
| Hardcode Funds in recovery | refused order report |

**Pre-submission review.**

Reviewed the full diff against main 805a37a, #56 and the History guidance in #223. Traced buy and sell from confirmation through result, the Advanced fallback, saved node reports and ambiguous replies. Added failing checks for lost editing access and the legacy halt. Restored the editable amount without resubmission, separated the halt and simplified both zero-value instructions. Rechecked the restored diff and all tests. No change to signing, submission or the classification of uncertain outcomes.

**Remaining work.**

The wider vocabulary and refusal review remains open. These fixtures do not qualify a live deployment. Next is large-text reflow on the Simple trade page (#89).

- TDD-red: c8da91e | src/features/simpleTrade/messages.test.ts | src/copy/simpleTrade.ts
- TDD-red: c8da91e | src/features/simpleTrade/messages.test.ts | src/lib/trade/orderFailure.ts
- TDD-red: c8da91e | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: c8da91e | src/components/trading/OrderRecovery.test.tsx | src/copy/orderRecovery.ts
- TDD-red: ed03a5f | src/features/simpleTrade/messages.test.ts | src/lib/trade/orderFailure.ts
- TDD-red: ed03a5f | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx

## 2026-12-11 - Iteration 119, wallet setup on small touch screens (#89)

Connect wallet keeps the two wallet links, Close, I have one now and More ways to add a key at least 44 CSS px high. The panel scrolls from the top on a short landscape screen. At large text sizes the instructions wrap and the buttons leave room for their labels. A background check of trading availability now reports failure beside its retry button. It no longer tells a visitor that a trade was not sent when they have only opened the page. Other query notices still appear, below active dialogs.

**Red run.**

With .env.ipfs.example and Chrome, ran `playwright test --config=e2e/wallet-draft.config.ts -g "wallet setup touch targets"`. At 4160bf4 and 97f7014 all four cases failed. At 320 CSS px Close was 36 by 36, links were 20 high, recheck was 40 high and More ways was 16 high. Large text pushed actions beyond 320 px. At 820 by 420 Close was above the visible area. The second checkpoint measured against the requested screen even when content widened the layout.

At 6feef75, `vitest run src/providers/QueryNotices.test.tsx` reported one failure and one pass. The readiness poll raised "Your trade was not sent" while the page already showed the failed check. With that fixed, a separate market notice still intercepted Close. At 30c3fd6 the expanded browser run had two failures and three passes. The landscape tap timed out behind the market notice. At 320 by 568 with 400% text both Copy the market link and I have one now were taller than the screen.

**Green run.**

Five focused browser cases and 69 focused unit tests passed. The full Vitest suite passed 6,470 tests in 289 files. TypeScript, yarn guards and yarn build passed with the existing chunk-size warning. Local Chrome passed 67 layout, 21 hosted app, 17 independent static-site and one maintenance test. The three layout-only modules have the repository’s browser-test exception to the import check. Their failing measurements preceded the class changes.

**Mutation probes.**

All changes below were caught and restored before the full run. The first two cases use QueryNotices.test.tsx. The other cases use wallet setup touch targets in 12-nova-wallet.spec.ts.

| Restored change | Failing check |
| --- | --- |
| Show the poll error globally again | explains a failed background readiness check |
| Silence every query error | keeps global feedback for other failed queries |
| Remove the minimum sizes | 320x844 at 100%, separate failures for Close, Nova Wallet, SubWallet, recheck and More ways |
| Center an oversized panel vertically | 820x420, Close out of reach |
| Remove viewport bounds | 320x844 at 400%, dialog and Close outside the screen |
| Scale button padding with text | 320x568 at 400%, Copy the market link and recheck outside the screen |
| Allow the notice stack above the dialog | 820x420, notice intercepts Close |
| Remove word wrapping | 320x844 at 400%, horizontal overflow |

**Pre-submission review.**

Reviewed the full diff against main e049a20, #89, the wallet market link in #219 and dialog focus in #222. Traced the missing-wallet path, recheck, optional key import, keyboard navigation, shared modal and query notices. Review reproduced two notices intercepting Close and oversized buttons on a shorter phone. Added failing checks before fixing both. Verified that Simple, Set my price and Advanced display readiness inline, that other query failures still notify and that order submission and signing are unchanged. Rechecked the final diff and browser results after restoring the probes.

**Remaining work.**

Keep #89 open. These are local Chrome measurements of simulated touch screens and text scaling. Actual browser zoom, physical wallets, app switching, screen readers, reduced motion and representative-phone performance need separate evidence. Next is clearer guidance for known order refusals in Simple and saved trade recovery (#56).

- TDD-red: 4160bf4 | e2e/tests/12-nova-wallet.spec.ts | src/features/connect/ConnectWallet.tsx
- TDD-red: 4160bf4 | e2e/tests/12-nova-wallet.spec.ts | src/ui/index.tsx
- TDD-red: 97f7014 | e2e/tests/12-nova-wallet.spec.ts | src/ui/index.tsx
- TDD-red: 6feef75 | src/providers/QueryNotices.test.tsx | src/providers/Providers.tsx
- TDD-red: 6feef75 | src/providers/QueryNotices.test.tsx | src/core/hooks/useOrderReadiness.ts
- TDD-red: 30c3fd6 | e2e/tests/12-nova-wallet.spec.ts | src/providers/Providers.tsx
- TDD-red: 30c3fd6 | e2e/tests/12-nova-wallet.spec.ts | src/features/connect/ConnectWallet.tsx
- TDD-red: 30c3fd6 | e2e/tests/12-nova-wallet.spec.ts | src/features/connect/WalletMarketLink.tsx

## 2026-12-11 - Iteration 118, taking a followed order to another browser (#92)

In Simple, open Waiting trades, follow an order and save its reference from Order reference file. In another browser, choose the file with the same wallet, network and pair. Review the ID and confirm before replacing a follow. Check past order then uses the new browser’s sources. Without an index, the order ID and Order History link are still available.

The unencrypted file contains a format tag, the public wallet key, genesis hash, pallet, venue ID, pair and decimal order ID. Keep it private. It carries no keys for signing, order terms, result, stop request or service address. Loading it starts no query or trade.

**Red run.**

With .env.example, ran `node_modules/.bin/vitest run src/features/simpleTrade/WaitingTrades.test.tsx` at 4719995. 15 failed and 62 passed. The tests reported "Unable to find an element with the text: Order reference file". Chrome also failed to find that section in `playwright test --config=e2e/layout.config.ts -g 'moves a followed order'`. At b9d1702 all 18 new cases failed, including a file read during a wallet change and a browser without an index.

The first implementation passed the flow tests but copy.test.ts flagged "open order" in the file label. At 6d6ea5b the combined run failed 19 tests, including "Unable to find a label with the text of: Choose order file". The new label passes the existing copy check. At 6f2ddeb three review tests failed and 79 passed. Dismissing a preview left its confirmation in the document, the replacement warning implied a change to the order itself, and the preview did not explain that it sends no trade or stop.

**Green run.**

The two focused Vitest files passed 1,871 tests. The full suite passed 6,468 tests in 288 files. TypeScript, yarn guards and yarn build passed. The existing chunk-size warning remains. Local Chrome passed 67 layout tests, 16 hosted-app tests, 17 independent static-site tests and one maintenance test. The new case downloaded a real file and opened it in a fresh 320 CSS px browser context at 200% text after the waiting row disappeared. It checked keyboard selection, 44 CSS px targets, explicit confirmation and reload.

**Mutation probes.**

All 26 deliberate changes failed and were restored before the full run. The last probe used Chrome. The others used WaitingTrades.test.tsx.

| Restored change | Failing test (substring) |
| --- | --- |
| Include an outcome in the download | carries only the scoped ID |
| Remove the privacy warning | carries only the scoped ID |
| Follow before confirmation | carries only the scoped ID |
| Round a 64-bit ID through Number | requires a choice before replacing |
| Keep a different manual ID after confirmation | reads a pre-update tab key |
| Lose the previous tab key | reads a pre-update tab key |
| Accept additional fields | rejects a mismatched or unsafe signed request |
| Skip the format check | rejects a mismatched or unsafe format |
| Skip the wallet check | rejects a mismatched or unsafe wallet |
| Skip the network check | rejects a mismatched or unsafe network |
| Skip the pallet check | rejects a mismatched or unsafe pallet |
| Skip the venue check | rejects a mismatched or unsafe venue |
| Skip the pair check | rejects a mismatched or unsafe pair |
| Allow an out-of-range ID | rejects a mismatched or unsafe overflow |
| Accept zero | rejects a mismatched or unsafe zero |
| Read an oversized file | drops an old read after another choice |
| Let an older file overwrite a new choice | drops an old read after another choice |
| Prevent choosing the same file again | clears a preview on malformed |
| Hide a failed download | keeps an imported number without an index |
| Drop focus on confirmation | keeps an imported number without an index |
| Leave a preview after following a live row | clears the preview when another live |
| Keep a dismissed preview | drops an unconfirmed order |
| Omit the read-only explanation | reads a pre-update tab key |
| Imply replacement of a real order | requires a choice before replacing |
| Require an index to import a reference | keeps an imported number without an index |
| Shrink the picker to 20 CSS px | moves a followed order into a fresh phone browser |

**Pre-submission review.**

Reviewed the full diff against main 3c9c432 and #92. Traced the tab key from #213, earlier terms and signed outcome checks from #215 and #217, and the touch controls from #220. The file only supplies an ID to the existing lookup. Rechecked wallet and pair changes, invalid and oversized files, late reads, maximum unsigned 64-bit IDs, manual lookup, storage, no index and pending stops. Review found the ambiguous replacement warning and stale dismissed preview. Added failing tests, cleared pending choices on dismissal, explained the effect and checked the exact name after a late read. Repeated the review on the restored diff. The stop journal, order verification, trading and venue code are unchanged.

**Remaining work.**

Keep #92 open. An order reference cannot resolve a lost stop receipt or show live amounts held. Missing records stay unknown. Live fill and cancel races, independent review and release wallet and browser qualification remain open. Next is the mobile wallet setup touch targets under #89.

- TDD-red: 4719995 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/FollowedOrderPanel.tsx
- TDD-red: 4719995 | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts
- TDD-red: 4719995 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/OrderReferenceFile.tsx
- TDD-red: 4719995 | e2e/layout/waiting-outcome.spec.ts | src/features/simpleTrade/OrderReferenceFile.tsx
- TDD-red: b9d1702 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/OrderReferenceFile.tsx
- TDD-red: 6d6ea5b | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts
- TDD-red: 6f2ddeb | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/OrderReferenceFile.tsx
- TDD-red: 6f2ddeb | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts

## 2026-12-11 - Iteration 117, Funds and History in Help and recovery (#56)

Help and recovery now use the same Funds, History and Send to wallet names as navigation. A waiting or priced trade points to View Order History. Advanced uses the list names from History. A refused send suggests checking the amount and balance in Funds. When the reply is unclear, check History before sending more coins. The saved request links to the withdrawals list.

**Red run.**

With .env.example loaded, ran `node_modules/.bin/vitest run src/copy/destinationNames.test.ts src/pages/Transfer.gate.test.tsx` at afae3aa. 17 failed and 34 passed. The rename test reported "expected 'Open Funds' to contain 'Balances'" and the saved send had no link named /History/. Node history stayed distinct.

At dfe6506 added the Trade.pro, WaitingTrades, messages, SetPriceTrade and copy tests to the run. 40 failed and 1,945 passed. Advanced had no Order History button with the list's capitalization, waiting trades linked as Check my trades, a refused send lacked a balance check and Simple still said Check your history. During implementation the copy checks caught "jargon open order" and "hard to read: 1.75 syllables a word". At ef66c3d the waiting-trades test also failed to find View Order History. Shortened the links to View Order History and View History. The checks and word list stayed intact.

**Green run.**

The focused run passed all 1,985 tests. With .env.example loaded, the full Vitest suite passed 6,437 tests in 288 files. TypeScript, yarn guards and yarn build passed. The build retained the large-chunk warning. Local Chrome passed 66 layout tests, 16 hosted wallet and practice tests, 17 independent static-site tests and one maintenance test. These included offline Help search, risk pages at three widths, order lookup and wallet file controls.

**Mutation probes.**

Reverted each changed message separately and ran destinationNames.test.ts. The last probe changed the link target and ran Transfer.gate.test.tsx. All 35 changes failed a test and were restored before the full run.

| Restored change | Failing test (substring) |
| --- | --- |
| Revert collect.afterReview | checked collection |
| Revert collect.uncertain | uncertain collection |
| Revert collect.checkedCall | confirmed collection call |
| Revert collect.partial | partial collection |
| Revert help.action (held coins in Help) | held coins in Help |
| Revert help.body (waiting trade guidance) | waiting trade guidance |
| Revert help.action (waiting trade action) | waiting trade action |
| Revert help.body (wallet send guidance) | wallet send guidance |
| Revert history.sections | section navigation |
| Revert history.lists | list navigation |
| Revert history.tradeList | trade list |
| Revert history.orderList | order list |
| Revert history.historyList | export list heading |
| Revert lost reply risk | lost reply risk |
| Revert orderRecovery.history | saved trade action |
| Revert orderRecovery.resting | resting order report |
| Revert orderRecovery.filled | filled order report |
| Revert orderRecovery.closed | closed order report |
| Revert pricedOrder.orders | priced order action |
| Revert sendToWallet.savedHere | return to saved send |
| Revert sendToWallet.pending | uncertain send |
| Revert sendToWallet.refused | refused send |
| Revert sendToWallet.writeAfter | unsaved send reply |
| Revert shell.runtimeReview | network change |
| Revert simpleTrade.unknownResult | uncertain Simple trade |
| Revert simpleTrade.viewHistory | Simple result action |
| Revert terminal.orderHistory | Advanced orders |
| Revert terminal.tradeHistory | Advanced trades |
| Revert transferProgress.refused | refused transfer |
| Revert transferProgress.unknown | uncertain transfer |
| Revert transferProgress.activity | transfer list |
| Revert transferProgress.funds | transfer balance |
| Revert waitingTrades.pastNoIndex | waiting trade file |
| Revert waitingTrades.history | waiting trade action |
| Route saved sends to deposits | restores a saved send on entry |

**Pre-submission review.**

Reviewed the full diff against main c1152ee, #56, the view names in #221 and the following and lookup flows from #213 and #215. Traced Help links, Simple outcomes, both order lookup paths, Advanced list buttons, collection and saved sends. Review found two links called Check my trades that went to Order History, duplicate list names and a refusal with no remedy. Added the failing cases before changing those messages. Rechecked the final diff, including uncertain replies, the separate node history wording and the saved-send href. The default risk text and export headings are unchanged. No transaction, routing, copy guard or verification policy changed.

**Remaining work.**

The wider vocabulary and refusal audit and independent usability checks remain open under #56. Local Chrome does not qualify release-testnet trading or physical devices. Next is a portable, read-only followed-order reference under #92.

- TDD-red: afae3aa | src/copy/destinationNames.test.ts | src/copy/collect.ts
- TDD-red: afae3aa | src/copy/destinationNames.test.ts | src/copy/help.ts
- TDD-red: afae3aa | src/copy/destinationNames.test.ts | src/copy/orderRecovery.ts
- TDD-red: afae3aa | src/copy/destinationNames.test.ts | src/copy/sendToWallet.ts
- TDD-red: afae3aa | src/copy/destinationNames.test.ts | src/copy/simpleTrade.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/history.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/legal.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/pricedOrder.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/sendToWallet.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/shell.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/terminal.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/transferProgress.ts
- TDD-red: dfe6506 | src/copy/destinationNames.test.ts | src/copy/waitingTrades.ts
- TDD-red: afae3aa | src/pages/Transfer.gate.test.tsx | src/copy/transferProgress.ts
- TDD-red: dfe6506 | src/pages/Transfer.gate.test.tsx | src/copy/sendToWallet.ts
- TDD-red: dfe6506 | src/pages/Trade.pro.test.tsx | src/copy/terminal.ts
- TDD-red: dfe6506 | src/features/simpleTrade/messages.test.ts | src/copy/simpleTrade.ts
- TDD-red: ef66c3d | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts

## 2026-12-11 - Iteration 116, keyboard focus in the wallet dialog (#89)

Opening Connect wallet with the keyboard moves focus into the dialog. Tab and Shift+Tab stay inside. Escape closes the current dialog and returns focus to its opener. If setup removes the selected action or disables it while waiting for a wallet, keyboard navigation stays in the dialog. Wallet dialogs and transaction sheets now share the same keyboard behavior.

**Red run.**

At 293ae30 four modal unit tests failed on entry, reverse Tab, nested Escape and focus return. Chrome also found focus outside Get a wallet immediately after opening. At 67dc144 Escape reached the parent of a pending sheet, reverse Tab skipped its collapsed details summary, and Chrome lost focus when More ways to add a key disappeared. At 5aeab15 StrictMode moved focus off the password input and closing a wallet step with a removed trigger left the underlying review without focus. At 3d5c1a7 Chrome lost focus while the selected Nova button waited for the simulated wallet. Observing only the page body missed the interval between disabling the button and the browser delivering blur. Ran the UI Vitest files and the Nova Playwright fixture.

**Green run.**

6,401 Vitest tests in 287 files passed, along with TypeScript, repository guards and the production build. All 16 hosted-app Chrome tests and 66 layout tests passed. The wallet tests covered keyboard open and close, both tab directions, removing the setup action, and a pending wallet selection. Unit tests also covered nested dismissal, password autofocus, collapsed details, and returning focus when the opener has gone or a new screen has already taken focus. Sixteen deliberate mutations were caught and restored. The build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test (unique substring) |
| --- | --- |
| Skip initial focus | moves focus into the wallet |
| Drop keyboard trapping | cycles from either end |
| Let reverse Tab escape from the first button | cycles from either end |
| Let forward Tab escape from the last button | cycles from either end |
| Include disabled buttons in the cycle | cycles from either end |
| Bubble Escape from a pending dialog | keeps Escape in a pending sheet |
| Skip the inner Escape action | keeps the parent open |
| Omit the details summary | closed details summary |
| Include controls inside collapsed details | closed details summary |
| Skip return to the opener | after closing with the close button |
| Restore focus during StrictMode effect cleanup | under StrictMode |
| Lose focus when the underlying trigger is gone | if the initiating control disappears |
| Steal focus from the new screen | on the next screen |
| Leave focus on the page when the action disappears | when the current setup action disappears |
| Wait for the deferred blur of a disabled wallet button | before the browser delivers |
| Ignore a disabled attribute change without replacing the button | before the browser delivers |

**Pre-submission review.**

Reviewed the complete diff against main 366b6b7, #89, the connection sheet from #219 and waiting-order focus from #220. Traced the shared panel through Connect wallet, Unlock, settings, cancel confirmation and transaction sheets. Review reproduced lost focus on removed and disabled controls, StrictMode password autofocus and returning from a replaced trigger. Added failing tests before the fixes. A browser mutation that waited for blur sometimes passed because a later render also ran the focus check. At b04b3c1 an isolated disabled-button test caught that mutation deterministically and caught ignoring the disabled attribute. Rechecked effect cleanup, the underlying dialog, focus arriving on a new screen, the restored diff and both browser suites.

**Remaining work.**

QUAL-2 remains open. The Chrome wallet provider is a local fixture. Physical devices, screen-reader sessions, mobile app switching and representative-phone performance measurements still require evidence. The next iteration covers Funds and History wording in Help and recovery (#56).

- TDD-red: 293ae30 | src/ui/Modal.test.tsx | src/ui/index.tsx
- TDD-red: 293ae30 | src/ui/Modal.test.tsx | src/ui/DialogPanel.tsx
- TDD-red: 67dc144 | src/ui/Sheet.test.tsx | src/ui/Sheet.tsx
- TDD-red: 67dc144 | src/ui/Sheet.test.tsx | src/ui/DialogPanel.tsx
- TDD-red: 67dc144 | e2e/tests/12-nova-wallet.spec.ts | src/ui/DialogPanel.tsx
- TDD-red: 5aeab15 | src/ui/Modal.test.tsx | src/ui/DialogPanel.tsx
- TDD-red: 3d5c1a7 | e2e/tests/12-nova-wallet.spec.ts | src/ui/DialogPanel.tsx

## 2026-12-11 - Iteration 115, shared view names and draft replacement warnings (#56)

When handing a draft from Simple to Advanced, the warning now describes the draft that will actually be replaced. A saved sell draft survives a buy handoff and vice versa. The warning includes changes to price, amount, order type, time in force, post only and expiry. Wallet instructions, review settings and the chosen-price handoff now use the same view names as the toggle. The handoff guidance also uses the button’s own label.

**Red run.**

At b41c4c7 all 13 view-name tests failed. Changing the names in TERMS left the original view names in 11 messages across four decks. Changing the action label separately also left the old label in both notices. During review, at 93bfdf3 five route tests failed. A sell handoff warned that an existing buy draft would be replaced, even though applying the sell draft kept the buy draft. A same-side change to just the order type, time in force, post only or expiry produced no warning. Ran viewNames.test.ts and Trade.drafts.test.ts using Vitest with the example configuration.

**Green run.**

6,391 Vitest tests in 286 files passed, along with TypeScript, repository guards, the production build and all 13 Chrome checks in the hosted-app fixture. Compared all 11 default English strings against main and found exact matches. At 1280 CSS px the browser opened both Advanced forms, edited a sell-only option, then exercised the buy and sell handoffs. The sell option reset only on applying its new draft. The first local hosted run used the development example and its exit check could not find the recovery form. Re-running the entire suite with the CI profile from .env.ipfs.example passed. The production build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| Retype the wallet instructions’ view name | wallet browser instructions uses the current view name |
| Retype the review-setting destination | review setting uses the current view name |
| Reconstruct the full view label | review setting scope uses the current view name |
| Retype the mandatory-review view | mandatory review uses the current view name |
| Retype the introduction’s view | draft introduction uses the current view name |
| Retype the source view | draft source uses the current view name |
| Retype the replacement view | draft replacement uses the current view name |
| Retype the edits view | draft edits uses the current view name |
| Retype the handoff button’s view | handoff button uses the current view name |
| Retype the back button’s view | return button uses the current view name |
| Reconstruct the handoff label in the first notice | names the handoff button when its wording changes independently of the view name |
| Reconstruct it in the replacement notice | names the handoff button when its wording changes independently of the view name |
| Always check the buy draft | keeps the opposite Advanced draft on Back and after applying a handoff |
| Always check the sell draft | warns before replacing the destination draft's amount alone |
| Ignore the amount | warns before replacing the destination draft's amount alone |
| Ignore the price | warns before replacing the destination draft's price alone |
| Ignore the market order type | warns before replacing the destination draft's market type alone |
| Ignore the time in force | warns before replacing the destination draft's time in force alone |
| Ignore post only | warns before replacing the destination draft's post only alone |
| Ignore expiry | warns before replacing the destination draft's expiry alone |
| Warn for an absent draft | keeps the opposite Advanced draft on Back and after applying a handoff |
| Warn for an explicitly cleared option | keeps the handoff quiet when the destination draft is back at its defaults |
| Carry the previous expiry into the new limit draft | keeps same-side sell terms on Back and replaces them on Use draft |
| Restore the original cross-side warning in the desktop browser | the draft handoff warns for the side it replaces and preserves the other side |

**Pre-submission review.**

Reviewed the full diff against main c9e05e6, A2, the mobile wallet flow from #219 and the per-side Advanced draft state introduced at e78258f. Traced the toggle, wallet instructions, review preference, Set my price editor, Back and Use draft actions. The existing replacement check scanned amounts and prices on both sides while applying a handoff overwrote only one side, including its order options. Fixed the false warning and missing warnings test-first. Rechecked both sides on the final diff, pristine and cleared drafts, edit cancellation, accepted handoff and preservation of the opposite draft. The test-only name substitutions are isolated from the shipping copy. All 24 mutations were restored.

**Remaining work.**

A2 stays open for the wider vocabulary and remedy audit, including references to Funds and History in help and recovery instructions. The next iteration covers keyboard focus on opening, navigating and closing the wallet dialog (#89).

- TDD-red: b41c4c7 | src/copy/viewNames.test.ts | src/copy/connectWallet.ts
- TDD-red: b41c4c7 | src/copy/viewNames.test.ts | src/copy/orderOptions.ts
- TDD-red: b41c4c7 | src/copy/viewNames.test.ts | src/copy/priceDraft.ts
- TDD-red: b41c4c7 | src/copy/viewNames.test.ts | src/copy/pricedOrder.ts
- TDD-red: 93bfdf3 | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx

## 2026-12-11 - Iteration 114, following waiting orders with touch and keyboard (#89)

Simple gives the waiting-trades toggle, Follow order and both saved-order actions a touch target of at least 44 CSS px. Use order and Forget order follow the reader’s text size. Forgetting returns keyboard focus to the expanded waiting-trades toggle. If storage cannot remove the order, focus stays on Forget order so the user can retry.

**Red run.**

At f63514c the Chrome phone checks measured Show waiting trades and Follow order at 36 CSS px high and Forget order at 38. The target is 44. At ee2db1e the waiting-trades unit test found focus on the document body after forgetting. The initial enlarged-label fixture lacked an index, so it could not display Use order. At 2fc3ecc the fixture used the local index path and Chrome measured Use order at 38 CSS px. Once target sizes passed, the same test measured its label at 13 px with 200% text, below the expected 26 px. Commands: the waiting-trades Vitest file and history-touch.spec.ts under the layout Playwright config.

**Green run.**

6,370 Vitest tests in 285 files, TypeScript, repository guards, the production build and all 66 local Chrome layout checks passed. The phone fixture followed an order, reloaded, removed its live row and forgot the saved order by keyboard. Both saved actions stayed within a 320 CSS px viewport at 200% and 400% text. The waiting-trades unit tests covered a storage failure and retry, separate manual lookups and scope changes. Six deliberate mutations failed their regression tests and were restored. The build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test (name or unique substring) |
| --- | --- |
| Leave the panel toggle at desktop height | shows and hides waiting trades |
| Leave the live follow button at desktop height | follows a waiting order by touch |
| Exclude the saved-order buttons from the touch floor | forgets a saved order by keyboard |
| Keep saved action labels at a fixed pixel size | saved order actions grow |
| Drop focus after a successful removal | returns keyboard focus |
| Move focus away when removing the saved order fails | retries a failed removal |

**Pre-submission review.**

Reviewed the full branch against main at 648c1f9, #89, the followed-order flow from #213 and the history controls from #218. Review found that successful removal lost keyboard focus and saved-action labels used fixed pixels. Added failing tests before fixing both. Checked successful and failed removal, access with and without an index, reload after an order leaves the list, scope changes, disabled management and the separate stop action. The CSS targets the follow controls and saved-order buttons. After restoring the probes, checked the final component, fixture and stylesheet diffs, then ran the complete suites.

**Remaining work.**

QUAL-2 stays partial. Live screen-reader sessions, supported physical devices, full browser zoom and representative-phone performance measurements remain open. The next iteration covers shared view names in the wallet instructions, draft handoff and review settings (#56).

- TDD-red: f63514c | e2e/layout/history-touch.spec.ts | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: f63514c | e2e/layout/history-touch.spec.ts | src/features/simpleTrade/FollowedOrderPanel.tsx
- TDD-red: f63514c | e2e/layout/history-touch.spec.ts | src/index.css
- TDD-red: ee2db1e | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: ee2db1e | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/FollowedOrderPanel.tsx
- TDD-red: 2fc3ecc | e2e/layout/history-touch.spec.ts | src/index.css

## 2026-12-11 - Iteration 113, mobile wallet market handoff (#57)

On a phone, the Get a wallet sheet offers a link to the current market in Simple when no usable wallet is available. Copy the link and paste it into the wallet browser. If clipboard permission is denied, the link supports manual copying and opens in a separate tab. The connection sheet and the existing draft-file flow share the same market URL. On hash-routed releases that URL retains the release directory and drops the outer query. The spending amount and side remain in the optional draft file.

**Red run.**

At 22c2c68 two connection-sheet tests failed to find the market link. At f0326cd local Chrome reproduced the missing link and the denied-clipboard test failed to find the copy action. At 5d27059 the destination checks still failed. Review found that the existing draft-file link copied an outer amount query on a hash-routed host, and a keyboard user lost focus during a clipboard request. At 8a53796 both tests failed and Chrome confirmed the lost focus. At 96e2287 the mixed-case trade path returned an empty market and the standalone release rendered no link on that path.

**Green run.**

6,369 Vitest tests across 285 files passed. TypeScript, repository guards, the production build, 12 hosted-app Chrome checks and 17 standalone IPFS Chrome checks passed. A fresh browser opened the copied market with an empty amount and the original browser kept its draft. The IPFS check copied from a nested release directory with external HTTP and WebSocket services blocked. All 12 deliberate mutations were detected and restored. The production build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| Omit the current market from mobile setup | gives a phone user a clean market link to copy into a wallet browser |
| Link to a different market | gives a phone user a clean market link to copy into a wallet browser |
| Retain an outer draft query in the shared hash link | opens only the release path and market from a draft on a hash-routed host |
| Drop the nested hosted file path | keeps the hosted path and only the market when a wallet opens a hash-routed link |
| Copy the current address in place of the public market URL | gives a phone user a clean market link to copy into a wallet browser |
| Announce success after the clipboard refuses | keeps the phone market link usable when copying is denied and lets the reader retry |
| Request a second write while the first is pending | keeps the keyboard on the copy button and sends one write while permission is pending |
| Disable the focused control during clipboard approval | keeps the keyboard on the copy button and sends one write while permission is pending |
| Open the fallback link over the original draft | keeps the phone market link usable when copying is denied and lets the reader retry |
| Remove referrer protection from the fallback link | keeps the phone market link usable when copying is denied and lets the reader retry |
| Use the spending asset in place of the selected market | opens only the release path and market from a draft on a hash-routed host |
| Drop market identity for a mixed-case trade route | uses the market when the trade path has mixed case or a trailing slash |

**Pre-submission review.**

Compared the full diff with main at a1d2512, the A4 market and draft requirements, W1 wallet choices and earlier wallet discovery and draft-file changes. Traced URL construction for ordinary and hash routes, encoded market IDs, caller-supplied query and fragment, nested hosting, target-tab behavior, rejected and pending clipboard writes, keyboard focus and recovery of the original draft. Fixed the three review findings test-first. The final review covered both handoff links, copy feedback and route matching after restoration of the mutation probes. Used the tracked UX notes because the external copy was unavailable.

**Remaining work.**

A4 and FC-04 stay partial. This is a manual handoff using a market link. Opening the published app directly in each wallet, and qualification on real Nova and SubWallet devices, remain open. The next iteration covers touch and keyboard use of waiting-order controls (#89).

- TDD-red: 22c2c68 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 22c2c68 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/WalletMarketLink.tsx
- TDD-red: 22c2c68 | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts
- TDD-red: f0326cd | src/features/connect/ConnectWallet.test.tsx | src/features/connect/WalletMarketLink.tsx
- TDD-red: 5d27059 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/WalletMarketLink.tsx
- TDD-red: 8a53796 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/WalletMarketLink.tsx
- TDD-red: 8a53796 | src/features/simpleTrade/WalletDraftFile.test.tsx | src/features/simpleTrade/WalletDraftFile.tsx
- TDD-red: 8a53796 | src/features/simpleTrade/WalletDraftFile.test.tsx | src/lib/routes/useWalletMarketHref.ts
- TDD-red: 96e2287 | src/lib/connect/afterConnect.test.ts | src/lib/connect/afterConnect.ts

## 2026-12-11 - Iteration 112, touch and keyboard access to order history (#89)

Simple order lookup, Wallet History order-file controls and shared CSV downloads have touch targets at least 44 CSS px wide and high when the browser reports a coarse pointing device. This includes touch tablets. Their action labels follow the reader’s text size.

**Red run.**

At 8c8a826 the order lookup and transfer report buttons each measured 37.5 CSS px high on a 320 CSS px touch viewport. At 51cdce3 the tablet record finder measured 38 CSS px. At f594aa9 both labels stayed 13 px at 200% text. The first text-size fix also enlarged unrelated header buttons and the phone menu extended to x=355.48 on a 320 CSS px screen. The existing header and market-summary checks caught the regression. At 34c0efd both history flows reproduced the unreachable menu before the scope fix.

**Green run.**

6,359 Vitest tests in 285 files passed. TypeScript, repository guards, the production build and all 62 local Chrome layout checks passed. Keyboard input submitted a past order lookup and downloaded the transfer index report. The CSV kept zero index matches and a blank full count. On an 820 CSS px touch tablet the user could find and select a record and tab to its earlier-file action. Both primary action labels scaled at 200% and 400% text on the 320 CSS px viewport. The TDD guard used the documented layout-only exception for the three component class changes. Each had measured browser red and green runs. Nine deliberate mutations were detected and restored. The build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing Chrome check |
| --- | --- |
| Remove the Simple order controls from touch sizing | past order lookup has reachable touch targets and submits by keyboard |
| Remove the shared CSV download from touch sizing | transfer index report has a reachable touch target and downloads by keyboard |
| Leave the tablet record finder and pickers at desktop size | a tablet user can find a wallet record and move between its file controls |
| Size only the submit button and leave the order input too short | past order lookup has reachable touch targets and submits by keyboard |
| Limit touch sizing to narrow phone viewports | a tablet user can find a wallet record and move between its file controls |
| Allow a download target one CSS pixel under the floor | transfer index report has a reachable touch target and downloads by keyboard |
| Make the order controls narrower than the floor | past order lookup has reachable touch targets and submits by keyboard |
| Fix action text in pixels when the reader enlarges it | the Check past order label follows large text and stays within 320 CSS pixels |
| Enlarge the navigation buttons with history text | the Check past order label follows large text and stays within 320 CSS pixels |

**Pre-submission review.**

Compared the full diff with main at 94d99a2, the QUAL-2 acceptance criteria, the responsive header from #48, transfer reports from #216 and the order-file flow from #217. Checked keyboard tab order, actual element bounds and overlap, lookup and download contents, tablet discovery, large text and the existing market-summary and header tests. Review found that the fixed-pixel labels stayed small as text increased. Broadening their size globally caused a header overflow. Added failing browser checks before each correction and limited label scaling to the affected controls. Reviewed the final scoped CSS and its callers after restoring every mutation. The tracked UX notes served as the reference. The external copy was unavailable.

**Remaining work.**

QUAL-2 stays open. The browser fixtures cover these controls locally. Assistive-technology sessions, full browser zoom on supported devices, the other trading and funding paths and representative-phone performance measurements remain open. The next iteration covers the mobile market-link handoff in #57.

- TDD-red: 8c8a826 | e2e/layout/history-touch.spec.ts | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 8c8a826 | e2e/layout/history-touch.spec.ts | src/components/common/ExportCsvButton.tsx
- TDD-red: 8c8a826 | e2e/layout/history-touch.spec.ts | src/index.css
- TDD-red: 51cdce3 | e2e/layout/history-touch.spec.ts | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: f594aa9 | e2e/layout/history-touch.spec.ts | src/index.css
- TDD-red: 34c0efd | e2e/layout/history-touch.spec.ts | src/index.css

## 2026-12-11 - Iteration 111, confirming wallet order exports (#65)

Wallet History checks the outcome file again when the earlier terms were read at a newer finalized height. It withholds the wallet rows and their CSV until the outcome catches up. The exported order carries the finalized observations and roots of the two checked sources. A withdrawal removes the outcome. If the network still reports an older height, Wallet History and Simple both let the reader retry the outcome while keeping the checked terms. Editing a record number clears the results derived from that selection.

**Red run.**

At 433e472 all three Wallet History tests saw two outcome reads when a third should have started. At 6e3f89c both local Chrome cases reproduced that failure. At 0c7e463 editing the earlier number left the old export available. At 5bb4073 selecting a discovered outcome left its number field blank. At 7a53bec Wallet History and Simple lacked a way to retry the lagging outcome with the selected terms. The full copy check also flagged the original retry label. The first revision also exceeded the reading target. Both retry flows failed on the final label at 5262b0a before the wording was corrected.

**Green run.**

6,359 Vitest tests in 285 files passed. TypeScript, repository guards, the production build and 28 local Chrome history checks passed. At 320 CSS px and 200% text the browser downloaded the refreshed outcome and terms references. At 1280 CSS px it withheld a withdrawn outcome. All 12 deliberate mutations were detected and restored. The production build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| Skip confirmation when the terms were observed later | rechecks the Wallet History outcome before exporting newer terms (accepted) |
| Read the header without verifying the outcome file again | rechecks the Wallet History outcome before exporting newer terms (accepted) |
| Omit the explanation when the refreshed outcome is still older | rechecks the Wallet History outcome before exporting newer terms (stale) |
| Drop the checked earlier terms from wallet rows and CSV | rechecks the Wallet History outcome before exporting newer terms (accepted) |
| Retain joined rows after editing the earlier number | loads earlier signed order terms and removes their attribution from the download after withdrawal |
| Keep exporting a discovered outcome after editing its number | finds and reads a wallet order file without entering a network record number |
| Display a different number from the discovered record | finds and reads a wallet order file without entering a network record number |
| Detach Simple from the shared confirmation | rechecks the closing file after a newer terms observation (accepted) |
| Report the outcome file root for earlier terms | loads earlier signed order terms and removes their attribution from the download after withdrawal |
| Retry the terms record instead of the outcome | retries a still-older outcome without exporting or rereading the selected terms |
| Offer the standalone wallet export while its outcome is still older | retries a still-older outcome without exporting or rereading the selected terms |
| Leave the Simple retry without a new outcome read | lets the reader retry a stale closing file while keeping the checked terms |

**Pre-submission review.**

Compared the complete diff with main at 56b57a0, the B4 acceptance criteria, Simple’s earlier terms check in #215 and the existing Wallet History exports. Traced manual selection, discovery, edits during a read, accepted and withdrawn files, equal-height conflicts, stale retries, wallet/date scoping and CSV provenance. The review found the discovered record and its editable number could disagree. It also found that a still-older outcome had no direct retry. Added failing checks for both findings before fixing them. Rechecked both user flows and the final diff after restoring the mutations. Used the tracked UX notes because the external copy was unavailable.

**Remaining work.**

B4 and FC-09 stay partial. These checks use local fixtures. Rebuilding full history from public sources and independent release-testnet qualification remain open. The next iteration covers keyboard use and 44 CSS px touch targets for Simple order lookup and Wallet History reports (#89).

- TDD-red: 433e472 | src/pages/History.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: 433e472 | src/pages/History.test.tsx | src/components/wallet/OrderFileDetails.tsx
- TDD-red: 6e3f89c | e2e/layout/indexed-orders.spec.ts | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: 0c7e463 | src/pages/History.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: 5bb4073 | src/pages/History.test.tsx | src/components/wallet/OrderFileDetails.tsx
- TDD-red: 7a53bec | src/components/wallet/WalletSnapshotOrders.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: 7a53bec | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 7a53bec | src/components/wallet/WalletSnapshotOrders.test.tsx | src/copy/history.ts
- TDD-red: 5262b0a | src/features/simpleTrade/PastOrderLookup.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 110, index-only transfer coverage (#64)

Funds added and Sends to wallet can save an index-only report when all index pages were read, no dated transfers match, and the recent source is unavailable. This also works for collected sends without a trading key. The CSV identifies the wallet, genesis, selected UTC bounds, index read time, processed height, target and gap. It records zero index matches and leaves the full transfer count and recent read time blank. If a recent read recovers, History uses the applicable combined report or matching transfer rows.

**Red run.**

At 7047582 three normal History cases failed to find “Save index read details.” At f62bae2 two more route cases and two Chrome downloads failed on the missing button. At 42ec4ce both transfer tabs still offered the previous index report while a new request waited offline. Both recent source hooks reported an unread offline list as finished.

**Green run.**

6,353 Vitest tests in 285 files passed with Node 22 and the tracked example profile. TypeScript, repository guards, the production build and 26 local Chrome checks passed. Browser checks downloaded index-only reports at 320 px with 200% text and 1280 px with standard text. Thirteen deliberate changes were detected and restored. The build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| Treat the index zero as a full transfer count | saves index-only send coverage after all pages when recent read failed |
| Attach the failed recent deposit timestamp | saves only the completed index scope for deposits after a failed recent read |
| Invent a matched transfer | saves only the completed index scope for deposits after a failed recent read |
| Omit the unknown full count from the download | saves index-only send coverage after all pages when recent read failed |
| Misstate the last page height gap | saves index-only send coverage after all pages when recent read failed |
| Require a working trading key to export the index | saves index-only send coverage after all pages when recent read failed |
| Publish deposit coverage after a partial read fails | saves only the completed index scope for deposits after a failed recent read |
| Invent an epoch read time when the observation is missing | requires a valid observed page time for an index-only zero and accepts the epoch |
| Export the cached send zero during a paused retry | withholds the index-only send report while its new read waits for a connection |
| Export the cached deposit zero during a paused retry | withholds the index-only deposit report while its new read waits for a connection |
| Treat an unread offline deposit list as completed | keeps the first offline DEPOSIT read pending while preserving a completed WITHDRAW read |
| Treat an unread offline send list as completed | keeps the first offline WITHDRAW read pending while preserving a completed DEPOSIT read |
| Misidentify the network and funding wallet | saves index-only send coverage after all pages when recent read failed |

**Pre-submission review.**

Compared the complete branch with main at f92b36b, B3 acceptance, the recent-only reports in #214 and the existing combined exports. Traced account scoping, missing trading access, successful and failed pagination, source overlap, nonempty ranges, wallet and date changes, invalid or absent read times and source recovery. Found that a paused first recent read appeared finished and an offline index retry left its old report actionable. Added failing tests before fixing both, then checked reconnection and independent cached reads. Rechecked the final diff after restoring all probes. Used the tracked UX notes because the maintained external copy was unavailable.

**Remaining work.**

B3 and FC-09 stay partial. The local fixtures establish frontend behavior. Testing the published index and venue, an independent rebuild and human qualification remain open. Next is refreshing the Wallet History order outcome when earlier terms are observed at a newer finalized head (#65).

- TDD-red: 7047582 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 7047582 | src/pages/History.test.tsx | src/components/wallet/TransferRangeDetails.tsx
- TDD-red: 7047582 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: f62bae2 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: f62bae2 | e2e/layout/empty-history.spec.ts | e2e/layout/main.tsx
- TDD-red: 42ec4ce | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 42ec4ce | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 42ec4ce | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useTransactions.ts

## 2026-12-11 - Iteration 109, earlier signed order terms in Simple (#92)

In Simple, a past or followed order can use an earlier finalized file for its original terms. When the outcome file lacks those terms, enter the earlier record number. Simple checks the order, wallet, pair, terms, source observations and known fills before showing the result. The display identifies both records, separates observed fills from lifetime lots traded, and keeps an unknown total explicit.

**Red run.**

At c774ec6 two lookup tests reached the signed closing file and failed to find “Earlier record number.” At 89e3fb7 four more source and fill cases failed on the missing field. Chrome failed to find the same control at both widths. At 79ac7ab the first display retained its earlier-file prompt after success, and the closing file had only its initial two reads when newer terms required rechecking. A subsequently withdrawn closing file and a persistently stale observation both failed to replace the old result.

**Green run.**

6,340 Vitest tests in 285 files passed with Node 22 and the tracked example profile. TypeScript, repository guards and the production build passed. All 24 local Chrome checks passed, including checks of two constructed SCALE files at 320 px with 200% text and 1280 px with standard text. The build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| Drop the earlier acceptance from the verified projection | checks an expired Simple order across two files and keeps unobserved fills unknown |
| Trust contradictory indexed terms | withholds an indexed outcome when the earlier file contradicts the order terms |
| Join conflicting finalized heads | refuses to show cross-file Simple terms from a conflicting finalized head |
| Accept a later acceptance block for earlier terms | refuses to join signed order sources with earlier file accepted later |
| Keep terms after another history view observes withdrawal | checks an expired Simple order across two files and keeps unobserved fills unknown |
| Keep the closing outcome after its withdrawal | uses an explicit filled close for lifetime lots without fabricating an unobserved receipt |
| Display an index total absent from the signed windows | checks an expired Simple order across two files and keeps unobserved fills unknown |
| Hide the explicit unknown lifetime total | clears the displayed earlier proof when a different record is typed |
| Leave a previous signed result visible while editing the record | clears the displayed earlier proof when a different record is typed |
| Skip the closing-file refresh at a newer finalized head | rechecks the closing file after a newer terms observation (accepted) |
| Accept a closing proof still behind the earlier observation | rechecks the closing file after a newer terms observation (stale) |
| Report original lots as still waiting after expiry | checks an expired Simple order across two files and keeps unobserved fills unknown |
| Treat inferred lifetime size as observed executions | uses an explicit filled close for lifetime lots without fabricating an unobserved receipt |

**Pre-submission review.**

Compared the full change against main at 1842722, #92, the Wallet file and revocation checks, and the Simple lookup and followed-order flows introduced in #211 and #213. Traced finalized source identity, account and order matching, index coverage, missing executions, manual edits, retries and learned withdrawals. The first version could combine newer terms with a closing observation that had since gone stale, and kept an old prompt or proof visible. Added failing cases first. Simple now rechecks the closing file once when necessary, withholds a stale or withdrawn result, clears the previous proof on an edit and names unknown lifetime fills. Reviewed the restored diff and unit, route and browser results. Used the tracked UX notes because the external copy was unavailable.

**Remaining work.**

FC-02 stays partial. File evidence describes the checked records. Current holds still come from Waiting trades. Missing cancellation receipts, portable recovery, live fill/cancel races and independent review remain open. The next increment is index-only coverage in dated transfer reports (#64).

- TDD-red: c774ec6 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: c774ec6 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/components/wallet/OrderFileDetails.tsx
- TDD-red: 89e3fb7 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: 89e3fb7 | e2e/layout/waiting-outcome.spec.ts | e2e/layout/main.tsx
- TDD-red: 79ac7ab | src/features/simpleTrade/PastOrderLookup.test.tsx | src/copy/waitingTrades.ts
- TDD-red: 79ac7ab | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 79ac7ab | src/features/simpleTrade/PastOrderLookup.test.tsx | src/components/wallet/OrderFileDetails.tsx

## 2026-12-11 - Iteration 108, dated recent transfer coverage (#64)

Funds added and Sends to wallet can save the results of a successful recent read when no dated transfer matches the selected days. The report identifies the wallet, network, inclusive UTC bounds, read time and earliest and latest observed dates. It records zero recent matches, explains any undated omissions and leaves the full count and index observations blank. A completed index retry replaces this report.

**Red run.**

At ea936da, four History tests failed to find “Save recent read details” with the index unset or returning an error. At 549943b, two route tests and two Chrome download tests failed on the same missing button. At 1f2bdd3 the mixed-source test failed to find “No dated transfers matched in the recent read.” beside a retained index row.

**Green run.**

6,329 Vitest tests in 285 files passed with Node 22 and the tracked example profile. TypeScript, repository guards, the production build and 22 Chrome history and Simple checks passed. The new browser cases downloaded and checked the CSV at 320 px with 200% text and 1280 px with standard text. The production build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| Report a recent zero despite an in-range send | offers an empty recent send report only while the selected wallet has a measured zero |
| Allow a failed recent read to produce a report | offers an empty recent send report only while the selected wallet has a measured zero |
| Hide the failed index attempt | exports only the measured recent adds window for dated transfers with a failed index |
| Claim the full transfer count is zero | exports only the measured recent sends window for dated transfers with a unset index |
| Lose the earliest observed date | exports only the measured recent adds window for dated transfers with a unset index |
| Hide undated recent rows | exports only the measured recent sends window for dated transfers with a unset index |
| Remove the recent-only scope beside a cached index match | preserves partial collection coverage and read age across a failed next page and cache update |
| Keep the fallback after a successful index retry | replaces recent deposit details with completed coverage after retry |
| Invent index observations after a later page fails | preserves partial collection coverage and read age across a failed next page and cache update |

**Pre-submission review.**

Reviewed the full change against main at 41192b4, issue #64, the dated order and trade reports in #212, and the existing completed transfer reports. Traced both normal History routes, account-scoped query keys, setup without a trading key, undated inputs, zero and invalid read times, and failed and retried index pages. The first display left the source of a zero ambiguous beside a cached index match. Added a failing regression, clarified the source and checked that cached page heights and dates stay out of the recent report. Reviewed the restored diff, including the browser fixture, downloads, accessibility and evidence.

**Remaining work.**

B3 and FC-09 remain partial. The browser runs use local fixtures. Deployed source qualification, complete historical coverage and independent review remain open. The next planned increment is checking an earlier order file from Simple (#92).

- TDD-red: ea936da | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: ea936da | src/pages/History.test.tsx | src/components/wallet/RecentTransferDetails.tsx
- TDD-red: 549943b | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 549943b | e2e/layout/empty-history.spec.ts | e2e/layout/main.tsx
- TDD-red: 1f2bdd3 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 1f2bdd3 | src/pages/History.test.tsx | src/components/wallet/RecentTransferDetails.tsx

## 2026-12-11 - Iteration 107, following an order across reload in Simple (#92)

A person using Simple can follow a waiting order, reload the tab, and check the same ID after the order leaves the open list. Follow order keeps one reference per wallet and pair in tab storage. Its key includes the network genesis, pallet and venue. The stored value is the order number. Use order restores that number in the lookup. Check past order starts a fresh index and finalized-file check. Forget order removes the reference. These actions preserve the stop journal.

**Red run.**

At cebb1fa the Simple flow failed to find Follow order in Trade 23. At 28f07ea ten component cases failed at the missing row action. They covered reload, scope changes, replacing the selected ID, manual input, missing device keys or index, damaged storage, write errors and failed removal. At c92101e the direct lookup case expected a prefilled 23 and got an empty string. Chrome initially had no waiting panel route. After connecting the shipping panel to read-only providers and isolating the unused signing dependency, both browser widths reached Trade 23 and failed on its missing Follow order button. At 454400e review cases failed because damaged storage had no removal action and forgetting one order erased a different manual lookup.

**Green run.**

Node 22 with .env.example passed 6,322 Vitest tests in 285 files, TypeScript, repository guards and the production build. Twenty local Chrome checks passed across Simple and wallet history. The two new checks exercised real tab storage, reload, removal from the open list and forgetting, at 320 px with 200% text and 1280 px. The integration test also checked an expired order against the tracked SCALE file after remount. These reads used fixture data. The build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| save to permanent storage instead of this tab | saves only the selected ID in tab storage and can use it again after an unrelated manual lookup |
| reuse a reference on a different chain | isolates a followed order when the chain changes |
| reuse a reference in another pallet | isolates a followed order when the pallet changes |
| reuse a reference for another venue | isolates a followed order when the venue changes |
| reuse another funding wallet reference | isolates a followed order when the wallet changes |
| reuse a reference for another pair | isolates a followed order when the market changes |
| load a noncanonical order number | rejects a damaged saved ID on reload and leaves manual checking available |
| prevent removal of an unreadable ID | can forget damaged storage without clearing another manual order ID |
| hide a storage write failure | keeps an order usable when saving fails and retries a failed removal |
| claim to forget an order after removal failed | keeps an order usable when saving fails and retries a failed removal |
| leave the forgotten ID in storage | follows a waiting order across reload and rechecks its signed outcome after the open row disappears |
| restore a blank instead of the followed order | saves only the selected ID in tab storage and can use it again after an unrelated manual lookup |
| follow a different order from the chosen row | follows a waiting order across reload and rechecks its signed outcome after the open row disappears |
| clear an unrelated manual result | forgetting a followed order preserves another manual result and the separate stop journal |
| clear the field on selection | using a followed order clears the previous proof while retaining finalized checks on retry |
| keep another order proof after using the shortcut | using a followed order clears the previous proof while retaining finalized checks on retry |

**Pre-submission review.**

Reviewed the complete diff against main at 4952412, #92, the saved-stop protections and #211's signed outcome checks. Traced follow, restore, manual edit, file check and forget using the funding wallet and selected venue. Checked the normal signing and review boundaries, failed storage reads and writes, session scope, duplicate actions and the previous finalized observations. The first version could neither forget a damaged saved value nor preserve an unrelated manual result when forgetting a different ID. Added failing tests first, fixed both and reran the restored branch. The copy and browser checks include the single-order scope. The maintained external UX notes were unavailable. Review used the tracked copy.

**Not done.**

#92 and FC-02 remain partial. The stored reference supplies an ID to check. It does not attest to an order outcome or recover an unsigned or lost stop receipt. Orders that cross file windows can still lack proven terms. Portable recovery, live fill/cancel race qualification, deployed index evidence and independent review remain open. Dated recent-only transfer coverage in Wallet History (#64) is next.

- TDD-red: cebb1fa | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: cebb1fa | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts
- TDD-red: 28f07ea | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/FollowedOrderPanel.tsx
- TDD-red: c92101e | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 454400e | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/FollowedOrderPanel.tsx
- TDD-red: 454400e | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx

## 2026-12-11 - Iteration 106, saving a recent-only empty history read (#64)

Wallet Order History and Trade History can save coverage for a successful recent read that returned no visible matches within the chosen dates. The action appears when the index is unset or the indexed range read failed. The file includes the funding wallet, network, UTC dates, exchange read time and available observed dates. Recent matches is zero. The full count and unread index fields are blank, with the reason in the file. A successful index retry replaces the recent-only download with the measured indexed result.

**Red run.**

At 1aeb8ce, four tests in History.test.tsx and both Chrome cases in empty-history.spec.ts failed to find Save recent read details. The cases covered both tabs with a missing or failed historical index, the recorded dates, the wallet and the blank historical count. At 44b5ff9, two additional route tests failed at the same missing action. They require a timed successful read, suppress the action on rows, loading or failure, and replace the download after an index retry. At 3bdf4c7, real order and trade hooks exposed the missing filter disclosure for in-range rows excluded by each tab. A reversed session date range also incorrectly offered a file.

**Green run.**

Node 22 with .env.example passed 6,301 tests in 285 Vitest files, TypeScript, repository guards and the production build. Eighteen local Chrome checks passed across the order, trade, empty-range and Simple history specs. Chrome downloaded and read both recent-only CSVs, including the order file at 320 px and 200% text. These runs used local fixtures. The production build retained its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| treat nonempty recent rows as empty | offers the recent-only order file only for a completed and timestamped recent read |
| accept an empty recent result without a read time | offers the recent-only order file only for a completed and timestamped recent read |
| lose an observed read at the Unix epoch | offers the recent-only order file only for a completed and timestamped recent read |
| claim zero matches for the full range | saves the dated recent-only orders read with unknown full count (no index) |
| drop the measured recent zero | saves the dated recent-only trades read with unknown full count (no index) |
| reverse the observed exchange window | saves the dated recent-only trades read with unknown full count (no index) |
| invent an index read time | saves the dated recent-only orders read with unknown full count (no index) |
| call an unconfigured index a failed read | saves the dated recent-only orders read with unknown full count (no index) |
| label an unstarted range as failed | saves the dated recent-only trades read with unknown full count (failed index) |
| export a reversed date range | withholds recent-only order details for reversed dates in a restored session |
| put the order filter on a recent-trades export | explains which recent trades the history tab skips when its visible count is zero |
| omit the exchange scope and undated exclusions | saves the dated recent-only trades read with unknown full count (no index) |

**Pre-submission review.**

Reviewed the final diff against main at 3d467ca, #64 and the earlier empty-range and signed-history work. Followed the funding wallet, requested range and recent observation through both public History tabs to the actual downloaded CSV. Examined a failed index read, retry, loaded rows, missing timestamps, epoch zero and the data returned by each real history hook. The initial export could describe zero after the tab had filtered out a rolled-back trade or a waiting order. The download and page now name each tab's exclusions. A reversed range from a restored session now withholds the file. Rechecked the corrected diff, existing indexed CSV shape and guarded bundle. The maintained external UX notes were unavailable, so the comparison used the tracked copy.

**Not done.**

#64 and FC-09 remain partial. A gateway read covers its recent list. A full historical count, indexed fees or settlement evidence cannot be derived from that list. Recent-only coverage of dated transfer reads, deployed source qualification and independent review remain open. The next P0 item is following a waiting order across reload in Simple (#92).

- TDD-red: 1aeb8ce | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 1aeb8ce | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 44b5ff9 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 3bdf4c7 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 3bdf4c7 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 105, checking past waiting trades in Simple (#92)

In Simple, open Waiting trades and enter an order ID to check its latest indexed record for this wallet and pair. A matching finalized file shows the outcome, reason, original and traded lots, and the lots still waiting at that record. It also identifies the finalized block and the index's height and lag. A funding wallet can check an order without a trading key. When the index is unset, Order History can read a network file directly.

**Red run.**

At e44a24f, two client cases failed with `orderRecord is not a function` and the Simple flow could not find the Order ID field. At a8d9b66, Vitest reported ten client and contract failures, and the component suite could not import PastOrderLookup. Both Chrome widths failed at the missing input. The cross-view withdrawal tests at 639d5d0 and the no-key, input and retry cases at abc7df3 preceded the implementation. Review tests at fb59025 exposed three backward or missing index observations and the absent public-file fallback. The fallback test uses the canonical order tab at 386339b. At c8bf98d, the partial-fill fixture confirmed four traded and six waiting but lacked the current-holds guidance. The full copy checks rejected two strings, and 7cbbb6a pinned the simpler fallback before its fix.

**Green run.**

With Node 22 and .env.example, 6,285 Vitest tests in 285 files passed. TypeScript, repository guards and the production build passed. Sixteen Chrome checks passed for historical trades, orders, empty ranges and the Simple order lookup, including 320 px with 200% text and 1280 px. The index and chain responses were fixtures. The archive check read real SCALE bytes from the tracked venue vector.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| drop the preceding revision from the request | sends the orderings and filters INDEXER.md section 3 states |
| send an invalid market | refuses an invalid past order reference before contacting the index ({"market":"other"}) |
| send wallet identity to an unidentified deployment | requires the same identified chain and deployment before and after sending the order reference |
| accept data from a switched deployment | requires the same identified chain and deployment before and after sending the order reference |
| accept a different market | refuses a waiting trade index row for the wrong market or order |
| allow duplicate latest snapshot IDs | keeps a withdrawn latest revision and refuses inconsistent or ambiguous order revisions |
| accept a drop in cumulative fills | keeps a withdrawn latest revision and refuses inconsistent or ambiguous order revisions |
| send the route spelling as the index market | checks one past waiting trade from Simple against its signed file without resolving a lost stop receipt |
| skip the signed file check | displays an expired outcome only after checking the snapshot and gives exact lot counts |
| accept a record beyond index coverage | suppresses a receipt outside index coverage or after another history view learns a withdrawal |
| present mismatching index terms | keeps the past outcome unknown for wrong terms |
| overstate the remaining lots after a partial fill | shows a partial fill at the record and explains where to check current holds |
| forget an earlier index withdrawal | keeps an affirmative index withdrawal across a retry that returns an unflagged row |
| hide a finalized withdrawal from Wallet History | shares a finalized withdrawal learned in Simple with Wallet History |
| carry a pending order across wallets and pairs | drops an unfinished lookup when the wallet or pair changes |
| accept a regressing index height | withholds an outcome after the same index contradicts an earlier lookup (lower height) |
| accept a regressing order revision | withholds an outcome after the same index contradicts an earlier lookup (older snapshot) |
| treat a previously observed order as absent | withholds an outcome after the same index contradicts an earlier lookup (missing row) |

**Pre-submission review.**

Compared the complete branch diff with main at 359bc32, the #92 acceptance checklist, #138 to #140 stop recovery, and the Wallet History file checks from #208 to #210. Traced the selected funding wallet and pair from Simple through index health, the bounded order query, the signed file and the second finalized read. Review found that a repeat lookup could accept an older height, an older revision or a missing previously observed order. All three now remove the outcome and allow a fresh retry. The no-index case gained a public-file link for a wallet without a trading key. A constructed partial window verified the outstanding lot calculation and prompted clearer guidance about current holds. Rechecked account changes, contradictory files, withdrawal propagation, saved stop requests and both browser widths after the fixes. The tracked UX notes were available for review. The separate maintained copy was unavailable.

**Not done.**

FC-02 and #92 stay partial. The outcome describes one matched record. A later change, a gap between files or an order in an earlier file can leave the full result unknown. A cancelled order does not identify which stop request the venue accepted. Cross-window and portable recovery, exact held balances after a closed order, live fill/cancel races, deployed index qualification and independent review remain open. The next P0 slice is a dated recent-only empty history export under #64.

- TDD-red: e44a24f | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: e44a24f | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts
- TDD-red: e44a24f | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: a8d9b66 | src/lib/indexer/client.test.ts | src/lib/indexer/rows.ts
- TDD-red: a8d9b66 | src/lib/indexer/contract.test.ts | src/lib/indexer/queries.ts
- TDD-red: a8d9b66 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 639d5d0 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 639d5d0 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: abc7df3 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: fb59025 | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 386339b | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: c8bf98d | src/features/simpleTrade/PastOrderLookup.test.tsx | src/features/simpleTrade/PastOrderLookup.tsx
- TDD-red: 7cbbb6a | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts

## 2026-12-11 - Iteration 104, finding finalized wallet history records (#65)

In Wallet History, Find network records now lets a wallet open an order or trade file without typing its record number. The first search starts at the venue's latest snapshot counter, and Find older records scans the next eight IDs or the remaining range. The source height, final block hash and scanned IDs are visible. The listing covers the whole venue. Choosing an accepted record checks its file again and filters the results to this wallet and date range. Searches require no index, wallet signature or gateway session.

**Red run.**

At 24c50b8, the chain test failed because tradeSnapshotPage did not exist. Both normal Wallet History tests failed to find the Find network records button. At 382e831, focused chain, service and finder tests failed before bounded lookup, empty, failure, retry and selection support existed. Both browser widths failed at the missing Find network records action. At 7dd0b33, the withdrawal and conflicting finalized head tests failed at that same missing action. Review tests at ebcb333 exposed stale choices after a newer dispute, conflicting heads across disjoint pages, a previously exported receipt surviving a root mismatch, and missing plain-language scope. At 7d66746, a valid withdrawal was lost when a different record in the same page conflicted. Commands used Vitest for chain.test.ts, service.test.ts, NetworkRecordFinder.test.tsx, WalletSnapshotOrders.test.tsx, WalletSnapshotTrades.test.tsx and History.test.tsx, plus Playwright's indexed-orders.spec.ts.

**Green run.**

Using Node 22 and .env.example, 6,245 Vitest tests in 284 files passed. TypeScript, yarn guards and the production build passed. Fourteen local Chrome checks passed for order, trade and empty-range history. At 320 px with 200% text and at 1280 px, Chrome found a record, checked that its hash fit, read the official signed-file vector and downloaded its wallet order receipt. RPC and index responses were fixtures. The build retained its existing chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| ignore a malformed finalized counter | checks the discovery network, operator data and finalized height even on an empty page |
| fail the whole page on a governance record | finds operator record numbers from a single finalized head without an index or a supplied ID |
| remove the deadline on discovery | bounds a stalled lookup for the latest finalized records |
| route discovery to a single-record lookup | uses the configured chain to find signed records without a wallet or gateway call |
| offer an already withdrawn record | shows the checked range and head, opens only usable records and reads the next older page on request |
| mislabel a disputed record as fileless | shows the checked range and head, opens only usable records and reads the next older page on request |
| offer an empty outcomes root for download | shows the checked range and head, opens only usable records and reads the next older page on request |
| open a different record from the selected ID | shows the checked range and head, opens only usable records and reads the next older page on request |
| skip the oldest displayed record when paging | shows the checked range and head, opens only usable records and reads the next older page on request |
| restart at the tip instead of retrying a failed older page | keeps a failed older lookup distinct from an empty page and retries the same range |
| keep stale choices on a failed search | keeps a failed older lookup distinct from an empty page and retries the same range |
| call an empty chain an empty scanned range | shows a confirmed empty venue without suggesting an older page |
| leave the order picker on its older accepted status | hides a discovered file choice after a newer individual check finds a dispute |
| leave the trade picker on its older accepted status | hides a discovered file choice after a newer individual check finds a dispute |
| disconnect the finder from Wallet History | finds and reads a wallet order file without entering a network record number |
| trust a selected file from a different discovery head | checks a chosen file against the record found at the finalized discovery head |
| allow the finalized height to go backwards | rejects incompatible finalized observations on disjoint discovery pages (4849, aa) |
| accept a reused finalized hash at a different height | rejects incompatible finalized observations on disjoint discovery pages (4851, 33) |
| keep exporting a file whose root conflicts | withdraws the displayed proof when discovery contradicts its signed root at the same head |
| keep an earlier checked file after a dispute | removes an already checked wallet file when discovery observes a later dispute or withdrawal |
| discard a confirmed withdrawal alongside an unrelated bad record | keeps a confirmed withdrawal when another discovered record conflicts with a previous read |
| read nine IDs in one action | scans at most eight record numbers per action and pages older without rounding u64 IDs |
| read the boundary ID twice | scans at most eight record numbers per action and pages older without rounding u64 IDs |
| round a record number above the safe integer limit | scans at most eight record numbers per action and pages older without rounding u64 IDs |
| invent a search range for an empty chain | reports an empty venue tip without querying record zero |
| accept an older cursor at the last possible record | rejects an invalid discovery cursor 1 |
| look beyond the live record counter | rejects an invalid discovery cursor 7 |

**Pre-submission review.**

Reviewed the full diff against main at e0d8f0e, B4, #208's file reconstruction and #209's signed order receipts. Traced both History flows and their downloads. Compared the snapshot counter with the tracked pallet notes, verified exact u64 range arithmetic, timeouts, governance and missing slots, retry ranges, and the finalized genesis and venue checks reused by single-record reads. Review found that a newer individual dispute must disable an older page's choice, different pages cannot regress to an incompatible head, and conflicting data for a previously checked record must invalidate that proof. Added failing tests before each fix. A mixed page now preserves an independently confirmed withdrawal even when another record fails consistency checks. The copy test caught a long word in the wallet scope. A malformed-counter mutation initially survived because a separate invalid record also rejected the read. An isolated zero counter now catches the intended validation. Rechecked the restored final diff, tests and source labels. The maintained external UX copy was unavailable, so review used the tracked copy.

**Not done.**

B4 and FC-09 remain partial. Each search covers up to eight record numbers at the displayed finalized head. The user opens individual files. The listing does not establish complete wallet history over a date range. Deployed index and venue qualification, wider replay and independent review remain open. The next P0 work under #92 is showing evidenced waiting-trade outcomes in Simple.

- TDD-red: 24c50b8 | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts
- TDD-red: 382e831 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 382e831 | src/components/wallet/NetworkRecordFinder.test.tsx | src/components/wallet/NetworkRecordFinder.tsx
- TDD-red: 24c50b8 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 7dd0b33 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: ebcb333 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 7d66746 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 24c50b8 | src/pages/History.test.tsx | src/components/wallet/WalletSnapshotTrades.tsx
- TDD-red: 24c50b8 | src/pages/History.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: ebcb333 | src/components/wallet/WalletSnapshotTrades.test.tsx | src/components/wallet/WalletSnapshotTrades.tsx
- TDD-red: ebcb333 | src/components/wallet/WalletSnapshotOrders.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx

## 2026-12-11 - Iteration 103, signed historical order receipts (#64)

Wallet Order History now shows the coin received, fee, gross and net in the coin's smallest units when the signed executions account for every traded lot. The indexed order download, combined date-range download and independent wallet order download carry those same values. A buy receives base units and a sell receives quote units. A self-trade credits each order with its own role's fee. When two checked files supply the evidence, both remain identified in the independent download.

**Red run.**

At d97c13f, four focused Vitest tests failed. The order projection had no orderReceipt method, the independently rebuilt order had no net field, and the indexed download returned [undefined, "", "", ""] for a buy that received 400 native units and paid 1. At eb88992, cross-file totals and a self-trade with unequal fees failed. Four local Chrome cases failed to find the net or its CSV values. The stricter model and component assertions at ba4cba4 failed on a missing receipt and a missing Coin received label. During review, the normal combined export at bbd1d73 reported quote coin at column index 26 and fee at 18, reversing their established order. Focused files: outcomes.test.ts, WalletSnapshotOrders.test.tsx, History.test.tsx and indexed-orders.spec.ts.

**Green run.**

6,208 Vitest tests in 283 files passed with .env.example loaded. TypeScript, yarn guards and the production build passed. Fourteen local Chrome checks covered order, trade and empty-range history. The signed order cases checked receipt values in the actual downloaded CSVs at 320 px with 200% text and at 1280 px. Chrome used the venue's published file vector and fixture RPC/index responses. The production build retained its existing chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| trust a withdrawn indexed row | withholds a signed order receipt for partial executions or conflicting terms |
| publish a receipt with conflicting indexed terms | withholds a signed order receipt for partial executions or conflicting terms |
| swap the received base and quote amounts | totals exact signed receipts by order for the taker buy and both executions of the maker sell |
| swap the maker and taker fees of a self-trade | keeps each side's fee and exact units when one wallet owns both sides |
| drop the first execution from the gross total | totals exact signed receipts by order for the taker buy and both executions of the maker sell |
| drop the first execution fee | totals exact signed receipts by order for the taker buy and both executions of the maker sell |
| export gross as net | totals exact signed receipts by order for the taker buy and both executions of the maker sell |
| name the base coin on a sell receipt | totals exact signed receipts by order for the taker buy and both executions of the maker sell |
| accept a zero-lot execution as receipt evidence | withholds the receipt if a single fill charged more than it paid or had no lots |
| accept an execution without paid base units | withholds the receipt if a single fill charged more than it paid or had no lots |
| accept an execution without paid quote units | withholds the receipt if a single fill charged more than it paid or had no lots |
| allow a fee above its execution proceeds | withholds the receipt if a single fill charged more than it paid or had no lots |
| replace invalid earlier amounts with zero | withholds the receipt if a single fill charged more than it paid or had no lots |
| publish a partial sum across a missing execution | combines exact receipt amounts across two signed order files only when every traded lot is accounted for |
| publish zero amounts with no signed order outcome | combines exact receipt amounts across two signed order files only when every traded lot is accounted for |
| omit fees from the checked earlier source | combines exact receipt amounts across two signed order files only when every traded lot is accounted for |
| omit proceeds from the checked earlier source | combines exact receipt amounts across two signed order files only when every traded lot is accounted for |
| discard the signed receipt before the indexed list and CSVs | includes the proven coin and execution totals in both wallet order CSVs and drops them on withdrawal |
| describe a known indexed amount as unknown | includes the proven coin and execution totals in both wallet order CSVs and drops them on withdrawal |
| describe a known combined order amount as unknown | includes the proven coin and execution totals in both wallet order CSVs and drops them on withdrawal |
| display an unknown-total notice when all receipts are known | includes the proven coin and execution totals in both wallet order CSVs and drops them on withdrawal |
| move existing receipt columns before the quote coin | includes the proven coin and execution totals in both wallet order CSVs and drops them on withdrawal |
| hide receipt fields in the independently rebuilt order | shows the signed receipt in the independent order list |
| write the net proceeds into the archived fee column | exports the exact signed order receipt even when no index was configured |

**Pre-submission review.**

Reviewed the full branch against main at 5aa7abf, B3, the signed order reconstruction from #208 and the existing trade receipt and CSV paths. Traced the wallet, order ID, role, market, as-of dates and finalized source from the decoded executions through all three downloads. Checked two-order self-trades, values above JavaScript's safe integer limit, partial earlier windows, a completely observed zero and withdrawal after a successful read. The first implementation moved the existing columns in the combined CSV. A failing compatibility test preceded the fix and now checks column order and uniqueness. A zero-quote mutation originally passed because the fee check also rejected that fill. The updated fixture sets its fee to zero so the intended guard is independently exercised. Reviewed the restored final diff, copy and evidence again. Used the tracked UX learnings because the separately maintained copy was unavailable.

**Not done.**

B3 and FC-09 remain partial. Receipt amounts require complete signed execution evidence. A known lifetime lot count alone cannot establish how much the wallet received. Release-testnet source qualification and independent review remain open. The next B4 iteration covers finding finalized records from Wallet History.

- TDD-red: d97c13f | src/lib/indexer/outcomes.test.ts | src/lib/indexer/orderEvidence.ts
- TDD-red: eb88992 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: ba4cba4 | src/components/wallet/WalletSnapshotOrders.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: d97c13f | src/pages/History.test.tsx | src/components/wallet/IndexedOrderList.tsx
- TDD-red: d97c13f | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: d97c13f | src/pages/History.test.tsx | src/components/wallet/OrderCsv.tsx
- TDD-red: bbd1d73 | src/pages/History.test.tsx | src/components/wallet/OrderCsv.tsx

## 2026-12-11 - Iteration 102, rebuilding signed wallet orders (#65)

Wallet > History > Order History now accepts a network record number. A funding wallet can read its orders for the chosen dates directly from the checked public outcomes file, even when the index is unconfigured or omits an order. The receipt and CSV show the signed order ID, terms, outcome, known fills and finalized evidence. An earlier record can supply original terms for later activity. Both records' evidence stays identifiable. Refusals and partial updates leave unsupported amounts and terms blank.

**Red run.**

At 60a0a15, focused Vitest runs failed with walletOrders is not a function and a missing Network record number field. At dbaa807, tests required signed earlier terms, partial and refused orders, and loss of earlier attribution on withdrawal. At 9aea465, six Wallet History index and archive scenarios failed on the missing picker and the picker component test failed to import the component. Review tests at 3751d60, 6294fe9 and 6955e6f exposed incompatible prior fills, a repeated execution, inconsistent finalized heads and unreadable source labels. At b329e47 a route test required plain wording for a withdrawn source. Both new Chrome download cases and the route test at 175aee2 showed the selected number disappeared as the first index request completed. Commands were focused Vitest runs of outcomes.test.ts, WalletSnapshotOrders.test.tsx and History.test.tsx, and Playwright's indexed-orders.spec.ts.

**Green run.**

With Node 22 and the repository's example settings, 6,200 Vitest tests in 283 files passed, as did TypeScript, the guards and the production build. Fourteen local Chrome order, trade and empty-range checks passed. At 320 px with 200% text and at 1280 px, Chrome rebuilt a missing wallet order from the published vector, checked the receipt width and downloaded the CSV. Browser tests used fixture index and finalized RPC responses. The build retained its existing chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| require an index for independent wallet orders | rebuilds a wallet order from a selected signed record with no index |
| write the wallet address as the source network | rebuilds a wallet order from a selected signed record with no index |
| discard the checked outcomes file before reconstruction | rebuilds a wallet order from a selected signed record with no index |
| include later orders outside the requested dates | rebuilds the wallet's signed orders from the file without an indexed order to check |
| attribute another wallet’s order to the selected address | rebuilds the wallet's signed orders from the file without an indexed order to check |
| drop signed original order size | rebuilds the wallet's signed orders from the file without an indexed order to check |
| replace the executed order quantity with zero | rebuilds the wallet's signed orders from the file without an indexed order to check |
| present a refusal as a closed accepted order | keeps refused order details unknown and preserves signed fill ownership without original terms |
| rebuild a refused cancellation as a wallet order | does not attribute a close or a refused cancel to a wallet without signed order ownership |
| invent limit terms for a refusal | keeps refused order details unknown and preserves signed fill ownership without original terms |
| source earlier terms from a future record | links signed earlier acceptance to a later close without filling gaps in the traded size |
| treat fills in a gapped window as the lifetime total | links signed earlier acceptance to a later close without filling gaps in the traded size |
| lose the exact total established by a signed full close | links signed earlier acceptance to a later close without filling gaps in the traded size |
| discard earlier observed executions | rejects later fills and resting sizes contradicted by the earlier signed executions |
| count the same signed fill in both windows | rejects later fills and resting sizes contradicted by the earlier signed executions |
| preserve order terms after their record is withdrawn | loads earlier signed order terms and removes their attribution from the download after withdrawal |
| continue exporting a withdrawn primary order file | rebuilds a wallet order from a selected signed record with completed index |
| combine an earlier record accepted after the current record | refuses to join signed order sources with earlier file accepted later |
| ignore incompatible finalized heads across the two sources | refuses to join signed order sources with same height on different forks |
| export the observation hash instead of the order terms root | loads earlier signed order terms and removes their attribution from the download after withdrawal |
| claim an absent index result for an unconfigured index | rebuilds a wallet order from a selected signed record with no index |
| label a missing indexed order as matching | rebuilds a wallet order from a selected signed record with completed index |
| report an order missing before the index has caught up | compares a rebuilt order only with the covered index record (behind) |
| treat a different indexed snapshot as a conflict in this one | compares a rebuilt order only with the covered index record (other snapshot) |
| call an exact indexed order a mismatch | compares a rebuilt order only with the covered index record (match) |
| treat conflicting order terms as matching | compares a rebuilt order only with the covered index record (conflict) |
| report a failed archive as an empty order list | compares a rebuilt order only with the covered index record (failed file) |
| hide a disputed order source | compares a rebuilt order only with the covered index record (dispute) |
| erase an independent order check when its index response arrives | keeps a signed order read in progress while the first index response arrives and clears it on a new range read |
| accept malformed snapshot numbers | accepts only a canonical record number and keeps an already withdrawn order file visible as withdrawn |

**Pre-submission review.**

Reviewed the final diff against main at 7dfffc2, B4, the existing signed fill and order checks, and B3's empty-range export. Traced the independent read, both wallet modes, withdrawal handling, numeric ID and date bounds, index catch-up, source comparison, and the downloaded evidence. Cross-window review found that an earlier signed fill must bound later remaining size and cannot count twice. Tests also uncovered a same-height fork, inconsistent heights for one hash, and an earlier ID accepted later than the selected record. Those observations cannot establish earlier terms. On mobile and desktop the index response could discard a number or a file check already in progress. Fixed the race and preserved invalidation at the next explicit index read. Rechecked the copy deck and the complete restored diff. A mutation initially escaped because a separate indexed row displayed the same failure; the test now checks the independent file panel itself. Used the repository's format description, published vector and tracked UX learnings. The maintained external UX copy was unavailable.

**Not done.**

B4 and FC-09 remain partial. This reconstructs one selected window with an optional earlier source of accepted terms. Missing intervening executions can leave the lifetime traded size unknown. A later index snapshot can legitimately have different state. The CSV records finalized observations as of the read. Public deployment qualification, independent review, and discovery or replay of longer sets of public windows remain open. Exact receipt amounts for nonempty historical orders are next under B3.

- TDD-red: 60a0a15 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/orderEvidence.ts
- TDD-red: 60a0a15 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/outcomes.ts
- TDD-red: 60a0a15 | src/pages/History.test.tsx | src/lib/indexer/tradeFile.ts
- TDD-red: 60a0a15 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 60a0a15 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 60a0a15 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 60a0a15 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 9aea465 | src/components/wallet/WalletSnapshotOrders.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: 6955e6f | src/lib/indexer/outcomes.test.ts | src/lib/indexer/orderEvidence.ts
- TDD-red: 6294fe9 | src/components/wallet/WalletSnapshotOrders.test.tsx | src/components/wallet/WalletSnapshotOrders.tsx
- TDD-red: 175aee2 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: b329e47 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 101, empty order and trade range coverage (#64)

In Wallet > History, choose dates and read the order or trade index. If the completed index read found no records for that wallet and range, **Save details for these dates** downloads one coverage row. It identifies the history list, wallet, network, dates, source read times, final index heights, lag and zero matching records. It includes the exchange's observed date window when available. An index-only report names its scope. A failed exchange read adds the failure to the report and leaves its time blank. The report has no transaction IDs, fees or amounts. A dated recent row keeps its normal record download.

**Red run.**

The red runs used `vitest run src/pages/History.test.tsx -t <case>` and `playwright test --config=e2e/layout.config.ts empty-history.spec.ts`. At 41ce7bd five wallet-route tests failed with “Unable to find an accessible element” for Save details for these dates. They covered both lists, an index-only read, a failed exchange read retaining an old timestamp, and a cache update. At 6345053 five more route cases failed on the missing action, as did two Chrome downloads at mobile and desktop sizes. At 1d82fa5 two real-hook tests found a false empty trade state and a combined download while the first exchange read was offline. A third test found that the screen described known page heights as unknown. At 88798fc the exchange window's earliest date in the order report was undefined. The full suite rejected the initial index-only label for its reading level. At 847389b the Wallet History route also failed on the plain count label. Each failure was observed before its corresponding fix.

**Green run.**

Node 22 with the tracked example settings passed 6,164 Vitest tests in 282 files, TypeScript, all guards and the production build. All 12 local Chrome history cases passed, including the new order download at 320 px with 200% text and trade download at 1280 px. Browser checks used fixture sources. The production build retained its existing chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| mislabel the order list as trades | saves the observed sources for an empty orders range without creating a history row |
| swap the funding wallet and network | saves the observed sources for an empty trades range without creating a history row |
| reverse the UTC range bounds | saves the observed sources for an empty orders range without creating a history row |
| count the coverage record as a trade | saves the observed sources for an empty trades range without creating a history row |
| attach an order-ID column to a report with no orders | saves the observed sources for an empty orders range without creating a history row |
| drop the final page lag and reverse the heights | saves the observed sources for an empty trades range without creating a history row |
| keep the zero report after a recent trade appears | qualifies undated exchange trades in empty range details and removes the report when a dated trade arrives |
| copy an index timestamp into the unobserved exchange column | limits an empty trades report to the index when only the funding wallet is available |
| publish a zero count for a page without an observation time | names the missing observation in a legacy empty order page and keeps known heights visible |
| offer coverage without the last page source | names the missing observation in a legacy empty order page and keeps known heights visible |
| use the query cache update time as a new index observation | uses the actual index page observation in an empty orders report after the cache timestamp changes |
| omit the actual data page timestamp | saves the observed sources for an empty trades range without creating a history row |
| treat a funding-wallet-only index read as covering both sources | limits an empty trades report to the index when only the funding wallet is available |
| reuse a failed exchange response and its retained timestamp | keeps a failed exchange read out of the empty orders report even when the hook retains its old timestamp |
| count a loading exchange read as observed | identifies index-only empty orders while the exchange has loading |
| count a paused exchange read as observed | identifies index-only empty orders while the exchange has offline |
| hide the excluded undated trades | qualifies undated exchange trades in empty range details and removes the report when a dated trade arrives |
| report a first offline trade read as empty | keeps a first offline trade read unknown and adds the observed exchange window after reconnection |
| advertise a combined CSV while the exchange read is paused | keeps an offline exchange trade read out of a combined CSV with nonempty index results |
| substitute requested dates for observed exchange dates | records the observed recent order window even when all recent orders fall outside the selected dates |
| describe a failed exchange read as a completed zero | keeps a failed exchange read out of the empty orders report even when the hook retains its old timestamp |

**Pre-submission review.**

Reviewed the complete diff against main at f55b189, B3's range and failure criteria, the earlier transfer coverage export, wallet account selection, actual recent-history hooks, index pagination and signed receipts. Checked both wallet modes and downloads, offline and failed reads, excluded undated rows, dates and wallet changes, and older cached pages without a page timestamp. A cache write could replace a clicked button and misdate the source observation. The view now follows the actual page read. The review also found a false empty trade list and combined export before a first offline exchange read. Reconnection now switches the report to the observed exchange time and date window. A missing page timestamp no longer hides known heights or labels them unknown. Rechecked the final diff after restoring every mutation. Used the tracked UX learnings because the maintained external copy was unavailable.

**Not done.**

B3 and FC-09 remain partial. The recent API returns a bounded history. A completed index query covers only the data indexed at its recorded height. The coverage file records what the observed sources returned. Fees and totals for nonempty historical orders still require complete execution evidence, and the venue handler, public release-testnet and independent review remain unqualified.

- TDD-red: 41ce7bd | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 41ce7bd | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 41ce7bd | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 41ce7bd | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 1d82fa5 | src/pages/History.test.tsx | src/core/hooks/useTradeHistory.ts
- TDD-red: 1d82fa5 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 88798fc | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 847389b | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 100, signed past-order evidence (#65)

In Wallet > History > Trades > Order History, **Check order file** now checks a past order against the finalized venue record and its committed outcomes file. The screen and both order CSVs show the individual result, acceptance height, finalized height and hash, and file root. A shared file checks each indexed order independently. The wallet distinguishes a full match, conflicting terms, an absent order, a prior-window update and a refused order whose original terms are unknown. Disputes and withdrawals stay visible. A retry clears the old evidence.

**Red run.**

At 478e8b5 the two decoder tests failed on a missing orderEvidence method. The Wallet History route failed on the missing Check order file button. At 160f0d8 all 13 focused tests failed before implementation, including both wallet routes, withdrawal after download, missing terms and a refused cancellation. At ce17e00 review tests found a foreign snapshot's anchor on another order, a cross-window close incorrectly reported as needing an earlier file despite a contradictory state, and unreadable labels on the route. At c5e18e0 an isolated signed fill failed to disprove an incorrect wallet, side, market or traded size. At ee171bf a signed resting update followed by an execution failed to disprove an incorrect remaining size. Focused Vitest runs observed each failure before the corresponding fix.

**Green run.**

Node 22 with the tracked example settings passed 6,145 Vitest tests in 282 files, TypeScript, repository guards and the production build. All ten local Chrome order and trade layout cases passed, including downloads from the signed order check at 320 px with 200% text and at 1280 px. The browser used the published venue vector with fixture index and finalized storage responses and verified both CSVs. The build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| reuse a signed result on a different snapshot | checks an indexed order against its acceptance, executions and final outcome in one signed file |
| conflate an absent order with a prior-window update | distinguishes an order updated without its acceptance in this window from an absent order |
| ignore the final signed outcome time | checks an indexed order against its acceptance, executions and final outcome in one signed file |
| ignore the wallet in a signed fill | uses the side, owner, market and minimum traded size known from a cross-window fill |
| ignore the signed side | uses the side, owner, market and minimum traded size known from a cross-window fill |
| ignore the signed market | uses the side, owner, market and minimum traded size known from a cross-window fill |
| replace accumulated fills with the last execution | replays maker and taker fills, market remainders and later closures in the official window |
| accept inconsistent remaining lots | checks a resting size and exact lot totals above the safe integer limit |
| ignore the accepted limit price | checks an indexed order against its acceptance, executions and final outcome in one signed file |
| round exact order sizes through a JavaScript number | checks a resting size and exact lot totals above the safe integer limit |
| ignore whether the original order carried a limit | replays maker and taker fills, market remainders and later closures in the official window |
| trust the indexed traded quantity | checks an indexed order against its acceptance, executions and final outcome in one signed file |
| ignore the reason in a signed close | rejects facts contradicted by a cross-window close before sending the reader to an earlier file |
| prove an order without the original terms or owner | distinguishes an order updated without its acceptance in this window from an absent order |
| ignore the lower bound on fills in a partial window | uses the side, owner, market and minimum traded size known from a cross-window fill |
| treat a refused cancellation as a refused order | distinguishes a refused order without its terms from a refused cancel request |
| attribute a refused order to a different wallet | distinguishes a refused order without its terms from a refused cancel request |
| attach another snapshot observation to a row | shows the file result for this record only, including a refusal with unproved terms |
| keep earlier proof after a withdrawal from the index | updates each order in a checked snapshot and drops stale proof on retry or index withdrawal |
| report an unchecked order during a retry | updates each order in a checked snapshot and drops stale proof on retry or index withdrawal |
| discard the file read failure | preserves a distinct failure order check on screen and in CSV |
| export the file root in place of the finalized block hash | checks a past order from Wallet History and exports the finalized evidence (funding wallet) |
| lose the order lookup by record number once the acceptance block is known | checks a past order from Wallet History and exports the finalized evidence (funding wallet) |
| offer the file check on trades alone | checks a past order from Wallet History and exports the finalized evidence (funding wallet) |
| label conflicting order terms as a match | preserves a distinct mismatch order check on screen and in CSV |
| ignore later fills when checking a partial resting size | checks the quantity left by a signed resting update even if acceptance was earlier |
| discard the exact remaining size from a partial file | checks the quantity left by a signed resting update even if acceptance was earlier |
| call an incomplete traded total consistent with a full close | checks the quantity left by a signed resting update even if acceptance was earlier |

**Pre-submission review.**

Reviewed the final diff against main at 5aba358, B4's signed evidence and revocation criteria, and the existing order-range deduplication, wallet identity and trade-file checks. Followed both the funding-wallet and trading-key routes, the completed index list, the combined and index-only downloads, and an index withdrawal after a successful match. Review found that a mismatched snapshot could supply an unrelated anchor to the display helper and that partial windows could already disprove some indexed facts. Fixed both test-first. Tracked the exact residual lots after subsequent fills, including cases where the acceptance predates the file. Replaced labels that failed the product copy checks. On retry and failure, both files now carry only the result supported by the current read. Rechecked the restored diff, including previously shipped trade results that still need the exact acceptance block. Used the tracked UX notes because the maintained external copy was unavailable.

**Not done.**

B4 and FC-09 remain partial. A single window can establish an order's displayed terms and final state only if it contains sufficient records. A refused order request can establish a refusal without its full terms. The indexer's aggregate status and reason conventions still need deployed-handler qualification. Linking earlier accepted terms across windows, independently rebuilding past orders from public sources, live release-testnet evidence and independent review remain open.

- TDD-red: 478e8b5 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/orderEvidence.ts
- TDD-red: 478e8b5 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/outcomes.ts
- TDD-red: 478e8b5 | src/pages/History.test.tsx | src/components/wallet/IndexedOrderList.tsx
- TDD-red: 478e8b5 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 478e8b5 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 478e8b5 | src/pages/History.test.tsx | src/lib/indexer/tradeFile.ts
- TDD-red: 478e8b5 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: ce17e00 | src/components/wallet/IndexedOrderList.test.tsx | src/components/wallet/IndexedOrderList.tsx
- TDD-red: ce17e00 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: c5e18e0 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/orderEvidence.ts
- TDD-red: ee171bf | src/lib/indexer/outcomes.test.ts | src/lib/indexer/orderEvidence.ts

## 2026-12-11 - Iteration 99, coverage for an empty transfer date range (#64)

On Wallet > History > Transfers, a user can save the details of a completed date range with zero matching transfers. In Funds added and Sends to wallet the file has one coverage row, with the wallet, network, transfer list, UTC bounds, matching count, both source read times, index heights and exact gap. It includes any undated-record omission. The normal transfer download still applies when individual transfers match.

**Red run.**

At 6d6ec26, two route tests in src/pages/History.test.tsx failed on the missing Save details for these dates button. One completed an empty collected-send read. The other retried a failed deposit page and completed a range that excluded an older deposit. At f94b69f the tests for an unobserved recent send list and deposit log both found a downloadable zero despite the missing recent read time. Each focused Vitest failure was observed before its fix.

**Green run.**

Node 22 with the tracked example settings passed 6,116 Vitest tests in 282 files, TypeScript, repository guards and the production build. Chrome opened the normal wallet route and downloaded both transfer reports at 320 and 1280 px. The isolated browser build supplied successful, empty recent transfer reads and fixture index responses. The four downloads contained both exact UTC bounds, wallet and network identity, both read times and the exact index heights above the JavaScript safe integer limit. Clearing the dates removed the report action. The production build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| offer the deposit coverage report during a failed partial read | exports deposit coverage after a successful empty date filter and withholds it while the index read is incomplete |
| keep a completed report after the recent sends fail | requires a successful recent send read and page observation before saving a zero match |
| count deposits during a failed or loading recent log | withholds an empty deposit report when the recent log is failed |
| drop the observation of an empty recent sends list | downloads coverage for a completed empty collected-send date range without creating a transfer |
| mark an unobserved recent list as empty | requires a successful recent send read and page observation before saving a zero match |
| export an older cached index page with no read time | requires a successful recent send read and page observation before saving a zero match |
| drop the coverage row when there are no transfer rows | downloads coverage for a completed empty collected-send date range without creating a transfer |
| transpose wallet and network identity | downloads coverage for a completed empty collected-send date range without creating a transfer |
| reverse the UTC date bounds | downloads coverage for a completed empty collected-send date range without creating a transfer |
| label a deposit report as sends to wallet | exports deposit coverage after a successful empty date filter and withholds it while the index read is incomplete |
| count undated and out-of-range transfers as matches | keeps undated sends outside the zero count, discloses them and switches back to transfer rows |
| remove the undated-record disclosure from an empty report | keeps undated sends outside the zero count, discloses them and switches back to transfer rows |
| swap processed and target heights | downloads coverage for a completed empty collected-send date range without creating a transfer |
| state that a lagging index has reached its target | downloads coverage for a completed empty collected-send date range without creating a transfer |
| substitute the index read time for the recent source time | downloads coverage for a completed empty collected-send date range without creating a transfer |
| omit the last index read time | downloads coverage for a completed empty collected-send date range without creating a transfer |
| claim complete coverage while a read time is missing | requires a successful recent send read and page observation before saving a zero match |

**Pre-submission review.**

Reviewed the final diff against main at 433fe1c, B3's range export and failed-read requirements, and the existing transfer pager, source observations and nonempty CSVs. The first implementation allowed a zero count when the recent source had no read time. The fix requires successful recent and index observations and explains a missing time, including an older cached index page. Exercised a failed, loading or empty recent list, a failed next page followed by a retry, an undated send, a change to matching dates, clearing dates and switching wallets. A mutation that removed the recent-source guard was initially masked by the timestamp check. The additional screen assertion catches its false empty message alongside a source error. Reviewed the restored diff and reran all gates. The tracked UX notes were used because the maintained external copy was unavailable.

**Not done.**

B3 and FC-09 remain partial. A report covers the sources read for the chosen wallet and dates. The index can still trail its target and recent sources have bounded retention. Completed empty order and trade ranges still lack equivalent downloadable coverage. Independent review and deployed-source qualification remain open.

- TDD-red: 6d6ec26 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 6d6ec26 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: f94b69f | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: f94b69f | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 98, rebuild wallet trades from a finalized snapshot (#65)

In Wallet > History > Trades, enter a network record number to rebuild the selected wallet's trades for the chosen dates. The app gets the snapshot's acceptance block from finalized venue storage and checks the full archive file before listing any fills. The wallet can download those fills even when the index is offline or unconfigured. When a completed index read covers the acceptance block, each file row shows whether the index agrees, differs or lacks the trade. A lagging index shows how far the comparison can go. An indexed trade's existing file check also opens this list.

**Red run.**

At 8f360b8, the focused Vitest runs on the wallet History route, the venue chain reader and the outcomes decoder failed on missing independent file reconstruction, lookup by number and wallet-scoped fills. At a800c16 the component and route tests failed on the missing number picker and file statuses. Review tests at 8e9f39a exposed missing wallet, network and role evidence, an archive fetch for a known withdrawal and a final lookup without the discovered height. Chrome also failed on the absent wallet column. At 58567ec three checks failed on a lagging index, missing comparison metadata and the lost block reference on retry. At 742964c an indexed network retry still displayed a stale manual file error. The full copy suite rejected 12 labels. At 300e612 four component cases failed on the revised network-record and wallet labels before the copy fix.

**Green run.**

With Node 22 and the tracked example settings, 6,105 Vitest cases passed in 282 files. TypeScript, repository guards and the production build passed. Eight local Chrome cases passed at 320 px with 200% text and 1280 px. The browser opened Wallet History, checked an indexed fill, reloaded and used the record number directly, then downloaded and inspected the file. These tests used fixture network responses. The build reports its existing chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| require an indexed height for an independent lookup | discovers the accepted block from finalized storage when a wallet supplies only the snapshot number |
| accept an indexed reference that disagrees with the chain | rejects wrong acceptance height |
| accept a discovered block beyond the finalized head | rejects an invalid discovered acceptance block (59) |
| return the snapshot ID as its block number | discovers the accepted block from finalized storage when a wallet supplies only the snapshot number |
| drop wallet fills on the taker side | reconstructs wallet fills from the verified file with exact amounts and inclusive date bounds |
| include trades belonging only to other wallets | reconstructs wallet fills from the verified file with exact amounts and inclusive date bounds |
| exclude a trade at the beginning of the selected dates | reconstructs wallet fills from the verified file with exact amounts and inclusive date bounds |
| exclude a trade at the end of the selected dates | reconstructs wallet fills from the verified file with exact amounts and inclusive date bounds |
| substitute lots for the archived base amount | reconstructs wallet fills from the verified file with exact amounts and inclusive date bounds |
| fetch an archive already known to be withdrawn | uses a known withdrawal on a manual lookup without rereading its file |
| lose the block association on a manual retry | keeps a manual retry tied to the previously observed indexed block while pending and after failure |
| omit the discovered acceptance block from the final observation | pins the discovered acceptance height on the second read of a manual file |
| lose the selected file result | reads a chosen snapshot with the index unconfigured and exports only this wallet's trades |
| accept an invalid entered snapshot number | accepts the largest exact snapshot number and leaves other snapshot numbers unread |
| treat every archived fill as missing from a completed index | rebuilds the wallet's missing fill from a checked snapshot and separates it from the index (funding wallet) |
| report an omitted fill before the index could contain it | attributes an empty index comparison to its last processed height 299 |
| treat the acceptance height as still outside the index | attributes an empty index comparison to its last processed height 300 |
| label a missing index row as a match | rebuilds the wallet's missing fill from a checked snapshot and separates it from the index (funding wallet) |
| equate conflicting terms when trade IDs match | compares a conflicting index row with the original file and removes the rebuilt download on withdrawal |
| keep the rebuilt download after an index withdrawal | compares a conflicting index row with the original file and removes the rebuilt download on withdrawal |
| export the observed block as the network genesis | reads a chosen snapshot with the index unconfigured and exports only this wallet's trades |
| replace the index observation with the chain height | attributes an empty index comparison to its last processed height 299 |
| lose the second wallet role on a self-trade | labels the wallet role independently for a rebuilt both trade |
| make independent rebuilds depend on a successful index page | reads a chosen snapshot with the index unconfigured and exports only this wallet's trades |
| hide trade reconstruction on a network without an index | reads a chosen snapshot with the index unconfigured and exports only this wallet's trades |
| claim an empty wallet range implies no trades at all | reports a standalone snapshot with no wallet fills without exporting its records |
| show an old manual file status for a new network retry | keeps an indexed network retry distinct from the previous manual file check |

**Pre-submission review.**

Reviewed the final diff against main at 9f28427, B4's public-source rebuild and revocation criteria, and earlier trade receipt, date range and withdrawal changes. Followed the funding-wallet and trading-key routes, a cold read without the index, and retries after failure, dispute or withdrawal. Fixed missing source identity and wallet roles in the download, pinned the second lookup to the discovered acceptance height, suppressed requests for known withdrawals and preserved the association with indexed receipts across retries. Review also found a false missing-trade claim when the index had yet to reach the snapshot, and a stale error when switching from a manual file check to a network retry. The final copy pass replaced terms that failed the product's reading checks. The tracked UX notes were available for review. The maintained external copy was unavailable.

**Not done.**

B4 and FC-09 remain partial. This reconstructs one chosen operator snapshot. An empty wallet result applies only to its file and date range. Past-order reconstruction across windows, deployed handler qualification, an independent public-source rebuild and independent review remain open. The fixture browser runs supply no release-testnet evidence.

- TDD-red: 8f360b8 | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts
- TDD-red: 8f360b8 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/outcomes.ts
- TDD-red: 8f360b8 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 8f360b8 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 8f360b8 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 8f360b8 | src/pages/History.test.tsx | src/lib/indexer/tradeFile.ts
- TDD-red: 8f360b8 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: a800c16 | src/components/wallet/WalletSnapshotTrades.test.tsx | src/components/wallet/WalletSnapshotTrades.tsx
- TDD-red: 8e9f39a | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 58567ec | src/pages/History.test.tsx | src/components/wallet/WalletSnapshotTrades.tsx
- TDD-red: 742964c | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 300e612 | src/components/wallet/WalletSnapshotTrades.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 97, last successful index page in wallet transfers (#64)

In Wallet History, Funds added and Sends to wallet show when the last successful index page was read and how far it was behind its target. The CSV carries its UTC read time, processed height, target and exact gap. The recent transfer list's read time keeps its own column. Partial results retain the last successful observation and the reason the read stopped.

**Red run.**

At 20cc9df, focused Vitest runs on src/pages/History.test.tsx and src/lib/indexer/client.test.ts failed three tests. The client discarded the collection page metadata, and the screens omitted the expected gaps of 7 and 11 blocks. At 6f42261 two additional wallet tests failed on a missing index read time and missing blank cells before the first successful read. At c42e0bb three route tests failed when clearing dates lost the observation, older cached pages lacked an unknown-coverage message, and an empty deposit page omitted its observed gap.

**Green run.**

With Node 22 and the tracked example settings, 6,060 Vitest cases passed in 281 files. TypeScript, repository guards and the production build passed. Local Chrome opened the normal Wallet History route at 320 and 1280 px, applied a day, and downloaded two deposits and one collected send with exact values above the safe integer limit. All four tab and viewport combinations passed. This used an isolated production build with fixture index responses and a remembered public test account. The build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| discard metadata on transfer pages | retains the validated collection page metadata independently of the health preflight |
| record epoch instead of the successful page read time | preserves partial collection coverage and read age across a failed next page and cache update |
| report the first page in a multi-page read | shows and exports the last validated deposit page's age and height gap for the chosen dates |
| hide unknown coverage on an older cached page | shows that older cached collection pages have unknown coverage until the next successful read |
| move the last read time forward on retry or cache update | preserves partial collection coverage and read age across a failed next page and cache update |
| report the target as the processed height | shows and exports the last validated deposit page's age and height gap for the chosen dates |
| report the processed height as the target | shows and exports the last validated collection page's age and height gap for the chosen dates |
| round the gap at heights beyond safe integer precision | shows and exports the last validated collection page's age and height gap for the chosen dates |
| drop the cached-page disclosure | shows that older cached collection pages have unknown coverage until the next successful read |
| mislabel the index read as the recent transfer list | shows and exports the last validated deposit page's age and height gap for the chosen dates |
| report a synchronized page as behind | preserves partial collection coverage and read age across a failed next page and cache update |
| omit empty index columns before a dated read | keeps the exchange timestamp and blank index columns until a dated deposit page succeeds |
| drop the observed source columns when dates are cleared | keeps collection page coverage when clearing dates and removes it on wallet change |
| discard the last page gap in the download | shows and exports the last validated deposit page's age and height gap for the chosen dates |
| use the recent transfer timestamp for the index column | keeps the exchange timestamp and blank index columns until a dated deposit page succeeds |
| hide the observation on an empty deposit page | shows the last page's coverage on an undated deposit list even when the page was empty |
| round the exported processed height | shows and exports the last validated deposit page's age and height gap for the chosen dates |
| claim an older cached page had reached its target | shows that older cached collection pages have unknown coverage until the next successful read |

**Pre-submission review.**

Compared the final diff with main at 62fe108, B3's continuous coverage and date-range export criteria, and the earlier work on recent transfer dates, retries and paged reads. Followed wallet-only collection and deposit paths, mixed-source rows, a failed next read, refresh, wallet change and deployment change. Review found that clearing the date filter hid an existing valid page observation, and that previously cached pages lacked an explanation for unknown heights. Test-first fixes keep the last successful observation available with or without dates and show an explicit gap in the evidence for older caches. The final diff and restored probes confirmed that health preflight values, gateway read times and later cache changes cannot replace the page observation. The review used the tracked UX notes because the maintained external copy was unavailable.

**Not done.**

B3 and FC-09 remain partial. The read time is the browser's time of receipt, and the target is the height reported by the indexer. A completed traversal can still trail the chain. Live handler and release-testnet qualification, independent public-source reconstruction and independent review remain open.

- TDD-red: 20cc9df | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: 20cc9df | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 6f42261 | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 6f42261 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: c42e0bb | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: c42e0bb | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 96, trade check results in wallet history and exports (#65)

Wallet History shows the result of each trade check in the receipt and in both dated trade downloads. Two fills in the same snapshot can now show different file results. When a finalized observation supports a result, all three views identify its height and block hash. A later withdrawal supersedes an earlier match.

**Red run.**

At 35aade2 the wallet route exported an unchecked result for a mismatching fill or disputed window. At 7bbbcc1 the focused History tests produced 19 failures for missing or mislabeled results and observations. Both viewport cases in the indexed-trades Chrome spec downloaded an unchecked result for the mismatching fill. At 151bcbc the focused History run exposed four stale rechecks, including a changed commitment that triggered an archive request. A separate test failed when a manual recheck regressed behind the post-download head.

**Green run.**

With Node 22 and the tracked example settings, the full Vitest suite passed 6,051 cases in 281 files. TypeScript, repository guards and the production build passed. Eight Chrome tests passed across wallet trades and orders at 320 px with 200% text and at 1280 px. The downloaded rows for two trades in one window carried the correct individual result and observation after one archive read. The production build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| attribute an index withdrawal to an older accepted block | keeps a later index withdrawal separate from the block that previously proved inclusion |
| drop the block that actually recorded a withdrawal | carries a finalized withdrawal into the indexed receipt and download |
| ignore a later index withdrawal | keeps a later index withdrawal separate from the block that previously proved inclusion |
| lose the in-progress network read result | clears prior evidence in both downloads while a new network check is running |
| mislabel a file lookup as a network lookup | clears prior evidence in both downloads while a new file check is running |
| report failed network reads as unchecked | exports signed inclusion and its observation height in the combined wallet CSV and clears them on recheck |
| mislabel a failed file comparison | withholds a signed match when the final read changes after downloading (changed root) |
| treat a disputed record as an ordinary accepted window | labels a checked disputed consistently in the receipt and both trade downloads |
| offer a file-pending result for an empty window | reports an empty operator window for a selected fill without offering a file check |
| discard an accepted block while the file still needs a check | reads the selected indexed trade's finalized commitment on demand and keeps file inclusion unchecked |
| promote an archive mismatch to a match | labels a checked mismatch consistently in the receipt and both trade downloads |
| disconnect CSV evidence from the wallet receipt | labels a checked mismatch consistently in the receipt and both trade downloads |
| export acceptance height instead of the observation height | labels a checked disputed consistently in the receipt and both trade downloads |
| export a file root as the finalized block ID | labels a checked mismatch consistently in the receipt and both trade downloads |
| lose the per-fill result from the on-screen record | labels a checked mismatch consistently in the receipt and both trade downloads |
| hide the finalized observation on a withdrawn receipt | carries a finalized withdrawal into the indexed receipt and download |
| allow a regressing finalized withdrawal on recheck | refuses a conflicting finalized observation across manual checks (older withdrawal) |
| fetch an archive despite a changed prior commitment | refuses a conflicting finalized observation across manual checks (changed root) |
| forget the newer head observed after the file download | refuses a conflicting finalized observation across manual checks (after file advances) |
| forget the last valid observation on a failed retry | refuses a conflicting finalized observation across manual checks (retry after failure) |
| leave finalized withdrawals actionable on the receipt | carries a finalized withdrawal into the indexed receipt and download |

**Pre-submission review.**

Compared the final diff with main at d77509e, B4's proof-status and withdrawal requirements, and the earlier history, download and verified-buy changes. Followed the funding wallet and trading-key routes, both dated exports, archive lookup, failed reads, manual retries and later withdrawals. Review found that sequential checks could accept an older withdrawal, a conflicting commitment or a fork at the same height. The fix retains the last valid observation for the active range and validates both reads before using them. A withdrawal reported only by the index clears any earlier evidence of inclusion. A fresh range clears the scope. Verified these findings with failing route tests first, then the final diff and restored probes. The review used the tracked UX notes because the external maintained copy was unavailable.

**Not done.**

B4 and FC-09 remain partial. These checks use the venue's published file vector and fixture network replies. The deployed handler, independent public-source rebuild and review, and release-testnet qualification still need evidence.

- TDD-red: 35aade2 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 35aade2 | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx
- TDD-red: 7bbbcc1 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 7bbbcc1 | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx
- TDD-red: 151bcbc | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx

## 2026-12-11 - Iteration 95, historical buy proceeds from the checked file (#64)

Wallet > History > Trades calculates historical buy proceeds from a checked archive record, even when no recent exchange receipt exists. The receipt and both dated CSVs use the exact base amount and the fee for the wallet's side. They identify the source and explain any contradictory amounts. A withdrawal or new range read clears file-derived totals.

**Red run.**

At baeeb8c both funding-wallet and trading-key route tests failed to find the gross amount after a successful file check. At 5a5a3fa the verified window lacked matchingBaseAmount, three receipt cases failed on missing totals or reasons, and the route tests for excess fees and disagreeing sources lacked the expected messages. Chrome reached the matching record at both widths and could not find its 400-unit buy receipt. At 854f123 a valid disagreement in a group of repeated exchange records incorrectly produced a total, and two wallet tests failed to find the mixed-range disclosure.

**Green run.**

With Node 22 and the example settings, 6,042 Vitest cases passed in 281 files. TypeScript, repository guards and the production build passed. Eight Chrome checks passed across trades and orders at 320 px with 200% text and at 1280 px. The checked trade showed 400 units gross, 1 unit in fees and 399 net. The downloaded CSV contained the same amounts and named the source. The production build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| substitute quote units for base units | returns the exact archived base amount only for the fully matched fill |
| accept the right trade ID with different row fields | returns the exact archived base amount only for the fully matched fill |
| round the archived unsigned 128-bit amount | returns the exact archived base amount only for the fully matched fill |
| reuse a withdrawn file receipt | withholds file proceeds when inclusion or the finalized observation is missing or withdrawn |
| release file amounts without a finalized anchor | withholds file proceeds when inclusion or the finalized observation is missing or withdrawn |
| disconnect the verified window from wallet receipts | shows exact historical buy proceeds from a checked file for a trading key |
| omit the finalized range evidence when calculating receipts | shows exact historical buy proceeds from a checked file for a trading key |
| charge the taker fee to a maker buy | subtracts only the buyer's fee from an exact archive amount on a self-trade |
| round gross before subtracting the wallet fee | subtracts only the buyer's fee from an exact archive amount on a self-trade |
| discard a valid zero net receipt | retains exact zero net and rejects a file fee above the available base |
| allow negative historical buy proceeds | retains exact zero net and rejects a file fee above the available base |
| report a total despite an exchange disagreement | keeps conflicting archive and exchange receipts unresolved and accepts agreeing sources |
| inspect only the first exchange receipt for a contradiction | keeps a valid disagreement visible alongside incomplete or repeated exchange receipts in either order |
| treat an incomplete exchange receipt as a contradictory amount | keeps a valid disagreement visible alongside incomplete or repeated exchange receipts in either order |
| attribute archived proceeds to the exchange receipt | shows exact historical buy proceeds from a checked file for a trading key |
| hide the buy amount source on the receipt | shows exact historical buy proceeds from a checked file for a trading key |
| omit amount provenance from the downloaded row | shows exact historical buy proceeds from a checked file for a trading key |
| lose the reason the file fee prevents a total | explains unavailable historical buy totals when the fee values disagree |
| lose the reason the exchange and file disagree | explains unavailable historical buy totals when the sources values disagree |
| describe a contradictory receipt as missing in a mixed range | explains unavailable historical buy totals when the fee values disagree |

**Pre-submission review.**

Reviewed the final diff against main at 163f2eb, B3's date-range export acceptance, and the earlier archive, wallet-side and exchange-receipt checks. Followed the normal indexed and reconciled paths, verified exact arithmetic near the u128 limit, valid zero amounts, both sides of a self-trade, repeated exchange records, mismatched fields and withdrawal. A checked file with a contradictory valid exchange receipt or a fee above gross keeps the original fee visible and explains the missing totals. The review corrected a duplicate receipt masking a disagreement and a range summary implying a missing receipt when sources actually conflicted. The maintained external UX notes were unavailable for comparison, so the review used the tracked copy.

**Not done.**

B3 and FC-09 remain partial. A buy needs a matching checked file or a usable exchange receipt. Live venue-indexer responses, independent rebuilding, independent review and release-testnet qualification remain open. The Chrome fixture uses the venue's published vector and fixture network responses.

- TDD-red: baeeb8c | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: baeeb8c | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: baeeb8c | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx
- TDD-red: baeeb8c | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 5a5a3fa | src/lib/indexer/outcomes.test.ts | src/lib/indexer/outcomes.ts
- TDD-red: 5a5a3fa | src/lib/indexer/tradeReceipts.test.ts | src/lib/indexer/tradeFile.ts
- TDD-red: 5a5a3fa | src/lib/indexer/tradeReceipts.test.ts | src/lib/indexer/tradeReceipts.ts
- TDD-red: 854f123 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 854f123 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 854f123 | src/lib/indexer/tradeReceipts.test.ts | src/lib/indexer/tradeReceipts.ts

## 2026-12-11 - Iteration 94, verify a wallet trade against the signed archive (#65)

Wallet > History > Trades can check an indexed trade against the archive named by the finalized venue record. The wallet verifies the whole file, compares the indexed fields and reads the finalized snapshot again. Both dated trade CSVs record inclusion with its observed block height and hash. Changing or rereading the range clears the check.

**Red run.**

The first two Vitest wallet-route tests (7df5648) failed to find Check trade file. At e370127 the archive reader was missing, finalized storage returned no archive URL, and seven more route cases lacked the file check. The tests include a wrong price, a switched commitment, stale or competing heads, withdrawal, dispute and a failed post-download read. At 65b4989 three review cases failed: the evidence had no live announcement and neither oversized response body was cancelled. At 58500e3 both Chrome widths could not reach the lookup for the vector's funding wallet in the old fixture, which used another wallet and date. The copy suite rejected two uses of signed. At c7c8f19 the route tests failed to find the new network-file wording. At 3f60e90 four review cases exposed stale withdrawals, forked disputes and impossible status or height changes for the same hash.

**Green run.**

With Node 22 and the example settings, 6,028 tests passed in 281 files. TypeScript, repository guards and the production build passed. Eight Chrome checks passed across trade and order history at 320 px with 200% text and at 1280 px. The browser read the venue vector, checked its inclusion and downloaded the fresh block reference. The build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| skip the finalized archive directory | reads the archive directory from the same finalized venue only for a requested trade file |
| keep the SCALE address as hex | reads the archive directory from the same finalized venue only for a requested trade file |
| fetch the wrong archive path | checks every byte of the published snapshot path without sending credentials or following redirects |
| send credentials with the file request | checks every byte of the published snapshot path without sending credentials or following redirects |
| allow archive redirects | checks every byte of the published snapshot path without sending credentials or following redirects |
| send the wallet page origin to the archive | checks every byte of the published snapshot path without sending credentials or following redirects |
| allow a credential in the archive address | rejects an unusable archive address before reading it (embedded URL credentials) |
| double the archive deadline | aborts a stalled archive request at the read deadline |
| leave an oversized declared body open | cancels a pending body immediately on the header byte limit |
| leave an oversized streamed body open | cancels a pending body immediately on the stream byte limit |
| trust archive bytes without parsing or hashing | rejects a failed or incompatible file (http) |
| skip the fresh finalized read | withholds a signed match when the final read changes after downloading (stale withdrawal) |
| ignore a replacement file commitment | withholds a signed match when the final read changes after downloading (changed root) |
| accept conflicting finalized blocks at the same height | withholds a signed match when the final read changes after downloading (fork at same height) |
| accept a different status at the same finalized hash | withholds a signed match when the final read changes after downloading (same block withdrawal) |
| allow one finalized block at two heights | withholds a signed match when the final read changes after downloading (same hash at another height) |
| lose an observed withdrawal after the download | withholds a signed match when the final read changes after downloading (revoked) |
| label a mismatching indexed trade as verified | keeps an indexed fill unverified when its price differs from the signed file |
| omit file evidence from the indexed CSV | checks the complete archive file against a fresh finalized record before reporting a trade match on screen and in CSV |
| omit file evidence from the combined CSV | exports signed inclusion and its observation height in the combined wallet CSV and clears them on recheck |
| export the acceptance height as the observation height | exports signed inclusion and its observation height in the combined wallet CSV and clears them on recheck |
| leave a file request running across range reads | stops a pending file request when the wallet starts a new range read |
| drop the live announcement for changed evidence | announces changes in the trade evidence while leaving numeric fields quiet |

**Pre-submission review.**

Reviewed the final diff against c5c773a, B4 acceptance, the earlier finalized-snapshot adapter, outcome verifier and both wallet exports. Checked the funding-only and trading-key routes, source changes, known withdrawals, status announcements, stale or conflicting finalized responses, byte limits and exact CSV column values. Review fixes cancel oversized bodies, announce inclusion changes, use plain wording and validate the second block before applying either positive or negative evidence. The copy guard was kept intact. The maintained external UX notes were unavailable for comparison, so the review used the tracked copy.

**Not done.**

B4 and FC-09 remain partial. Matching a file establishes inclusion at the reported finalized block. A later withdrawal can change the result. The official venue vector, a fixture RPC and example index responses exercise the local flows. Deployed handler responses, independent public-source rebuilding, independent review and release-testnet qualification remain open. Buy-side totals without a recent exchange receipt are the next B3 slice.

- TDD-red: 7df5648 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 7df5648 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 7df5648 | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx
- TDD-red: 7df5648 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: e370127 | src/lib/indexer/tradeFile.test.ts | src/lib/indexer/tradeFile.ts
- TDD-red: e370127 | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts
- TDD-red: 65b4989 | src/components/wallet/IndexedTradeList.test.tsx | src/components/wallet/IndexedHistoryList.tsx
- TDD-red: 65b4989 | src/components/wallet/IndexedTradeList.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 65b4989 | src/lib/indexer/tradeFile.test.ts | src/lib/indexer/tradeFile.ts
- TDD-red: 58500e3 | e2e/layout/indexed-trades.spec.ts | e2e/layout/main.tsx
- TDD-red: c7c8f19 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 3f60e90 | src/pages/History.test.tsx | src/lib/indexer/tradeFile.ts
- TDD-red: 3f60e90 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx

## 2026-12-11 - Iteration 93, one order download for the selected dates (#64)

Wallet > History > Orders offers one CSV for the selected dates after both sources have been read. It includes recent exchange-only orders and the latest indexed outcome per shared ID, newest first. Each source keeps its own units and read time. Rows include UTC bounds, coverage, index heights, gap and withdrawal-check status. The recent and indexed downloads remain available when conflicting records prevent a combined file.

**Red run.**

The first two route tests at 6d1f936 failed to find Export orders for these dates. Four more at 5bda76a failed on the missing action, missing conflict message and an old wallet's order remaining visible after switching wallets with the same device key. At 4d20b0d the review tests found an export for orders with contradictory shared terms and a recent CSV that turned an unknown side into Sell. The Chrome fixture lacked the new action at both widths. At 6ccfee3 a paused first exchange read offered the combined file and an entirely unkeyed range omitted its source hint. Two copy checks flagged hard-to-read messages. The shorter offline wording was specified at 99d2328 and the route test failed to find it before the copy change.

**Green run.**

With Node 22 and the example settings, 5,992 tests passed in 280 files. TypeScript, repository guards and the production build passed. Six Chrome layout tests passed across trades and orders at 320 px with 200% text and at 1280 px. The order checks read the downloaded bytes for the record source, both time columns, the long reason and the exact 128-bit lot quantity. The build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| remove the funding wallet from the recent cache key | scopes recent order history |
| export before the first exchange read starts | waits for the first exchange read |
| show a paused first read as an empty list | waits for the first exchange read |
| offer a combined file on an exchange failure | exports an index-only order after |
| disconnect the completed index download | exports one order per ID across both |
| drop indexed outcomes | exports one order per ID across both |
| drop exchange-only orders | exports one order per ID across both |
| replace an indexed overlap with an exchange record | exports one order per ID across both |
| reverse chronological order | exports one order per ID across both |
| reverse the order of large same-time IDs | retains exact exchange-only order amounts |
| accept an ID larger than u64 | names the source download when every |
| hide the source of every excluded order | names the source download when every |
| ignore a shared ID with different markets | preserves the source downloads when an overlapping order has a different market |
| ignore a shared ID with different sides | preserves the source downloads when an overlapping order has a different side |
| ignore a shared ID with different order types | preserves the source downloads when an overlapping order has a different type |
| accept different market IDs for exchange repeats | withholds the combined download for conflicting recent order market |
| accept incompatible exchange fill amounts | withholds the combined download for conflicting recent order amount |
| round the exact exchange price | retains exact exchange-only order amounts |
| round the exact exchange amount | retains exact exchange-only order amounts |
| report the requested amount as traded | retains exact exchange-only order amounts |
| swap the exchange coin units | retains exact exchange-only order amounts |
| mislabel the indexed source | exports one order per ID across both |
| drop a legacy pair label | keeps the exchange side unknown |
| export an unknown recent side as a sale | keeps the exchange side unknown |
| hide a skipped order in CSV coverage | retains exact exchange-only order amounts |
| omit which source supplies shared IDs | exports one order per ID across both |
| omit the undated exchange window disclosure | retains exact exchange-only order amounts |
| swap UTC date boundaries | exports one order per ID across both |
| use the index read time for the exchange | exports one order per ID across both |
| use the exchange read time for the index | exports one order per ID across both |
| misplace the index height and gap | exports one order per ID across both |
| lose the withdrawn-record check | exports one order per ID across both |

**Pre-submission review.**

Compared the branch with main at 1c678b9, B3 acceptance, the gateway mapper, account query keys, index paging and the earlier trade and order exports. Checked both wallet routes, source failures, paused first reads, empty successful reads, repeated and conflicting IDs, date bounds, sort ties above the safe integer limit, and separate coin and lot fields. Review fixes preserve unknown sides, prevent cross-wallet reuse, disclose skipped orders and prevent an unreached exchange from supplying an empty contribution. Both source files stay available on a conflict. The tracked UX learnings guided the review because the maintained external copy was unavailable.

**Not done.**

B3 and FC-09 remain partial. Shared IDs use the latest indexed outcome in the requested range. Different market, side or order type prevents combining the sources when both records identify that term. Indexed lot units and exchange coin amounts are reported independently. Orders have no measured fees or trade totals. Historic buy receipts, independent review, public-source rebuilding and release-testnet qualification remain open.

- TDD-red: 6d1f936 | src/pages/History.test.tsx | src/components/wallet/OrderCsv.tsx
- TDD-red: 6d1f936 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 6d1f936 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 6d1f936 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 5bda76a | src/pages/History.test.tsx | src/core/hooks/useOrderHistory.ts
- TDD-red: 4d20b0d | src/pages/History.test.tsx | src/components/wallet/OrderCsv.tsx
- TDD-red: 4d20b0d | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 6ccfee3 | src/pages/History.test.tsx | src/core/hooks/useOrderHistory.ts
- TDD-red: 6ccfee3 | src/pages/History.test.tsx | src/components/wallet/OrderCsv.tsx
- TDD-red: 99d2328 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 92, finalized trade snapshots in wallet History (#65)

In Wallet > History > Trades, a user can select an indexed fill and check its operator snapshot against the configured venue's finalized chain state. The receipt shows the trade file root, the ID and height of the finalized record, and whether the record is disputed or its window is empty. A finalized withdrawal marks the affected receipt and date-range downloads. A failed read leaves the original receipt available for retry.

**Red run.**

At 101a325 the two wallet History tests failed to find the Check network record button. At 42f5f4b, the focused Vitest run failed 18 tests. The chain reader and service lacked tradeSnapshotAnchor, and both wallet routes lacked the action or its result. At 61af542 the receipt omitted the finalized height of a disputed record and treated an empty window as a pending file check. The copy suite flagged the word block in two labels. At 5b0615b the route test could not find Final network record ID. The browser fixture initially returned a nonempty index page without a cursor. After supplying a valid cursor, both layout tests reached the receipt and failed on the absent action before the corrected fixture passed through its snapshot scope.

**Green run.**

With Node 22 and the example settings, 5,971 tests passed in 280 files. TypeScript, repository guards and the production build passed. Six local Chrome checks passed across order and trade history at 320 px with 200% text and 1280 px with default text. They cover the lookup action, withdrawn receipts and the existing trade download. The build retains its chunk-size warning.

**Mutation probes.**

| Restored change | Failing test |
| --- | --- |
| read snapshot storage at the best block | pins a Accepted operator record |
| read the height at the best block | pins a Accepted operator record |
| accept an unsafe JSON integer | rejects a rounded codec number |
| round a large hexadecimal snapshot ID | pins a Accepted operator record |
| accept a different indexed genesis | refuses an incompatible indexed reference |
| skip the finalized venue identity | rejects a finalized runtime |
| trust the storage key without checking the summary ID | rejects another snapshot |
| ignore the indexed acceptance block | rejects wrong acceptance height |
| accept a height beyond finality | rejects an acceptance after |
| accept a short finalized hash | rejects an acceptance after |
| accept an incomplete file root | rejects short root |
| treat governance as an operator record | rejects governance |
| accept an unknown status | rejects unknown status |
| disconnect the service from its configured reader | uses the configured reader for a selected trade |
| lose the finalized block hash | reads the selected indexed trade |
| hide a failed on-demand read | keeps an indexed receipt readable |
| discard the finalized withdrawal | carries a finalized withdrawal |
| drop the terminal status from downloads | carries a finalized withdrawal |
| omit the lookup on the trading-key route | distinguishes a disputed snapshot |
| present an active dispute as an accepted window | keeps finalized provenance |
| treat an empty window as a pending file check | reports an empty operator window |
| omit the lookup on the funding-wallet route | reads the selected indexed trade |

**Pre-submission review.**

Reviewed the complete branch against main at aef23d8, B4 acceptance, the pinned venue record layout, the outcomes file verifier, and the trade reconciliation, withdrawal and export behavior in PRs #194 through #197. Checked both wallet routes, read failure and retry, identity checks at the finalized block, exact large integers and the status of exported evidence. Review found an ambiguous empty operator window and missing provenance for a disputed observation. Both now have explicit route coverage. A failed recheck clears the earlier observation. The tracked UX learnings guided the copy review because the external maintained copy was unavailable.

**Not done.**

B4 and FC-09 remain partial. The configured RPC supplies this observation. Showing an operator's root does not establish that the individual fill is in the signed file. The wallet still needs the full outcomes.scale comparison and a fresh withdrawal check before reporting inclusion. Deployment of the venue indexer, release-testnet evidence, independent rebuilding and independent review remain open.

- TDD-red: 101a325 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 101a325 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 101a325 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 42f5f4b | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 61af542 | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 5b0615b | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 42f5f4b | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts
- TDD-red: 42f5f4b | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts

## 2026-12-11 - Iteration 91, one trade download for the selected dates (#64)

Wallet Trade History offers a date-range CSV after reading the recent exchange window and the selected index range. It uses the full list in displayed order, including records beyond the first screen. An overlapping trade uses its indexed wallet receipts. Self-trades retain both receipts and count the fill size and quote amount once. Each row carries its source, UTC bounds, both available read times, index lag and withdrawal-check coverage. The separate source downloads remain available.

**Red run.**

The two initial History tests at 426923c failed to find the combined download after both sources were read. The four tests at 077e6c1 included recent-only decimals and index-only rows after a successful empty exchange read. All four failed on the missing action. At 293630a the new assertions found a combined export for conflicting receipts, a missing legacy pair and a missing reference to excluded rows. At e82773a the route showed a sale for an unknown side and accepted two different market IDs. The focused green run passed 234 tests across the History route and indexed receipt list.

**Green run.**

With Node 22 and the tracked example settings, 5,938 tests passed in 280 files. Application TypeScript, repository guards and the production build passed. Four local Chrome layout tests passed for dated trades and orders at 320 px with 200% text and at 1280 px with default text. The trade checks read both rows of the actual CSV download. The production build retained its chunk-size warning.

**Mutation probes.**

| Deliberate change, restored | Test that failed |
| --- | --- |
| export only the first visible page | keeps recent and indexed downloads distinct across a mixed page boundary |
| omit recent-only fills | exports one reconciled trade range |
| drop the second wallet receipt | keeps both wallet receipts in a reconciled |
| count trade size on both wallet receipts | keeps both wallet receipts in a reconciled |
| drop the per-side fee | keeps both wallet receipts in a reconciled |
| round the large indexed gross | exports one reconciled trade range |
| round the matched net | exports one reconciled trade range |
| remove a withdrawal mark | exports one reconciled trade range |
| swap record sources | exports one reconciled trade range |
| swap the requested UTC bounds | exports one reconciled trade range |
| use the index time for the exchange read | exports one reconciled trade range |
| use the exchange time for the index read | exports one reconciled trade range |
| omit the undated-record disclosure | exports one reconciled trade range |
| omit the scope of the index read | exports one reconciled trade range |
| hide a failed withdrawal lookup | exports indexed trades after a successful empty exchange read |
| misplace the last-page height columns | exports indexed trades after a successful empty exchange read |
| offer a combined file after a failed exchange read | removes matched amounts from the list and download when the exchange read is failed |
| offer a combined file while the exchange is loading | removes matched amounts from the list and download when the exchange read is loading |
| round an older exact exchange price | retains the pair symbol |
| lose the exchange quote sum | exports exact exchange amounts in coin units |
| substitute gross for net coins | exports exact exchange amounts in coin units |
| put a coin-denominated fee in the smallest-unit column | exports exact exchange amounts in coin units |
| omit a legacy market symbol | retains the pair symbol |
| report a missing trade side as a sale | retains the pair symbol |
| omit the location of excluded records | exports exact exchange amounts in coin units |
| permit a conflicting wallet receipt | allows identical exchange repeats once but withholds a mixed export for a conflicting receipt |
| ignore a conflicting market ID | allows identical exchange repeats once but withholds a mixed export for a conflicting market ID |
| reject identical repeated receipts | allows identical exchange repeats once but withholds a mixed export for a conflicting receipt |
| omit the completed index read from History | exports one reconciled trade range |

**Pre-submission review.**

Compared the final diff with main at 4f14b4a and the B3 acceptance criteria. Reviewed the date filters, funding-wallet and device-key routing, source readiness, exact receipt mapping and CSV escaping, including the earlier trade list, source reconciliation, matched buy amounts and withdrawn snapshots in #193 through #196. The first version silently chose one of two contradictory recent-only receipts and lost legacy pair and side information. The final export accepts equivalent repeats, identifies conflicting receipts, keeps the available market symbol and leaves an unknown side blank. Records lacking a usable ID or time have a source-specific download and the combined file names the omission. The first browser assertion misread CSV line endings; inspecting the downloaded bytes and correcting the test verified the file in both layouts. The tracked UX learnings were used because the maintained external copy was unavailable.

**Not done.**

Issue #64 and FC-09 remain partial. Historical buy proceeds still depend on a matching wallet receipt. The recent exchange window and an index that trails its target can leave gaps. The source-specific files remain available when a combined file cannot be produced. Live venue-indexer qualification, independent rebuilding and review, and a reconciled order-range download remain open.

- TDD-red: 426923c | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx
- TDD-red: 426923c | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 426923c | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 426923c | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 426923c | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 077e6c1 | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx
- TDD-red: 293630a | src/pages/History.test.tsx | src/components/wallet/TradeCsv.tsx
- TDD-red: 293630a | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: e82773a | src/pages/History.test.tsx | src/pages/History.tsx

## 2026-12-11 - Iteration 90, withdrawn snapshots in wallet History (#65)

Wallet History checks the index for withdrawn snapshots after reading a nonempty order or trade date range. The dated lists and their CSVs mark affected records and report whether the complete withdrawal list could be checked. The final range page, source identity and pagination bounds keep the check scoped to the selected index. A failed check preserves the account records and any withdrawal marks already known for that source.

**Red run.**

The initial History tests (fb45d08) failed on a missing withdrawal mark and three missing coverage warnings. The expanded route, cache and client run at d2ecd5e had 17 failures, including a missing order mark, no cancellable list request, no exported row marker helper, and acceptance of mismatched metadata and duplicate cursors. The corrected query assertion at 6b2dfb7 failed on the missing metadata selection with the original query. Review tests at 86222a6 failed on a second fill missing its withdrawal mark, a reopened range showing old evidence and a valid text-sorted page being refused.

**Green run.**

With Node 22 and the tracked example settings, 5,924 tests passed in 280 files. TypeScript, repository guards and the production build passed. Four Chrome layout tests passed for dated orders and trades at 320 px with 200% text and 1280 px with default text. The browser self-trade case checked the withdrawal mark and coverage notice. The build retained its chunk-size warning.

**Mutation probes.**

| Deliberate change, restored | Test that failed |
| --- | --- |
| omit the list source selection | asks for the withdrawn list identity |
| accept a different genesis | refuses the whole withdrawn list for an index on a different network |
| accept a different deployment | refuses the whole withdrawn list for an index with a new deployment |
| accept an index older than the range | refuses the whole withdrawn list for an older index height |
| accept pages from different heights | refuses the whole withdrawn list for a moving index height |
| accept an earlier cursor on the last page | refuses the whole withdrawn list for a reused cursor |
| accept a repeated snapshot ID | refuses the whole withdrawn list for a duplicate snapshot ID across pages |
| round large snapshot IDs | asks for the withdrawn list identity |
| stop after the first withdrawn page | checks all withdrawn snapshot pages |
| publish a prefix after a later failure | keeps row evidence and discloses a withdrawn-list gap on error |
| require numeric ID order from a text index | follows opaque cursors |
| ignore cancellation of the withdrawn list | stops a pending withdrawn-list |
| omit the range source when reading withdrawals | keeps row evidence and discloses a withdrawn-list gap on deployment |
| read the withdrawn list before the final page | checks withdrawals once |
| skip a range ending on an empty page | checks withdrawals once |
| read withdrawals for an entirely empty range | checks withdrawals once |
| reuse evidence after a deployment changes | retains a known withdrawal |
| discard row-level evidence on other pages | keeps a withdrawal reported by an earlier |
| ignore evidence learned after an earlier read | applies later withdrawal evidence |
| omit withdrawal marks on trades | checks all withdrawn snapshot pages |
| omit withdrawal marks on orders | marks only orders with withdrawn |
| hide a failed check on screen | keeps row evidence and discloses a withdrawn-list gap on error |
| omit withdrawal coverage from the CSV | marks only orders with withdrawn |
| mutate the original account records | marks withdrawn snapshot rows |

**Pre-submission review.**

Reviewed the full diff against main at 4d3eaa2, #65 and the earlier proof verifier, indexed order history, trade reconciliation and matched receipts (#122, #191, #194 and #195). Tested both dated History tabs, exports, stop and reread, terminal empty pages and source changes. The first version lost evidence from another range and from earlier rows for the same snapshot. The final version shares affirmative marks by URL, genesis and deployment while the query cache is retained. A numeric ordering assumption also rejected IDs ordered as text. The reader now follows opaque cursors and rejects duplicates. An existing mixed-status fixture now uses separate snapshot IDs. Order conflicts are checked before applying shared marks. Reviewed the final data path for wallet and date changes, stale evidence, unchanged recent-only downloads and transfer reads. The review used the tracked UX learnings copy because the external maintained copy was unavailable.

**Not done.**

Issue #65 and FC-09 remain partial. These are fixture-backed index checks. Public handler responses, signed-file inclusion against a finalized venue anchor, an independent rebuild and independent review remain open. A completed lookup can mark a withdrawal. Every other indexed row keeps its existing unchecked proof status.

- TDD-red: fb45d08 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: fb45d08 | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: fb45d08 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: d2ecd5e | src/lib/indexer/cache.test.ts | src/lib/indexer/cache.ts
- TDD-red: d2ecd5e | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: 6b2dfb7 | src/lib/indexer/client.test.ts | src/lib/indexer/queries.ts
- TDD-red: 86222a6 | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 86222a6 | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 86222a6 | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts

## 2026-12-11 - Iteration 89, matched buy receipts in wallet History (#64)

Wallet Trade History shows exact gross and net buy proceeds when a recent exchange receipt matches the indexed fill for that wallet. The date-range CSV carries the same smallest-unit amounts and identifies the exchange receipt in its amount note. The index supplies the fee and snapshot status. The receipt can establish an amount even when the snapshot is marked withdrawn. A failed or loading exchange read removes the extra amounts from both outputs.

**Red run.** The two route tests at 1ef1c6b failed on a missing gross value of 90071992547409930040 and two blank CSV cells. At d2d2f56, 20 focused tests failed on the missing matching behavior, shared unit converter and mixed-range notice. Review tests at 42d0f80 exposed false matches on price, lots and wallet role, identical receipts discarded as ambiguous, and an unreadable date that threw. The mapper lacked the exact execution terms. At 2cdb856, removing the source-state guard exposed stale totals in two route tests. At 59932ab, the screen and export failed their revised wording assertions. Removing the optional execution declaration also failed the TypeScript contract test.

**Green run.** With Node 22 and the tracked example settings, 5,900 tests passed in 280 files. Application TypeScript, the separate trade type contract check, repository guards and the production build passed. Four local Chrome layout checks passed for indexed trades and orders at 320 px with 200% text and 1280 px with default text. The matched-receipt screen and CSV were exercised through the wallet History route using a trade produced by the gateway mapper. The build retained the existing chunk-size warning.

**Mutation probes.**

| Deliberate change, restored | Test that failed |
| --- | --- |
| ignore the trade ID | withholds a receipt with a mismatched trade ID |
| ignore trade time | withholds a receipt with a mismatched timestamp |
| ignore the wallet side | withholds a receipt with a mismatched wallet side |
| admit a reverted exchange fill | withholds a receipt with a mismatched reverted exchange fill |
| ignore the exchange market ID | withholds a receipt with a mismatched market ID |
| ignore the asset pair | withholds a receipt with a mismatched base coin ID |
| ignore the received ticker | withholds a receipt with a mismatched received coin |
| ignore the executed base amount | withholds a receipt with a mismatched gross and executed base |
| ignore the quote sum | withholds a receipt with a mismatched quote sum |
| accept the other wallet fee | withholds a receipt with a mismatched wallet fee |
| ignore gross minus fee | withholds a receipt with a mismatched receipt arithmetic |
| round a large net | shows exact buy proceeds |
| round a large gross | shows exact buy proceeds |
| drop an exact zero net | matches taker and maker |
| assign a self-trade buy receipt | refuses ambiguous repeats |
| ignore the gateway maker or taker | withholds buy totals when the gateway execution disagrees on role |
| ignore the execution price | withholds buy totals when the gateway execution disagrees on price |
| ignore the execution lots | withholds buy totals when the gateway execution disagrees on lots |
| select a conflicting repeated receipt | accepts equivalent repeated |
| discard a conflicting duplicate | accepts equivalent repeated |
| swap the mapped execution role | reads my side and my fee |
| allow an amount beyond u128 | converts exact receipt |
| omit the current exchange read | shows exact buy proceeds |
| label a partially known CSV as all unknown | exports only matched buy proceeds |
| remove the source from CSV rows | exports only matched buy proceeds |
| remove the receipt source on screen | shows exact buy proceeds |
| keep a failed cached read | removes matched amounts from the list and download when the exchange read is failed |
| keep a loading cached read | removes matched amounts from the list and download when the exchange read is loading |
| remove optional execution terms from the public trade type | keeps gateway execution terms exact and optional (TypeScript) |

**Pre-submission review.** Compared the final diff with main at 2223ffa, #64 and the gateway receipt, indexed export and reconciliation work in #143, #182, #193 and #194. Checked both wallet sides, self-trades, exact zero, u128 bounds, matching fields, old records, ambiguous duplicates, wallet and date changes, outages, and pure-index and recent-only views. The first version rejected matching duplicate receipts and did not detect a disagreement in the raw execution terms. Matching now accepts equivalent repeats and checks the role, unit price and lots retained by the gateway mapper. The shared trade-key reader rejects an unreadable date. A second review added checks for stale receipts and the optional public type. The source notice failed the reading-level test at 1.57 syllables per word. The shorter words in the final notice passed. The external UX file was unavailable, so the review used its tracked copy.

#64 and FC-09 remain partial. Buys outside the recent source window and self-trades without a separate wallet-side buy receipt keep their indexed fee and unknown totals. Old mapped records can be matched by wallet side, ID, time, coin pair, amounts and fee. New records also check the execution role, price and lots. Testnet handler qualification, independent rebuilding and independent review remain open. The two source downloads retain their respective coverage.

- TDD-red: 1ef1c6b | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 1ef1c6b | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 1ef1c6b | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: d2d2f56 | src/lib/indexer/tradeReceipts.test.ts | src/lib/indexer/tradeReceipts.ts
- TDD-red: d2d2f56 | src/lib/wallet/exactCapacity.test.ts | src/lib/wallet/exactCapacity.ts
- TDD-red: d2d2f56 | src/lib/wallet/exactCapacity.test.ts | src/lib/wallet/overview.ts
- TDD-red: 42d0f80 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/venue/mapping.ts
- TDD-red: 42d0f80 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/types.ts
- TDD-red: 59932ab | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 88, reconcile exchange and indexed wallet trades (#65)

Wallet Trade History now shows one dated entry for each identifiable fill after the index returns the complete selected range. The list matches the exchange and index by trade ID, orders fills newest first and retains the index record for an overlap, including withdrawn records. A self-trade keeps both wallet receipts. Each row in the combined list identifies its source. An exchange row without a usable ID or time stays visible separately if the recent read returned it. Each download keeps its original source coverage and units.

**Red run.** At fa3869d, four `src/pages/History.test.tsx` route tests failed. Three could not find the combined list and one could not find the recent trade ID after an index error. At 21fcd6a, switching funding wallets with the same device key left the old pair visible with the real trade hook, and the mixed-source route lacked a labelled list. A review found two ambiguous controls. At 955f842 the unmatched-record explanation and the source-specific recent export button were both missing. The tests ran with the tracked example settings.

**Green run.** With Node 22 and the tracked configuration example, 5,869 tests passed in 279 files. TypeScript, repository guards and the production build passed. Four local Chrome layout checks passed for indexed order and trade receipts at 320 px with 200% text and 1280 px with default text. Mixed-source interactions were checked through the normal wallet History route in the component suite. The production build retained the existing chunk-size warning.

**Mutation probes.**

| Deliberate change, restored | Failing test in History.test.tsx |
| --- | --- |
| omit recent fills | reconciles overlapping recent and indexed |
| omit indexed fills | reconciles overlapping recent and indexed |
| put oldest first | reconciles overlapping recent and indexed |
| replace revoked overlap with the exchange copy | keeps different trade IDs at the same time |
| mislabel exchange rows | labels the source of each trade |
| mislabel indexed rows | labels the source of each trade |
| render matched fills twice | reconciles overlapping recent and indexed |
| drop historical unmatched rows | labels the source of each trade |
| hide the available exchange ID after an index error | keeps a recent fill readable |
| hide source scope before index read | keeps recent and indexed downloads distinct |
| claim a gap on complete matches | keeps recent and indexed downloads distinct |
| show price in place of size | labels the source of each trade |
| show size in place of price | labels the source of each trade |
| export only unmatched recent rows | keeps recent and indexed downloads distinct |
| reuse a different funding wallet cache | reads a new funding wallet |
| ignore a completed range | reconciles overlapping recent and indexed |
| drop exchange trades when the index fails | keeps a recent fill readable |
| drop the second wallet leg | keeps both wallet receipts when |

The single-wallet-side test initially passed with the second leg removed. The existing indexed self-trade test and the new mixed-source self-trade test at 9787c01 both failed on the missing taker when that change was reapplied. Restoring the code made both pass.

**Pre-submission review.** Reviewed the full diff against main at 5470074, issue #65, the outcomes verifier in #122, the indexed CSV in #182 and the wallet receipts in #193. Followed the gateway mapping, account cache, range reader, overlap ordering, receipt groups, paging and both download paths. The cache key now includes the funding wallet. The original generic export label could imply a complete combined download. Recent and indexed downloads now name their respective sources when both are available. A separate note explains exchange records that could not be matched. Rechecked incomplete and failed reads, source and wallet changes, malformed IDs, equal timestamps, a mixed page boundary and both roles of an overlapping self-trade. The inline-copy guard flagged two object properties on one line and passed after they were formatted separately. The maintained external UX file was unavailable, so the review used the tracked copy.

#65 and FC-09 remain partial. The UI reads fixture-backed gateway and index data in these checks. Further work includes obtaining the finalized snapshot anchor and current revocation evidence for an individual fill, qualifying the live indexer handler and order projection, demonstrating an independent rebuild and recording independent review. A historical buy without a matched receipt still has unknown gross and net proceeds. #64 tracks matched buy receipts separately.

- TDD-red: fa3869d | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: fa3869d | src/pages/History.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 21fcd6a | src/pages/History.test.tsx | src/core/hooks/useTradeHistory.ts
- TDD-red: 955f842 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: fa3869d | src/pages/History.test.tsx | src/pages/History.tsx

## 2026-12-11 - Iteration 87, indexed trade receipts on the History screen (#64)

Trade History shows the connected wallet's indexed fills for a completed date range. Each fill appears once with its UTC time, exact terms, block, snapshot and evidence status. Each side belonging to the wallet has a labelled receipt. Sells show exact gross, fee and net amounts. Buys show the measured fee and explain the missing received amount. A self-trade has two receipts under a single fill. The screen shows ten fills per page. The CSV keeps its original log order and exports every wallet side in the range.

**Red run.** At 19c015c four tests failed on the missing list in the normal History route. At 624c8ca two more route tests failed on labelled terms and paging. Both phone and desktop browser tests failed to find a sell receipt, and the standalone receipt suite could not import the new display. At ef98d66 the review caught a missing CSV disclosure on a screen page containing only sells even though the range contained a buy. At 64ff664 the tests caught a counterparty fee and a self-trade counted twice under mutation. At 3518a9a a test failed because the notice did not say which totals the CSV left blank.

**Green run.** With Node 22 and the tracked configuration example, 5,855 tests passed in 279 files. Application TypeScript, repository guards and the production build passed. Four browser layout checks passed across orders and trades at 320 px with 200% text and at 1280 px with default text. The browser displayed a maximum 128-bit quote amount and two self-trade fees. The build retains its existing bundle-size warning.

**Mutation probes.** All 36 distinct changes made targeted tests fail and were restored.

| Tests | Changes caught |
| --- | --- |
| Wrong wallet, receipt groups, known sell amounts | Accept duplicate fills or another wallet's fill, include a counterparty receipt, lose either wallet role, swap sides, fees or received coins, reject a zero net amount, accept an excessive fee, round gross or fee, invent a buy receipt |
| Labelled indexed terms, UTC time | Lose the withdrawn mark, report the wrong height, swap price or quote sum, omit visible UTC time |
| Inclusive range CSV | Repeat self-trade size or quote volume, put a zero in a missing buy-net cell |
| Self-trade, exact sequence and fill, local navigation | Discard the first receipt, sort only by log position, reverse the tie order, change page size, break either page button, count the two roles as separate fills, truncate the export, reuse a page from another range |
| Existing order list | Use trade page labels or navigation on orders, leave a shortened order list on a missing page |
| Receipt and CSV notices | Lose the range-wide CSV notice, show it for sells alone, lose a buy receipt's explanation, remove the download reference from the notice |

The initial counterparty probe passed because the test checked only for the expected fee. The added absence check caught the extra role and its fee. The count check separately catches counting receipt rows as fills.

**Pre-submission review.** Compared the final diff with main at ba6b18a, #64, the original #182 trade export, #191 order list and #192 Funds changes. Followed the normal History route through wallet and tab changes, cached dates, complete and interrupted reads, zero and missing receipts, duplicate fills, self-trades, local pagination and the full-range download. The initial integration lost the existing buy disclosure near the export. The final notice identifies the CSV and covers all pages, while the per-receipt explanation stays with the buy. Rechecked CSV order, units, escaping, evidence labels, visible UTC time and keyboard-readable field groups. The external UX notes were unavailable, so the review used the tracked copy.

**Not done.** Issue #64 and FC-09 remain partial. Fixture-backed reads exercise the UI. The venue's deployed handler, historical base receipts, independent rebuilding and independent review still need evidence. The recent exchange list and completed index range can overlap. Matching trades across sources is the next frontend slice under #65.

- TDD-red: 19c015c | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 624c8ca | src/components/wallet/IndexedTradeList.test.tsx | src/components/wallet/IndexedTradeList.tsx
- TDD-red: 624c8ca | src/components/wallet/IndexedTradeList.test.tsx | src/lib/indexer/tradeReceipts.ts
- TDD-red: 624c8ca | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryList.tsx
- TDD-red: 624c8ca | src/components/wallet/IndexedOrderList.test.tsx | src/components/wallet/IndexedOrderList.tsx
- TDD-red: 19c015c | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 86, native wallet totals and unlocked funds (#60)

Funds and its Advanced tab show the native wallet total and the unlocked amount separately. The wallet total includes free and reserved coins from one account read. Frozen coins already belong to the account. Home uses the same exact total. Add uses the unlocked balance and still reserves fees and the wallet minimum when calculating Max.

**Red run.** At b5862b6 five tests failed. Funds showed only the unlocked amount, hid fully locked and unmeasured native coins under Hide zero, and the chain reader lacked the detailed read. At ba1a59d nine of ten additional source, cache and Funds checks failed. A further test failed when the frozen field was missing. The native Add Max regression already passed with a larger wallet total present. Both browser checks failed to find the native total before the implementation. At 8fcc5db four review checks failed because Home showed the unlocked figure under the wallet-total label and Add described the unlocked figure as the whole wallet. A separate over-balance check failed on its message. The first full run caught a long word in that message. At 9931318 the copy and Add tests both failed before the wording was simplified.

**Green run.** With Node 22 and the tracked configuration example, 5,836 tests passed in 278 files. Application TypeScript, repository guards and the production build passed. The browser checks passed at 320 px with 200% text and 1280 px with default text. The build retains the existing bundle-size warning.

**Mutation probes.** Thirty-one distinct deliberate changes made targeted tests fail. All were restored before the full run.

| Tests | Changes caught |
| --- | --- |
| One account observation, maximum native total | Omit reserved coins, add frozen twice, round the sum, ignore frozen when sizing, allow negative unlocked units, reject the largest valid total, replace local holdings with zero |
| Missing fields, invalid amounts, legacy holdings | Substitute zero for missing reserved or frozen, accept invalid free or reserved, accept an overflowing sum, return total from the spendable-only API |
| Funding address, spendable-only cache, changing native total | Omit the catalogue, use the wrong wallet, discard old spendable values, treat a legacy amount as the total, size from the new total, substitute unlocked for the new total, drop the total from memo dependencies |
| Funds labels, unread native parts, unknown zero | Swap native and local sources, expose either cached wallet component during an unavailable read, lose the cached-total indicator, hide a partial zero, label unlocked as total, drop the missing-total message |
| Home and Add | Report unlocked as the total on Home, mislabel Add's source, calculate Add Max from locked holdings, describe unlocked funds as all wallet holdings |

The first cache probe passed incorrectly because the fixture recreated the asset list at every render. Commit 2975b00 holds the catalogue stable and catches a change to the total with identical unlocked funds. Funds already hid a stale value through its status label. At 6b7e875 the row-level tests also caught stale totals and unlocked amounts reaching a caller behind that label.

**Pre-submission review.** Reviewed the final diff against main at c2bf858, #60, the exact figures in #188 and the freshness rules in #190. Traced the chain read through the service and query cache to Funds, Advanced, Home, Add, Send and the existing wallet provider. Found that Home and Add used the same label for two different values. After the review tests failed, Home adopted the Funds total and Add identified its unlocked input. Rechecked cached and partial data, a total-only update, hiding zero, overflows, values beyond JavaScript number precision and the existing fee and minimum rules. The external UX notes were unavailable, so the review used the tracked copy.

**Not done.** Issue #60 and FC-08 remain partial. Local assets keep their existing on-chain balance and transfer restrictions. For native Add, the unlocked figure uses the existing free-minus-frozen rule with a floor of zero. Fees and the minimum still apply. Fixture results cover the frontend behavior. Independent review and release-testnet evidence for locked funds, source freshness and in-flight transfers remain open.

- TDD-red: b5862b6 | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts
- TDD-red: ba1a59d | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: ba1a59d | src/core/hooks/useFunds.freshness.test.tsx | src/core/hooks/useOnChainBalances.ts
- TDD-red: ba1a59d | src/core/hooks/useFunds.freshness.test.tsx | src/core/hooks/useFunds.ts
- TDD-red: b5862b6 | src/pages/Funds.test.tsx | src/lib/wallet/overview.ts
- TDD-red: b5862b6 | src/pages/Funds.test.tsx | src/pages/Wallet.tsx
- TDD-red: b5862b6 | src/pages/Funds.test.tsx | src/copy/funds.ts
- TDD-red: 8fcc5db | src/pages/Home.test.tsx | src/pages/Home.tsx
- TDD-red: 8fcc5db | src/pages/Transfer.fees.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 8fcc5db | src/pages/Transfer.fees.test.tsx | src/copy/moveFunds.ts

## 2026-12-11 - Iteration 85, indexed orders in wallet History (#64)

Order History now shows the latest recorded result for each indexed wallet order in the selected dates. Each row pairs exact sizes, prices, traded lots and source references with their units. A completed read opens on the newest orders, with ten shown at a time. The CSV includes the whole range from any page. The read time and its age appear alongside the index’s last reported height gap.

**Red run.** Three History tests failed at 2f015cf because dated wallet orders had no on-screen list. Two more failed at 5ab8d4c for labelled values and paging with a full-range export. At 5710859 both browser checks failed before the order details were available. At 43de04d the review tests caught a missing index read age and an empty list left on screen after its rows disappeared. Two companion tests exercised navigation between cached ranges and a plain-text sell reason.

**Green run.** With Node 22 and the tracked configuration example, 5,807 tests passed in 278 files. The application typecheck, repository guards and production build passed. Both browser checks passed at 320 px with 200% text and at 1280 px with default text, including a maximum 128-bit amount and a 120-character reason. The new browser spec typechecked separately. The build retains its existing bundle-size warning.

**Mutation probes.** All 20 deliberate changes made a targeted test fail. Each change was restored before the full suite.

| Test | Changes caught |
| --- | --- |
| Labelled terms, plain-text sell reason, latest order outcome | Swapped lot amounts, rounded a price, displayed an absent field, mislabelled a sell, dropped its reason, used the wrong snapshot ID, lost the withdrawn mark, replaced the recorded outcome, hid the visible time |
| Pages locally and exports the whole range | Increased the page size, broke each navigation button, enabled next on the last page, reversed the sort, truncated the CSV |
| Shortened list, switching between cached ranges | Retained an invalid page after a list shrank, left an empty list visible, reused the page number from another range |
| Ages the index read independently of the order dates | Froze the age, used the selected range start as the read time |

**Pre-submission review.** Reviewed the full changes against f8c307c, #64, the #182 trade export, #189 order export and #190 Funds work. Followed the normal wallet route through date selection, multi-page reads, stops, failures, conflicting revisions, account and tab switches, local navigation and download. The review found that an absolute read timestamp alone missed the requested age. Both indexed range views now reuse the existing age display. The list also clears when emptied and starts on the newest page for a different cached range. Rechecked the final diff, UTC dates, unit labels, optional market-order fields, accessibility markup, narrow layout, query boundaries and existing trade CSV behavior. The external UX notes were unavailable, so the review used the tracked copy.

**Not done.** Issue #64 and FC-09 remain partial. Browser and application tests use index fixtures. Live handler responses, independent rebuilding and review, and historical buy receipts still need evidence. Indexed trade fills still have a dated export and await on-screen display. The optional whole-e2e typecheck reports the same six existing declaration errors on main and this branch.

- TDD-red: 2f015cf | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 2f015cf | src/pages/History.test.tsx | src/components/wallet/IndexedOrderList.tsx
- TDD-red: 2f015cf | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 43de04d | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 43de04d | src/pages/History.test.tsx | src/components/wallet/HistoryLastRead.tsx

## 2026-12-11 - Iteration 84, wallet and exchange balance freshness (#60)

Funds ages the wallet and exchange readings separately. A cached reading goes out of date after one minute without a successful update. The other source can remain usable. Funds, its Advanced tab and Home indicate which reading is old. Add withholds its wallet remainder and Max, and Send and Simple stop offering balance-based sizing from an old exchange amount. An open Simple review after adding funds updates its balance line when the source changes.

**Red run.** At b91721a, six tests failed and three passed. Five-minute-old cached amounts still appeared ready, a suspended read never expired, and Funds and the Add estimate lacked the stale message. At 036d165, 12 focused tests failed across the real balance observers, Home and Simple. These covered future timestamps, a quiet exchange, a pending refresh, a locked device and Max and percentage buttons using cached balances. At 74d6f45 a suspended-tab test failed because the app disabled refetch on focus. At 78b5ece two tests failed because Simple and an already-open funded review did not identify an expired exchange reading. The test also changes the amount after recovery. At 5ea53d7 a shortened cutoff and a locked-device focus retry each failed their new regression check.

**Green run.** With Node 22 and the tracked configuration example, 5,793 tests passed in 277 files. TypeScript, the repository guards and the production build passed. The build retains its existing bundle-size warning.

**Mutation probes.** 25 deliberate changes made targeted tests fail and were restored. One additional attempt removed only the Send Max eligibility guard. Max still rejected stale funds because its source amount had already been withheld. Bypassing both protections made the Send test fail. The equivalent Add test also caught provision of a stale wallet amount.

| Targeted test | Changes caught |
| --- | --- |
| 59-second-old, identifies only the old | shorten or extend the cutoff, ignore expiry, set either source's cache lifetime to infinity, borrow the other source's age |
| future-dated | accept a future timestamp generally, or ignore it for the exchange or wallet only |
| keeps a silent pending | remove the exchange poll, hide expiry behind an in-flight request |
| stops timed exchange | keep polling a locked device, retry it on focus |
| suspended tab | skip either overdue read on return |
| marks the silent, names a silent | show checking for cached stale funds, swap either source label on Home |
| explains an aging, disables Send Max | lose the stale wallet explanation, enable Add or Send Max from stale inputs |
| does not size Simple | reuse stale amounts for percentage buttons, lose the distinct stale message |
| opens a fresh review for the original | drop the current balance from the funded review |

**Pre-submission review.** Reviewed the final changes against main at 93d42b2, #60, the one-balance work in #188, the stream and query-cache writers, and the existing Home, Advanced, Simple, Add and Send flows. The application-wide focus policy left a resumed tab dependent on throttled timers. The suspended-tab test now makes the overdue reads refresh on focus. Simple's amount buttons were accepting cached values independently of the read status. The funded review retained a second copy of the old balance after the query recovered. Both now use the current source state. Confirmed that a pending read cannot mask an overdue value, identical successful amounts can restore freshness, different source ages remain independent and a locked device stops automatic exchange checks. Checked all changes again against the original transfer and trade tests. The maintained external UX notes were unavailable, so the review used the tracked copy.

**Not done.** #60 and FC-08 remain partial. The minute is measured from the app's receipt of a successful reading. It does not date the underlying ledger event. The one-minute limit follows the existing order-book freshness interval and leaves time for the active wallet read every 12 seconds and the exchange check every 30 seconds. Locked native wallet units, in-flight reconciliation, independent review and release-testnet qualification still need work or evidence. The tests use fixture data and do not submit a live transaction.

- TDD-red: b91721a | src/core/hooks/useFunds.freshness.test.tsx | src/core/hooks/useFunds.ts
- TDD-red: b91721a | src/core/hooks/useFunds.freshness.test.tsx | src/core/hooks/useOnChainBalances.ts
- TDD-red: b91721a | src/core/hooks/useFunds.freshness.test.tsx | src/lib/wallet/balanceFreshness.ts
- TDD-red: b91721a | src/pages/Funds.test.tsx | src/lib/wallet/overview.ts
- TDD-red: b91721a | src/pages/Funds.test.tsx | src/pages/Wallet.tsx
- TDD-red: b91721a | src/pages/Transfer.fees.test.tsx | src/components/wallet/WalletRemainder.tsx
- TDD-red: 036d165 | src/pages/Home.test.tsx | src/copy/funds.ts
- TDD-red: 036d165 | src/pages/Home.test.tsx | src/pages/Home.tsx
- TDD-red: 036d165 | src/features/simpleTrade/SimpleTrade.test.tsx | src/features/simpleTrade/SimpleTrade.tsx

## 2026-12-11 - Iteration 83, indexed order exports for a wallet and date range (#64)

Order History can export the connected wallet's indexed orders for the selected dates. Each CSV row gives the latest recorded outcome for one order in that range, its UTC date, exact lots, lots traded, optional limit price, reason and source snapshot. Order records do not contain fees or gross and net trade amounts. Those cells stay blank and the file explains why. The trade and order exports now include the last data page's processed height, target and gap.

**Red run.** At 933185f, three History tests failed because the order read action was missing. At 79d2632, 18 tests failed and one passed against the old code. The client lacked the dated order query and the UI could not distinguish a completed read, a partial read or conflicting revisions. At d0ac8f8, four tests failed on a priced market order, the recorded outcome and traded-lot labels, and the state after stopping. At caac508, five tests failed on missing final-page metadata and an unsupported range passed to a transfer reader. At 36005c5, two tests failed before the height-gap wording met the copy guard. Commit 0609988 caught cache collisions between the two tabs and between end dates during mutation testing.

**Green run.** With Node 22 and the tracked configuration example, 5,773 tests in 276 files passed. TypeScript, the repository guards and the production build passed. The build retains its existing bundle-size warning.

**Mutation probes.** Observed 39 failing probe runs across 38 distinct deliberate changes, all restored. Removing the price guard was checked separately for a changed limit price and for switching to a market order.

| Test name or pattern | Changes caught |
| --- | --- |
| requests the connected account | drop the account filter, start-date filter or snapshot-first order |
| indexed order range reads | request trades for orders, skip either date bound, accept missing dates or transfer ranges, use preflight heights, trust wrong-network or redeployed data, allow an unidentified index |
| refuses a limit price attached | accept a priced market order |
| names a successfully read empty order range | remove the order read action |
| clears the last wallet, keeps an order range separate | share results across wallets, start dates, end dates or order/trade tabs |
| withholds an order export when | resume an old deployment's cursor |
| withholds conflicting | ignore changed market, side, price/type or size, or contradictory dates, traded lots, outcome, reason or revocation in one snapshot |
| exports each order once | duplicate a revision, round traded lots, hide revocation, invent a zero fee, omit the missing-total disclosure, report first-page heights or mislabel historical coverage |
| reads both inclusive boundaries | turn a missing market price into zero |
| keeps a partial order range, does not export an index failure | allow a partial download or call a failed read empty |

**Pre-submission review.** Reviewed the changes against main at 37dfaca, #64, the existing #182 trade export, the index schema and the normal wallet History flow. Traced account disclosure, inclusive bounds, pagination and stop/resume, deployment changes, exact quantities, revocations and conflicting revisions. Preflight heights can differ from the final page, so both exports now use metadata from the actual last page. The low-level reader now rejects unsupported transfer ranges before it sends an account. The copy guard prompted simpler outcome, progress and height-gap wording. Mutation testing found a redundant order-type comparison: validated market and limit orders necessarily differ in whether they have a price. Removed the redundant check and verified both a type change and a changed limit price still block the download. Rechecked wallet, tab and date changes, failure versus empty results, and the full diff with those fixes. The external maintained UX notes were unavailable; review used the tracked copy.

**Not done.** #64 and FC-09 remain partial. The on-screen list still uses recent gateway orders. A complete index read covers the pages returned by that deployment for the requested dates. It has no pinned chain height across pages and does not prove live chain coverage or verify a snapshot root. Historical buy-side base receipts, independent review and qualification of a deployed venue indexer still need evidence.

- TDD-red: 933185f | src/pages/History.test.tsx | src/components/wallet/IndexedTradeExport.tsx
- TDD-red: 933185f | src/pages/History.test.tsx | src/components/wallet/IndexedHistoryExport.tsx
- TDD-red: 933185f | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 933185f | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 933185f | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 79d2632 | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: 79d2632 | src/lib/indexer/client.test.ts | src/lib/indexer/queries.ts
- TDD-red: d0ac8f8 | src/lib/indexer/rows.test.ts | src/lib/indexer/rows.ts

## 2026-12-11 - Iteration 82, one exchange holding per coin (#60)

Funds and the Advanced trading screen show one exchange holding per coin. Its total is the exact sum of ready and held amounts. A separate line shows the wallet reading and opens Add with that coin selected. Coin IDs distinguish shared tickers. Only three measured zeros hide a coin. Loading, an unreadable component, a failed read with an older value and an absent trading device have distinct messages. No pending transfer amount contributes to the total.

The Add and Send forms retain the selected coin across balance updates. Max waits for a current source balance and Add also needs a known native fee-coin balance. The wallet balance cache checks which wallet supplied a read, rejects duplicate assets and ignores closed or lagging stream updates.

**Red run.** At 4ebc11e, five Funds tests failed on exact totals, coin-specific Add links, partially unknown holdings and failed refreshes. At 3e687f2, 33 tests failed across Funds, the Advanced Funds tab, Add and Send, and the balance calculations. The old overview rounded amounts, omitted reserved units, hid an unknown coin and reused cached amounts. At f1d7cb2 the snapshot tests exposed foreign-wallet reads, duplicate assets and cache publication from a foreign stream. At 9567dc5, three tests still failed after preserving the existing wire decoder's malformed-amount error. At f762ccb, three review tests failed on a wallet switch, a missing fee-coin amount and identical coin names. Both Chrome sizes also failed to find the Add action for a specific coin ID. At 3d541ac a failing filter test showed the zero state needed to disclose the scope of the native wallet read.

**Green run.** With Node 22 and the tracked configuration example, 5,721 tests across 276 files passed. TypeScript, all repository guards and the production build passed. Chrome passed both Funds checks at 320 px with 200% text and 1280 px with 100% text. The build retains its existing bundle-size warning.

**Mutation probes.** All 34 distinct mutations were caught and restored. One test initially checked the stale exchange total without checking its individual parts. Commit 1c81650 checked each amount and exercised a lagged stream. Closing a stream during that gap masked a missing close guard, so 336f702 tested a live close and a gap separately.

| Test name or pattern | Changes caught |
| --- | --- |
| adds only | omit held coins, count wallet twice, use floating-point total |
| invalid, ignores rounded | fall back to the rounded balance, ignore the u128 range, drop precision below one unit, report a partial total as known |
| keeps the two sources | trust stale exchange amounts, trust stale wallet amounts |
| hides known zero, ignores rounded | hide a partly unread coin |
| shows the full exchange, embeds recent, gives each coin | display held as ready, place wallet amount in total |
| opens Add for each | use ticker in Add link |
| names Add unambiguously | remove duplicate IDs, omit id from accessible action |
| names a .* wallet read | report stale as failed, omit loading state, label stale wallet value as loading |
| without promising a read | show indefinite checking when no device |
| does not claim an empty | empty on bad catalogue |
| hides only a fully known zero | ignore Hide zero toggle, omit wallet scope with hidden rows, claim all coins are zero |
| partially unknown coin | omit partial explanation |
| disables Send Max | use cached send balance |
| disables Add Max, holds local Add Max | allow failed wallet Max, ignore unknown native fee balance |
| opens the exact Add coin | match ticker before exact ID |
| keeps the same selected coin | switch to a ticker after exact coin disappears |
| refuses a balance snapshot, keeps foreign and closed | accept another wallet balance, accept duplicate assets |
| refuses a balance snapshot, keeps foreign and closed, reported stream gap | publish during a reported stream gap, republish a closed stream |
| a late balance | cache an old wallet response under the new wallet |

**Pre-submission review.** Reviewed the final branch against main at 4b2c8fb, #60, the previous Funds panels, direct send flow and fee/remainder behavior. Traced wallet and exchange reads through the venue adapter, cache, Funds page, Advanced tab and transfer form. The old exchange column used a numeric field and omitted the reserved field produced by the adapter. A matching ticker could also select another coin in Add. Review found that a late callback could replace wallet B's balances with wallet A's, Max could use a missing fee-coin amount, and duplicate names made two Add links indistinguishable. Failing tests preceded each fix. Rechecked the final changes, earlier transfer and cache tests, navigation, unknown and zero cases, and overflow at large text sizes. The zero filter now discloses that the wallet read can omit locked coins. The maintained external UX notes were unavailable, so this review used the tracked copy.

**Not done.** #60 stays open for independent review and release-testnet evidence, including reconciliation during in-flight transfers and a disconnect or reconnect. The wallet line uses the existing chain read: native free balance less the frozen amount and the local asset account balance. A wallet ledger total including locked native coins, source age during a silent outage, USD estimates (A7-USD) and live qualification are outside this increment. Browser verification used fixture data and no transaction was sent.

- TDD-red: 4ebc11e | src/pages/Funds.test.tsx | src/pages/Wallet.tsx
- TDD-red: 3e687f2 | src/pages/Funds.test.tsx | src/copy/funds.ts
- TDD-red: 3e687f2 | src/lib/wallet/overview.test.ts | src/lib/wallet/overview.ts
- TDD-red: 3e687f2 | src/pages/Transfer.fees.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 9567dc5 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: f762ccb | src/core/providers/user/subscription/balanceWallet.test.tsx | src/core/providers/user/subscription/provider.tsx

## 2026-12-11 - Iteration 81, verify the destination of a collection (#59)

History and CSV distinguish a live collection marker from an indexed record. Home keeps the observed send linked to History. Current and saved wallet notices use informational wording while the payment is unverified. The network-record page checks the finalized event and the transaction at that event's position. It identifies direct signed or unsigned wallet payments, sends to another exchange, zero amounts and collections whose destination cannot be established.

**Red run.** At 82b98d7 seven tests failed in History and the shared network-record route. History said the wallet had received the coins based on a live marker, and the finalized record showed no destination. At cb7a2f7 twelve tests failed on a one-row lookup, Home, current and stored notices, or incomplete and contradictory dispatch evidence. At 27e015d nine failed on cross-wallet withdrawal streams, malformed live claim markers and the plain-language destinations. The copy guard had flagged the term venue and long or dense wording. At 3e527f6 the typed deposit receipt lacked an explicit null destination against the prior reader, and five route cases lacked a distinct label for the address on the send. At df86c30 the revised plain-language address label failed five route cases before it was added.

**Green run.** With Node 22 and the tracked example configuration, all 5,695 tests in 275 files passed. TypeScript, repository guards and the production build passed. The build retains its bundle-size warning.

**Mutation probes.** All 28 runtime changes failed a targeted test and were restored. A test of a wrapper from a different pallet initially missed an unrecognized method within the configured pallet. Commit 6d54a05 exercised an unrelated method of that pallet and a conflicting or foreign dispatch result.

| Targeted test (name or parameterized prefix) | Deliberate changes caught |
| --- | --- |
| identifies the destination | skip signed wallet payouts, skip unsigned wallet payouts, call to another venue marked as wallet, same call name on another pallet, treat another venue method as direct, hide verified destination, mislabel the send address |
| ambiguous or empty | drop amount test, borrow success from another transaction, ignore multiple claims, use a non-system dispatch outcome, ignore failure alongside success, dispatched failure treated as success, assume success when missing, initialization assigned a wallet payout |
| never borrows another transaction | lookup transaction zero |
| keeps a deposit | add a collection destination to a deposit |
| keeps wallet receipt unconfirmed | ignore account history lookup, live marker asserts wallet payout |
| shows indexed evidence on a single | ignore single-record lookup |
| keeps a live collection | hide live send on Home |
| CLAIMED | success notification for a live marker |
| corrects a stored collection | retain the saved success, rewrite a deposit as a send, keep the success badge |
| unreadable marker | SDK coerces malformed marker |
| unreadable live collection marker | adapter coerces malformed marker |
| refuses collection rows | use withdrawal stream from wrong wallet |

**Pre-submission review.** Reviewed the full diff against main at b233d4e, issue #59, the previously merged expiry and fee work, and the pinned settlement implementation. Signed and unsigned direct claims transfer to the leaf wallet. A cross-venue claim emits the same WithdrawalClaimed event. Zero skips payment. The final review covered exact event and transaction positions, success/failure in the same phase, wrappers, unknown methods, per-row and bulk index reads, deposits and reload of older notifications. Review found that another wallet's stream or an unreadable ClaimedIndex option could produce a misleading live row. Added failing tests before correcting both paths. A cross-exchange record now labels the address separately from its destination. The maintained external UX notes were unavailable, so the review used the repository copy. [Pinned pallet implementation](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/pallets/venue-settlement/src/lib.rs)

**Not done.** #59 stays open. Verification used the production UI and local RPC, indexer and storage fixtures. Unrecognized or wrapped calls keep their destination unknown. Direct verified records certify a past payment to the displayed address. They do not establish today's wallet balance. A saved request with a lost reply still needs V8 or a verified public-log mapping to its assigned withdrawal ID. Release-deployment evidence for automatic collection and actual wallet payout, and independent review, remain outstanding. The venue team owns src/venue/chain.ts. Its live option reader was updated with tests.

- TDD-red: 82b98d7 | src/App.home.test.tsx | src/lib/indexer/transferRecord.ts
- TDD-red: 82b98d7 | src/App.home.test.tsx | src/pages/NetworkRecord.tsx
- TDD-red: 82b98d7 | src/App.home.test.tsx | src/copy/history.ts
- TDD-red: 82b98d7 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 82b98d7 | src/pages/History.test.tsx | src/copy/transferStatus.ts
- TDD-red: cb7a2f7 | src/pages/Home.test.tsx | src/pages/Home.tsx
- TDD-red: cb7a2f7 | src/core/constants/notifications.test.ts | src/core/constants/notifications.ts
- TDD-red: cb7a2f7 | src/core/providers/public/settings/notificationStore.test.ts | src/core/providers/public/settings/helpers.ts
- TDD-red: 27e015d | src/venue/chain.test.ts | src/venue/chain.ts
- TDD-red: 27e015d | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 27e015d | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts

## 2026-12-11 - Iteration 80, distinguish expiry from a return of trading funds (#59)

History, its CSV export, Home and wallet notifications now distinguish an unpaid send whose collection window closed. They say the return to trading funds is unknown. The send remains accessible from Home. History keeps its exact amount and offers no manual collection for it. The chain adapter and the venue library give priority to the existing paid, revoked and dispute records. Older RETURNED rows follow the same rule, including saved withdrawal notices from previous releases.

**Red run.** At 06950cc, 16 tests failed across six files. The closed leaf returned `RETURNED: credited back to your trading balance` where the test expected an EXPIRED status. History and notices asserted a return, and Home dropped the unresolved send. At 1873fd8 the stored-notification test still read the old refund sentence after reload. A mutation initially exposed missing deposit-direction coverage. Two new deposit cases and a published-announcement case at f8e186a failed under their respective mutations. A typed withdrawal fixture rejected the EXPIRED word against the previous transaction type and passed with the change restored.

**Green run.** All 5,660 application tests in 275 files passed with Node 22 and the tracked example configuration. The targeted transaction-type check, normal TypeScript check, repository guards and production build passed. The production build retains its bundle-size warning.

**Mutation probes.** The tests caught 15 runtime mutations. The additional compiler probe removed EXPIRED from the public transaction type and failed on the typed fixture. All 16 changes were restored.

| Targeted test (name or parameterized prefix) | Changes the test caught |
| --- | --- |
| distinguishes paid, expired | closed shown as refunded, closed still collectible, paid leaf lost at expiry, revoked leaf lost at expiry |
| follows the pallet | SDK infers return, SDK treats expired as claimable |
| a withdrawal | legacy record mapped as paid, current record mapped as pending |
| deposit | deposit inherits expired send status |
| links an expired send | hide unresolved send on Home |
| keeps a send whose collection closed | say expiry paid back |
| corrects the saved expiry notice | keep old notice at reload, replace unrelated description, replace an announcement, replace a deposit notice |
| accepts current and historical expiry words | Remove EXPIRED from the Transaction status type. |

**Pre-submission review.** Compared the full branch with main at 724c967, #59, PR #185, the claim-state readers, indexed collection reconciliation and the normal History, Home and notification paths. Review found that the notification drawer could still show a refund from an older release after reload. Added a failing storage test and corrected the exact historical withdrawal notice on read. Checked that its ID, date, read state and link survive and that unrelated entries keep their text. Checked existing tests for paid and revoked precedence, dispute holds and matching indexed collection records. The direction mutation initially survived because deposit fixtures had no expiry words. The expanded tests now catch it. The maintained external UX file was unavailable, so the review used the tracked guidance.

**Not done.** #59 remains partial. The venue team owns src/venue/. This change updates its claim-state label and tests. The chain's closed flag provides no receipt for a trading-balance credit. The indexed collection event path remains separate. The current live-head paid marker still needs a finality check before the app can rely on it as payout evidence. A lost response still needs V8 or a verified mapping to its assigned withdrawal ID. Live operator collection, finalized wallet payout and independent review remain open.

- TDD-red: 06950cc | src/venue/claims.test.ts | src/venue/claims.ts
- TDD-red: 06950cc | src/core/utils/orderbookService/venue/funds.test.ts | src/core/utils/orderbookService/venue/funds.ts
- TDD-red: 06950cc | src/lib/wallet/transferStatus.test.ts | src/lib/wallet/transferStatus.ts
- TDD-red: 06950cc | src/pages/Home.test.tsx | src/pages/Home.tsx
- TDD-red: 06950cc | src/pages/History.test.tsx | src/copy/transferStatus.ts
- TDD-red: 1873fd8 | src/core/providers/public/settings/notificationStore.test.ts | src/core/providers/public/settings/helpers.ts
- TDD-red: e74a449 | src/core/utils/orderbookService/types.test.ts | src/core/utils/orderbookService/types.ts

## 2026-12-11 - Iteration 79, review manual collection fees (#59)

In History, a sender can review the native network fee for the ready sends in one snapshot before opening the wallet. The panel shows the exact additional amount needed when the wallet is short, down to one base unit. A failed or expired estimate can be checked again. The provider checks the current leaves, proof, signer, call bytes, fees and funds before submission and reprices remaining sends after each finalized call.

**Red run.** Three tests failed at f7aa00c on the History and signing paths. At cca768c the quote calculator was missing and the service accepted mismatched proofs. Eight cases at baed9da failed on changed terms, partial completion and fee-read retry. At 45eebbb, invalid snapshot IDs, rounded amounts and the absent provider failed eight cases. Subsequent review tests failed at f44a6fe (expired click), ea36cae (late signature, revoked proof and missing dispatch events), d720afd (fee count for separate groups and unknown amount), a2be314 (unpriced fee described as small), dda29a8 (changed signed call bytes) and 7658044 (a stale row immediately allowed another collection).

**Green run.** Node 22 with the tracked example configuration passed all 5,647 tests in 275 files, TypeScript, repository guards and the production build. The production build reported its existing bundle-size warning.

**Mutation probes.** All 37 deliberate changes failed their targeted tests. Each change was restored before the next run.

| Test area | Deliberate changes caught |
| --- | --- |
| Quote calculation | Ignore frozen funds or the retained wallet minimum, replace the sum with the last fee, set a nonzero tip, or round a fee through a floating-point number. |
| Chain and leaf reads | Skip network identity, native symbol, ready status, unique matching row, asset or amount checks, or accept a runtime change during the read. |
| Review validation | Accept an expired or future quote, insufficient current funds, a higher fee for one leaf, changed method bytes or a different wallet. |
| Proof and submission | Accept a different proof snapshot, leaf index, amount or revoked status. Send changed signed bytes, continue after the user leaves or after uncertain finality, reuse the old price for a later leaf, or return a quote from a missing provider. |
| History | Round the displayed fee or send amount, enable collection during a quote read, omit the quote on confirmation, hide the exact shortfall, detach retry, accept an expired click, use a different group's count, enable an immediate repeat, or coerce an invalid snapshot reference. |

| Targeted test name (or parameterized prefix) | Restored changes |
| --- | --- |
| prices each reviewed leaf | frozen funds, total over leaves, wallet tip, integer fee precision |
| retains the wallet minimum | wallet reserve |
| fails the quote when | chain identity, native symbol, held leaf, duplicate history rows, asset identity, amount identity, runtime changed |
| requires fresh calls | quote age, future quote, current funds, individual maximum, method identity, wallet identity |
| holds the collection call when | proof snapshot, proof leaf, revoked proof, proof amount |
| sends only the same call bytes | signed bytes |
| holds a late wallet approval | wallet left after signing |
| keeps a missing finalized receipt | uncertain finality |
| checks the next leaf again | fee after first signature |
| returns an unavailable fee | missing provider |
| shows the exact native fee | fee display precision, waiting for quote, review handoff |
| states the exact missing native fee | exact shortfall |
| allows a failed estimate | failed read retry |
| blocks confirmation if the browser clock | click after expiry |
| keeps exact manual collection amounts visible | exact coin amount |
| describes only the fees | per-group fee count |
| requires a fresh fee check after collection | repeat after submission |
| does not offer collection for an invalid snapshot reference | invalid snapshot |

**Pre-submission review.** Compared the branch with main at 07a9330, #59, the venue proof decoder and the existing History, direct-send and wallet-signing paths. Review found that a delayed approval could send after leaving History, missing finality could advance the next send, changed signed bytes were unchecked, and stale rows allowed an immediate second attempt. Review also found ambiguous fees across groups, an unpriced fee-size assurance, a rounded amount fallback, revoked proofs and click-time expiry. Added failing tests before each behavioral fix and rechecked the final diff, including the copy checks. The external maintained UX notes were unavailable. The review used the tracked UX guidance.

**Not done.** #59 remains open. Fees are estimates. A finalized successful call confirms dispatch. The release operator's automatic collection and an actual finalized wallet payout still need live evidence. Lost-reply identity needs V8 or a verified public-log mapping. Claim expiry and return to trading funds require distinct evidence. Independent review is outstanding. All wallet and gateway interactions in these tests used fixtures.

- TDD-red: f7aa00c | src/pages/History.test.tsx | src/components/wallet/ReadyToClaim.tsx
- TDD-red: f7aa00c | src/core/hooks/venueFunds.test.tsx | src/core/providers/user/withdrawsProvider/provider.tsx
- TDD-red: a2be314 | src/lib/wallet/claims.test.ts | src/copy/collect.ts
- TDD-red: cca768c | src/core/utils/orderbookService/venue/collectionFee.test.ts | src/core/utils/orderbookService/venue/collectionFee.ts
- TDD-red: cca768c | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: baed9da | src/core/hooks/venueFunds.test.tsx | src/core/providers/user/withdrawsProvider/types.ts
- TDD-red: 45eebbb | src/core/hooks/venueFunds.test.tsx | src/core/providers/user/withdrawsProvider/context.tsx
- TDD-red: 45eebbb | src/lib/wallet/claims.test.ts | src/lib/wallet/claims.ts

## 2026-12-11 - Iteration 78, save and restore wallet sends (#59)

Send to wallet saves the public request before it reaches the gateway. The request records the wallet, asset ID, exact units, coin display details and signed request number. Both send entry points show these records after reload, including offline. A direct reply can show receipt or refusal. A missing or inconsistent reply stays pending. A matching unresolved amount cannot be sent again from this browser and site. A different send gets a distinct request number. The saved data contains no signature.

**Red run.** With the tracked example configuration, three service tests failed at e250107 because nothing was written before dispatch, a full store allowed a send and reload had no request list. Eight tests failed at 5a4a8fa for saved amounts, receipts and refusals, cross-tab updates, stale nonces and the unreadable-store state. Four failed at d3f80d3 for a silently ignored write, wallet-change cleanup, a repeated amount and the result screen. Two assertions failed at 2196e91 before simplifying the saved-state copy. Eight failed at a62342c for contradictory receipts, unusable coin metadata and missing local read retry. At ab3dd26 saved rows displaced the confirm button. Three failed at 53841a1 because an ambiguous status led to another signature or a definite refusal. The two additional probe regressions are recorded below.

**Green run.** Ran the full suite with Node 22 and the tracked example configuration. All 5,596 tests in 274 files passed. TypeScript, repository guards and the production build passed. The build retains its existing large-chunk warning.

**Mutation probes.** All 29 deliberate changes were caught and restored.

| Tests | Changes caught |
| --- | --- |
| Public request before dispatch, writable storage and reload | Remove the write, skip readback, store the signature, remove wallet scope or allow a matching unresolved send. |
| Different send, concurrent tabs, refusal and changed wallet | Reuse a nonce after reload, bypass the tab lock, skip collision detection, mark a refusal received or leave a record for an unsent request. |
| Failed update and corrupt storage | Swallow a failed receipt update or treat unreadable records as empty. The original corruption test also had a full store. Commit 198e0d7 separated these conditions and caught replacement of corrupt data in a writable store. |
| Contradictory replies and invalid coin details | Accept the wrong units, wrong coin, duplicate effects or unrecordable coin metadata. Treat a mismatched HTTP status as definite or start another nonce lookup after an ambiguous reply. Commit fc397c8 exposed the extra lookup, which the existing guard stopped before signing. |
| Rereading saved requests | Disconnect cross-tab updates, disconnect same-tab updates, or wait for network access to read local history. |
| Send form and result | Round the saved amount, swap request or exchange references, enable confirmation on read failure, detach the read retry, allow the matching pending amount, remove the result's recovery instructions, or tell a sender with a lost reply that it was received. |

**Pre-submission review.** Compared the full branch with main at 4eb883a, issue #59, the venue response format and the existing transfer and collection flows. Review found that a conflicting response could look received, an ambiguous server error could start a stale-nonce retry, and a coin with invalid metadata could leave an unreadable record. Fixed each test-first. Rechecked wallet changes, late signatures, competing tabs, failed writes, identical amounts, offline reload and the Add funds direction. Earlier saved rows now follow the confirm button. Two mutation tests were strengthened after their first runs missed part of the behavior. The maintained external UX file was unavailable. The review used the tracked copy and the documented withdrawal identifier distinction.

**Still open.** #59 stays open. These tests exercise the app and gateway fixtures. Saved records belong to this site's storage in this browser. A direct reply confirms the exchange received the request. Mapping a lost reply to the exact withdrawal ID still needs V8 or a verified public-log mapping. Operator collection, manual collection fees, fee shortfalls, live finalized payouts and independent review remain open.

- TDD-red: e250107 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: e250107 | src/core/utils/orderbookService/venue/service.test.ts | src/lib/wallet/withdrawalRequests.ts
- TDD-red: 5a4a8fa | src/core/hooks/useWithdraw.test.tsx | src/core/hooks/useWithdraw.ts
- TDD-red: 5a4a8fa | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 5a4a8fa | src/pages/Transfer.gate.test.tsx | src/copy/sendToWallet.ts
- TDD-red: d3f80d3 | src/core/utils/orderbookService/venue/service.test.ts | src/lib/wallet/withdrawalRequests.ts
- TDD-red: 2196e91 | src/pages/Transfer.gate.test.tsx | src/copy/sendToWallet.ts
- TDD-red: a62342c | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: a62342c | src/core/utils/orderbookService/venue/service.test.ts | src/lib/wallet/withdrawalRequests.ts
- TDD-red: a62342c | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: ab3dd26 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 53841a1 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 53841a1 | src/core/utils/orderbookService/venue/service.test.ts | src/lib/wallet/withdrawalRequests.ts
- TDD-red: 198e0d7 | src/core/utils/orderbookService/venue/service.test.ts | src/lib/wallet/withdrawalRequests.ts
- TDD-red: fc397c8 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts

## 2026-12-11 - Iteration 77, send directly to the connected wallet (#59)

Funds opens the send form at `/wallet/send`. Both older withdrawal URLs preserve coin selection. The form shows the full receiving wallet address, the spendable trading balance for Max, one confirmation and a link to withdrawal History. Moving to another network remains a separate action. After the user enters an amount, refreshing balances cannot silently select a different coin.

**Red run.** Nine tests failed at 6f580c7 across the Funds link, router, Help and transfer form. Three more failed at 7224df2 for a carried Add funds draft, signed-out instructions and destination wording. Seven cases failed at 57bb975 when balances changed order, a ticker changed or collided with an ID, or the requested coin disappeared. Ran the affected Vitest files with the tracked example configuration before each fix.

**Green run.** All 5,553 tests in 274 files passed, including 1,635 checks in the six focused suites. TypeScript, repository guards and the production build passed with Node 22 and the tracked example configuration. The build retains its large-chunk warning.

**Mutation probes.** All 19 deliberate changes failed their targeted tests and were restored.

| Tests | Changes caught |
| --- | --- |
| Funds links, canonical router and Help | Restore the old Funds URL, remove the bookmark redirect, mount the chooser, or drop the legacy Help topic. |
| Send destination, draft, signed-out visitor and wallet change | Ignore the send route, restore the deposit draft, revert the connect instructions, allow the opposite direction, expose the direction switch, or display the old signer address. |
| Collection guidance, exact coin and plain send wording | Link to the wrong History tab, omit the other-network handoff explanation, or change the destination label. |
| Same coin after refresh, ambiguous ticker, exact ID and absent coin | Allow a new default after refresh, treat a pinned ID as an alias, accept a duplicate ticker, hide IDs for duplicate names, prefer a ticker over the exact ID, or reinterpret an absent ID as a ticker. |

**Pre-submission review.** Reviewed the final changes against main at a9844c5 and both #59 acceptance criteria. Followed Funds, both old bookmarks, signed-out access, the general transfer page, Add funds and the separate other-network link. Review found an entered amount could follow a different coin after a balance refresh. The test-first fix binds it to the asset ID and disables confirmation if the coin disappears. Tests also cover switching wallets, duplicate names and a deposit draft arriving on the send route. The previous chooser tests were replaced with checks through the router and real transfer form. The maintained external UX file was unavailable for comparison. The review used the repository's UX guidance.

**Still open.** Issue #59 remains open. A pending request still needs durable identity before dispatch, reload recovery and an exact withdrawal ID after a lost reply (V8). Fee and insufficient-fee handling for manual collection, operator auto-collection and finalized wallet payout need separate evidence. These tests use a venue fixture. No live transfer was made.

- TDD-red: 6f580c7 | src/App.home.test.tsx | src/App.tsx
- TDD-red: 6f580c7 | src/lib/routes/wallet.test.ts | src/lib/routes/wallet.ts
- TDD-red: 6f580c7 | src/components/layout/AppShell.test.tsx | src/components/common/HelpLink.tsx
- TDD-red: 6f580c7 | src/App.home.test.tsx | src/pages/Deposit.tsx
- TDD-red: 6f580c7 | src/pages/Transfer.gate.test.tsx | src/pages/Transfer.tsx
- TDD-red: 6f580c7 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 6f580c7 | src/pages/Transfer.gate.test.tsx | src/copy/sendToWallet.ts
- TDD-red: 7224df2 | src/pages/Transfer.gate.test.tsx | src/pages/Transfer.tsx
- TDD-red: 57bb975 | src/pages/Transfer.gate.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 57bb975 | src/pages/Transfer.gate.test.tsx | src/copy/sendToWallet.ts

## 2026-12-11 - Iteration 76, trade-history range export (#64)

Trade History can read a funding wallet's trades between the selected dates, including both boundaries, without a trading key. The index must identify the configured network and its deployment. Each page is checked for the same source, account, dates and cursor order. Reads pause after 20 pages. The user can stop, resume after a failed page, or reread a completed range from the start. The new CSV is available only after all matching pages have arrived.

The file includes UTC trade and read times, requested dates, market, role, side, price per lot, lots, quote amount, fees in the received coin, and exact sell proceeds before and after fees. Each side of a self-trade has its own fee. Size and quote volume appear once per trade. A revoked record is marked. Other records retain their unchecked status. Buy receipts stay blank because this index projection omits the historical base amount.

**Red run.** Six tests failed at 36c3399 on the missing History control and client method. At 7b55b29 the client sent requests for unusable dates and an unidentified deployment. A completed conflicting read could not be refreshed, and the downloaded file lacked the buy-total explanation. Existing copy tests also rejected ten labels or sentences. At 8c01a55 the second side of a self-trade repeated 15 lots and 90071992547409930123 quote units. At 17ad00b the plain trade-size header was missing. At 4ad316c the offline read stayed pending and the retry message never appeared.

**Green run.** With Node 22 and the tracked example settings, all 5,497 tests across 274 files passed. The three focused suites passed all 1,774 checks. TypeScript, repository guards and the production build passed. The build retains its existing large-chunk warning.

**Mutation probes.** All 23 deliberate changes were caught and restored.

| Test | Deliberate changes caught |
| --- | --- |
| Both inclusive boundaries and the downloaded CSV | Disconnect the Trades entry point, remove dates from the cache key, remove the wallet from the cache key, omit the second side of a self-trade, choose the wrong fee, subtract with Number, invent buy proceeds, hide revocation, repeat the quote volume, overstate coverage, change the trade-size label. |
| 20-page pause and interrupted read | Offer export before exhaustion, or restart the failed cursor at page one. |
| Reread a completed range | Keep the previous result instead of resetting the completed cursor. |
| Date bounds and page identity | Make the upper bound exclusive in the query, omit response metadata, or accept a row outside the requested dates. |
| Input and source checks | Allow invalid dates, accept an unpublished deployment, or skip the network preflight. |
| Conflicting accounting | Accept duplicate fill IDs or a fee above the seller's proceeds. |
| Offline read | Pause the request indefinitely when the browser reports it is offline. |

**Pre-submission review.** Compared the full branch with main at a119433, the B3 acceptance criteria, the indexer contract, and the existing recent-trade and transfer flows. Review found that a completed conflicting range could not restart and that an initial self-trade export doubled trade volume. The regression tests above now cover recovery and distinct fees with a single fill total. The source and file say what the index returned. Downloading never signs a transaction. Reviewed the final code, tests and copy again after these corrections.

**Still open.** This is fixture-based frontend evidence. Historical buy gross/net requires the actual base amount. Indexed orders, live venue-handler evidence and independent review remain open under #64 / FC-09. The maintained UX file was unavailable for a diff; the repository copy was used. PR #181 merged at c78f832 after its hosted checks passed. After integrating that commit, the combined change passed all 5,542 tests in 274 files, TypeScript, guards and the production build. Review confirmed the finalized transfer record links and trade export are both reachable.

After main incorporated #181, all 14 trade-range regressions failed again on that base at 2d38beb. The indexed trade control and the scoped client method were missing. Bringing the reviewed implementation into that branch made all 14 pass. All 23 mutation probes also failed as expected on this combined branch and were restored. The original test-first commits remain in the history.

- TDD-red: 2d38beb | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 2d38beb | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 2d38beb | src/pages/History.test.tsx | src/components/wallet/IndexedTradeExport.tsx
- TDD-red: 2d38beb | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: 2d38beb | src/lib/indexer/client.test.ts | src/lib/indexer/queries.ts
- TDD-red: 2d38beb | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 75, open finalized transfer records (#63)

Funds added and Sends to wallet now link indexed transfers to a shareable page in the app. Opening it reads the event from the configured venue RPC without a wallet. Deposits resolve by block and event position. Collections resolve by block, snapshot and withdrawal index, including calls that collect multiple leaves. The link contains the network and venue identifiers and public record position.

The page shows the UTC date, block and event IDs, wallet, coin ID, exact units and transfer reference. A transaction ID appears for a transfer made in a transaction. A mismatched link stops before any RPC call. A failed read offers a retry. Event fields follow the venue pallet at d36488f.

**Red run.**

At 75590a4 eighteen user-flow checks failed because History had no record links and direct URLs fell back to Markets. The record reader did not exist. The previous overlap reader returned a deposit nonce for an event that pointed outside the block's transactions. At db7bd73 four checks failed on a second main landmark, an offline read with no way to retry and an unknown event phase. At 2f089be an account with a different display prefix failed the overlap check. Seven copy checks rejected terms or reading difficulty, and the revised error-message assertions failed at 4c3ed0a.

**Green run.**

Node 22 with the tracked example settings: all 5,499 tests in 274 files passed, followed by TypeScript. The focused routes, History and reader suites passed 192 tests. Guards and the production build passed.

**Mutation probes.**

Eighteen deliberate changes failed and were restored. History tests caught removing either link. Direct-route tests caught removing the route, accepting another network, rounding the amount, dropping the venue, finality or event-kind checks, accepting another or a repeated withdrawal leaf, accepting a mismatched block or oversized event index, pausing an offline read indefinitely, and disabling retry. Reader tests caught accepting an unknown event phase, trusting a missing transaction, joining a mismatched amount, and comparing account display strings instead of bytes.

**Pre-submission review.**

Reviewed the links and deep links, account and venue boundaries, event positions, exact amounts, unavailable reads, and the older deposit-overlap caller against the pinned pallet's Deposited and WithdrawalClaimed events. Corrected the missing transaction check in the merged overlap reader, kept address comparison byte-exact, provided offline retry, removed the nested main landmark and simplified the copy. Checked the final diff against main at a119433 and the original #63 criteria. Running the full suite exposed two assertions that could run before a lazy panel loaded, including one in the merged funding tests. Both now wait for the import before checking the rendered result.

All eight delivered behaviors have evidence: deposit links, collection links, network and venue scoping, finalized block selection, exact event lookup and values, transaction-phase handling, retry after unavailable reads, and matching a recent deposit by its checked event.

The retrospective covered merged PRs #106 through #180. All 75 final commit IDs matched GitHub's successful check rollups and all 75 descriptions passed the evidence-section check. The repository's commit-graph evidence check passed for all 72 PRs with application or script implementation in its scope. The other three fell outside that source check. GitHub had zero recorded approvals on these PRs. The detailed code review focused on the recent funding and History flows. Historical red and mutation runs were checked against the records.

**Not done.**

The tests use simulated RPC and indexer responses. A usable release venue and indexer with live transfer records, independent rebuilding and review are still needed for #63. This iteration introduces no deployment or new explorer service. Review used the repository UX notes because the external copy was unavailable. The production build retains its large-chunk warning.

- TDD-red: 75590a4 | src/App.home.test.tsx | src/App.tsx
- TDD-red: 75590a4 | src/App.home.test.tsx | src/pages/NetworkRecord.tsx
- TDD-red: 75590a4 | src/App.home.test.tsx | src/copy/history.ts
- TDD-red: 75590a4 | src/App.home.test.tsx | src/lib/routes/transferRecord.ts
- TDD-red: 75590a4 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 75590a4 | src/pages/History.test.tsx | src/components/wallet/TransferRecordLink.tsx
- TDD-red: 75590a4 | src/pages/History.test.tsx | src/components/wallet/CollectionRecord.tsx
- TDD-red: 75590a4 | src/lib/indexer/depositEvent.test.ts | src/lib/indexer/transferRecord.ts
- TDD-red: 75590a4 | src/lib/indexer/depositEvent.test.ts | src/lib/indexer/depositEvent.ts

## 2026-12-11 - Iteration 74, restore the Simple funding tracker (#58)

Reloading the Simple trade while a deposit is being broadcast or after its receipt returns reopens the funding tracker with the original buy or sell budget. The current history entry keeps the signed reference, draft and venue, market and account scope. The URL stays shareable without those values.

The tracker reads the wallet's saved deposit. A matching transfer shows its status in one expandable line. An unreadable journal offers a retry. A missing or different record leaves the outcome unconfirmed and links to transfer history. Reloading offers no send, order or receipt acknowledgement. Back keeps the draft and dismisses the tracker for that entry. A wallet change clears the restored view and budget.

**Red run.**

At 1032bbb two reload flows could not find the funding dialog. With c83b7f0, the combined reload and broadcast checks reported seven failures and two passes, including a signed reference that never reached the caller before broadcast. At c91b13e two tests failed because the live result still said the details would be lost and the restored view offered to dismiss the receipt. At c9c67be the restored budget still showed 30 after disconnecting. The reload test waits for the panel's lazy import.

**Green run.**

All 5,454 tests in 274 files, TypeScript, guards and the production build passed with Node 22 and the tracked example settings. The focused funding suites passed all 94 tests.

**Mutation probes.**

Fifteen changes were caught and restored. The hook tests caught dropping the signed reference or exposing it before the journal accepted the transfer. The funding flows caught missing broadcast or returned-receipt persistence, retaining a dismissed tracker, exposing another wallet's tracker, changing the restored amount or side, matching the wrong hash or coin, ignoring a failed journal read, linking to the wrong history tab, reintroducing receipt acknowledgement, showing the old reload guidance, and retaining the restored amount on disconnect.

**Not done.**

#58 stays open for correlated live credit evidence and independent review. These tests use simulated wallet, chain and journal responses. Another browser or origin cannot reopen a tab's funding tracker. If browser history is unavailable the existing wallet recovery flow remains available. The production build retains its large-chunk warning. Review used the repository UX notes because the external copy was unavailable.

- TDD-red: 1032bbb | src/pages/AddFunds.flow.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 1032bbb | src/pages/AddFunds.flow.test.tsx | src/features/simpleTrade/useFundingTracker.ts
- TDD-red: 1032bbb | src/pages/AddFunds.flow.test.tsx | src/components/wallet/RestoredFundingTracker.tsx
- TDD-red: c83b7f0 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: c83b7f0 | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useDeposit.ts
- TDD-red: c91b13e | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferResult.tsx
- TDD-red: c91b13e | src/pages/AddFunds.flow.test.tsx | src/components/wallet/DepositRecovery.tsx
- TDD-red: c91b13e | src/pages/AddFunds.flow.test.tsx | src/copy/transferProgress.ts

## 2026-12-11 - Iteration 73, review the original trade after funding (#58)

After the network confirms a Simple funding transfer and the exchange reports processing its sequence, the app reads the account's spendable balance again. If that exact balance covers the original budget, it opens a new review using the current book. The review shows the checked amount. Only the user's trade confirmation places an order.

A failed read, missing exact units, insufficient funds or an unavailable quote keeps the transfer result visible. The user can check again without sending another deposit. Leaving the sheet cancels its handoff. The saved transfer path offers the handoff only for the same submitted transfer. Changing wallet or trade scope invalidates a funded review.

**Red run.**

At e9aba82 the selected tests reported eight failures and one pass. No balance refresh ran after the receipt, the funded review never opened and useFunds returned undefined on refresh. At ff6f59d the retry control and in-flight check were missing. At c26c840 both receipt-result tests could not find the applied action. At 1d4f1ef the funded review was missing “Ready to trade” and the amount read.

**Green run.**

Node 22 with the tracked example settings. All 5,443 tests in 274 files passed along with TypeScript, guards and the production build. The focused funding, Simple and account suites passed 90 tests.

**Mutation probes.**

Twelve deliberate changes failed and were restored. Account-hook tests caught returning cached rows on a failed refresh or treating an unavailable account as a fresh empty read. Funding tests caught accepting another coin, using a rounded amount, losing the shortfall message, returning to a review with another wallet, sizing the trade from the new balance in place of the original budget, hiding the ready status and disabling retry. Receipt tests caught acting on a pending check, passing another saved receipt through, and dropping the handoff from the matching journal result.

The shortfall mutation initially left the sheet open because the quote also rejected the overspend. The strengthened test at e283962 caught the incorrect user-facing reason.

**Not done.**

The checked amount comes from the authenticated account balance. The public progress watermark alone cannot identify credit for a specific transfer. Live credit qualification, restoring the open tracker after reload, and independent wallet testing remain open. Tests use mock wallet and venue responses. Review used the repository UX notes because the maintained external copy was unavailable. The build retained its large-chunk warning.

- TDD-red: e9aba82 | src/core/hooks/useFunds.test.tsx | src/core/hooks/useFunds.ts
- TDD-red: e9aba82 | src/pages/AddFunds.flow.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: e9aba82 | src/pages/AddFunds.flow.test.tsx | src/features/simpleTrade/FundedTradeCheck.tsx
- TDD-red: ff6f59d | src/pages/AddFunds.flow.test.tsx | src/copy/simpleTrade.ts
- TDD-red: c26c840 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: c26c840 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferResult.tsx
- TDD-red: c26c840 | src/pages/AddFunds.flow.test.tsx | src/components/wallet/DepositRecovery.tsx

## 2026-12-11 - Iteration 72, add funds over a Simple trade (#58)

From a Simple buy or sell, Add funds now opens over the trade. It selects the coin being spent and fills in the exact shortfall. The existing wallet form calculates the network fee, amount that stays in the wallet and Max. It asks for one wallet confirmation and shows signing, network and exchange progress in the sheet. Back retains the original trade amount. The shared form still serves direct wallet links and hash routes.

A saved transfer from an earlier attempt appears as an expandable status and blocks another deposit. The sheet locks during signing and sending. Disconnecting or changing the wallet, venue, market or draft invalidates its scope.

**Red run.**

At 0b01efa, both funding-sheet acceptance tests failed because Simple navigated away and no Add funds dialog appeared. At 8c2a3ea the flow suite reported nine failures and 30 passes, covering the shortfall, coin, remainder, signing, scoped callbacks, saved transfer and hash route. Self-review found that a disconnected extension can retain its old addresses. The new test at be2fcd3 still found an open dialog after disconnection.

**Green run.**

All 5,425 tests in 274 files passed, including 68 focused funding and Simple tests. Node 22 used the tracked example settings. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Eleven deliberate changes were caught and restored. Opening the old route, filling the full budget, unlocking the coin, exposing a send-to-wallet switch, or removing the fee or remaining balance failed the normal funding test. Ignoring the saved wallet scope or dropping connection state failed the identity tests. Allowing Escape while signing failed the progress test. Clearing the original amount on Back failed the return test. Removing the collapsed prior-transfer status failed the recovery test.

**Not done.**

The automatic handoff to a fresh buy/sell review after a successful trading-balance read is next. An exchange progress watermark and a finalized transfer have different meanings. Correlated live trading-credit evidence and release qualification remain open. Tests exercise mocked wallets and venue responses. This change does not persist the open sheet across reload. The recovery journal remains available when funding is reopened. Review used the repository UX notes because the maintained external copy was unavailable. The build retained its large-chunk warning.

- TDD-red: 0b01efa | src/pages/AddFunds.flow.test.tsx | src/features/simpleTrade/SimpleTrade.tsx
- TDD-red: 8c2a3ea | src/pages/AddFunds.flow.test.tsx | src/components/wallet/TransferForm.tsx
- TDD-red: 8c2a3ea | src/pages/AddFunds.flow.test.tsx | src/pages/Transfer.tsx

## 2026-12-11 - Iteration 71, deposit date-range exports (#64)

After applying dates in Funds added, one action reads the remaining source pages for export. The user can stop, resume after a failed page, or continue after the 20-page limit. Changing dates cancels an active read. Screen and CSV show when all deposit pages from the source have been read and possible duplicates resolved. Sends to wallet shares the same controls.

**Red run.**

At 3461651, three History tests failed because the range-read button was missing. They covered multi-page CSV, retry with an unresolved overlap, and the 20-page limit. At 72d64a6 both stop and date-change cases failed on the missing action. The full suite then flagged three new strings for jargon. At 6deabb3 the test expecting the plain wording could not find “Read all records for these dates”.

**Green run.**

All 5,419 tests in 274 files passed under Node 22 with the tracked example settings. TypeScript, repository guards and the production build passed. All 11 indexed-deposit History tests also passed in Pacific/Kiritimati.

**Mutation probes.**

Seven deliberate changes were caught and restored. The multi-page export test caught making the action available before dates were applied, reading just one page and dropping the completion text from CSV. The retry test caught calling the range complete while a possible duplicate was unresolved. The page-budget test caught omitting the pause message. Cancellation tests caught disconnecting the stop button and dropping date changes from the active read's scope.

**Not done.**

End of paging applies to the configured source. Evidence uses fixtures. Historical trade/order integration, complete fees and totals, transfer explorer links and live handler qualification remain open. The build retained its existing large-chunk warning. The external maintained UX notes were unavailable. Review used the repository copy.

- TDD-red: 3461651 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 6deabb3 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-11 - Iteration 70, older deposits in Funds added (#63)

Funds added can read the funding wallet's older deposits when its recent log is empty, unavailable or incomplete. Rows and CSV use the event's UTC date and carry the event ID, optional transaction ID and exact smallest units. An indexed event alone says that the network received funds. The exchange log supplies trading-credit status.

Potential overlaps stay out of the export until the finalized event proves the ingress sequence. The wallet can retry an unavailable network record or indexer page. Page reads check the network before sending the account and verify network, deployment and owner in the answer.

**Red run.**

- At edb722e the History test could not find “Read older records” after an empty recent log.
- At 99b2f15 the History and indexer suites reported 11 failures and 202 passes. The older-record action and transfer-page reader were missing. The finalized-event suite failed to import its reader.
- At 52e4678 the mismatched finalized-head test returned a nonce. Sixteen other event checks passed.

**Green run.**

Node 22 with the tracked example settings. All 5,411 tests across 274 files passed along with TypeScript, repository guards and the production build. The three focused suites passed all 230 cases.

**Mutation probes.**

Eleven deliberate changes failed their named regression cases and were restored.

- The equal-amount sequence tests caught comparing u64 nonces as numbers and assigning trading credit to an indexed-only deposit.
- The unresolved-match CSV test caught removing the partial-coverage message. The unknown-coin export test caught losing the raw units.
- The empty-log test caught hiding indexed deposits. The failed-page retry test caught restarting the cursor.
- Client checks caught accepting another wallet's deposit and omitting deposit page metadata from the query.
- The finalized-event tests caught dropping the head-hash check at the same height, ignoring the transaction hash and ignoring the event amount.

**Remaining scope and review.**

Evidence uses the published handler contract, synthetic indexer replies and mocked venue RPC. Live handler and funded-wallet qualification remain open. This change exports loaded deposit pages. Complete deposit date-range exports and indexed trades and orders remain on #64. The production build reported its existing large-chunk warning. The maintained external UX notes were unavailable, so review used the repository copy.

- TDD-red: edb722e | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: edb722e | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 99b2f15 | src/pages/History.test.tsx | src/components/wallet/CollectionRecord.tsx
- TDD-red: 99b2f15 | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 99b2f15 | src/pages/History.test.tsx | src/components/wallet/indexedDeposits.ts
- TDD-red: 99b2f15 | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: 99b2f15 | src/lib/indexer/client.test.ts | src/lib/indexer/queries.ts
- TDD-red: 99b2f15 | src/lib/indexer/depositEvent.test.ts | src/lib/indexer/depositEvent.ts
- TDD-red: 99b2f15 | src/lib/indexer/depositEvent.test.ts | src/core/utils/orderbookService/venue/depositSubmission.ts

## 2026-12-11 - Iteration 69, collection date-range exports (#64)

With dates applied in Sends to wallet, users can read all collection pages for their CSV. The read keeps the existing pages, follows validated cursors and stops at the last page, a failure or the 20-page budget. A further click resumes a paused read. Stop, a new date range or wallet, and leaving the page cancel the active request. The list and CSV report when all pages were read from this source, while preserving gateway coverage and undated omissions. Conflicting records withhold the completion message.

**Red run.** At 0f0bac7 the first range test failed because the read action was missing. At 1a14dff the History suite had 8 failures and 122 passes covering traversal, retry, budget, cancellation and conflicts. At 5a1cde6 two further cases failed: preflight and page reads could span indexer deployments, and History kept the old traversal. Tests at ec88944 and 91d20e3 cover the failure kind, an unnamed deployment, and a failed restart with previously cached rows.

**Green run.** All 5,372 tests in 273 files and TypeScript passed. The History suite had 132 cases. All 32 collection UI cases also passed in Pacific/Kiritimati. Repository guards and the production build passed.

**Mutation probes.**

- Range UI tests caught stopping after one page, reading beyond 20, omitting the pause message, continuing after an error, missing cancellation, losing date-scope cleanup or allowing the action without applied dates.
- Completion and conflict tests caught omitting CSV coverage and reporting a conflicted range as complete.
- Rebuild tests caught keeping old rows visible, restarting either range or manual reads from stale state, skipping the preflight deployment check, accepting a different deployment in the page, omitting deployment metadata from the query, and classifying the change as a generic malformed response. A client test caught rejecting two consistent reads with no deployment name.
- All 18 deliberate changes were restored. The manual restart probe initially survived with an immediately successful retry. A failed retry exposed the stale rows and the strengthened test caught it.

**Not done.** End of paging describes the configured source at the time it answered. The tests use contract fixtures. Live venue-handler qualification, indexed deposits, full indexed trades and orders, and explorer links remain open. The maintained UX notes were unavailable, so the review used the repository copy. Self-review identified that one genesis can serve multiple indexer deployments. A changed deployment now invalidates the old page sequence before another cursor can be sent.

- TDD-red: 0f0bac7 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 1a14dff | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 0f0bac7 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 5a1cde6 | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: 5a1cde6 | src/lib/indexer/client.test.ts | src/lib/indexer/queries.ts
- TDD-red: 5a1cde6 | src/lib/indexer/client.test.ts | src/lib/indexer/types.ts

## 2026-12-10 - Iteration 68, indexed collected sends (#63)

In History, Load collected sends reads one indexed page at a time for the funding wallet. Older collections appear alongside recent and pending sends, with their UTC times, network height and any transaction ID. An exact match updates the existing send and removes its claim action. Unknown coin scales retain the exact smallest units. A failed gateway read or a missing trading key still permits the independent collection read. Date filters and CSV use the merged rows and disclose partial reads.

**Red run.** At c33abf0 the first acceptance test failed because Load collected sends was missing. At 6e22804 the History and client runs had 13 failures and 170 passes, including the missing collectionPages reader. At 82f2ccd two more cases failed for a funding-only wallet and an ambiguous gateway reference. The full copy suite rejected six labels for readability. At 9681b90 seven screen cases failed before the new copy, scale checks and failure disclosure. At 8357a5f three additional tests failed when cursor, coin and duplicate-leaf checks were individually removed.

**Green run.** All 5,355 tests in 273 files passed, including 122 History tests and 68 indexer client tests. The full test command includes TypeScript. The production build and repository guards passed. The 22 collection UI tests also passed in Pacific/Kiritimati.

**Mutation probes.**

- Client tests caught sending the account before its network was confirmed, skipping the page genesis check, and omitting metadata from the withdrawal query.
- The History tests caught dropping wallet isolation, the resume cursor, failed-page handling, a nonconsecutive cursor-cycle check and disclosure after a failed first read.
- Merge and export cases caught accepting ambiguous recent references, conflicting scales, a different coin or a different exact amount, repeating an overlap, accepting a duplicate indexed leaf, reversing date order, keeping an already collected claim action, dropping raw units and overstating funding-only coverage.
- The record view tests caught displaying the snapshot number as the network height. All 19 probes were restored.

**Not done.** The data comes from contract fixtures. This adds indexed withdrawals to the normal History flow, with manual paging. Indexed deposits, complete requested-range export, explorer links and live venue-handler qualification remain open. The maintained UX file was unavailable, so review used its repository copy. The self-review found that an empty recent list can still have older collections and that overlapping source records can disagree on units. Both have regression coverage.

- TDD-red: c33abf0 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: c33abf0 | src/pages/History.test.tsx | src/components/wallet/collectedSends.ts
- TDD-red: 6e22804 | src/pages/History.test.tsx | src/components/wallet/CollectionRecord.tsx
- TDD-red: 6e22804 | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: 6e22804 | src/lib/indexer/client.test.ts | src/lib/indexer/queries.ts
- TDD-red: 9681b90 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-10 - Iteration 67, verified collection dates in History (#64)

After a user checks a collected send, its verified collection time appears in the withdrawal CSV. If the exchange supplied no valid send date, History also uses the collection time for sorting, local date filters and the exported row date. A dated send keeps its original date. A failed recheck clears the collection time, and switching accounts isolates the results. Filtering and exporting do not trigger another lookup.

**Red run.** Running the History suite at 69f83b6 gave 3 failures and 103 passes. A verified withdrawal still said "Date not known", the collection column was absent, and the export could not distinguish missing evidence. At 6c19e82 two more cases failed: reordering replaced the active check button, and a damaged saved timestamp threw a getTime error.

**Green run.** All 5,325 tests in 273 files passed, including 108 History tests. TypeScript, repository guards and the production build passed. Eight collection tests also passed in Pacific/Kiritimati, where the fixture falls on a different local calendar day.

**Mutation probes.**

- The undated-send test caught removal of the fallback, reversed sorting, filtering on just the original timestamp, incorrect undated coverage, exporting just the original timestamp, and showing a redundant unknown date.
- The separate-date test caught preferring collection to the original send date. The two CSV tests caught exporting the send time as the collection time.
- The damaged-date test caught assuming a saved time always has a date method. The reordered-button test caught keying by display position. The wallet-change tests caught dropping the funding account from the query key. All 11 changes were restored.

**Not done.** The evidence covers the normal History UI and CSV against indexer fixtures. Only a collection that the user has checked contributes its date. A distinct send date still controls its own row, and incomplete source coverage remains disclosed. Full indexed lists, deployed venue handlers and live qualification remain open on #63 and #64. The maintained UX notes were unavailable, so review used the repository copy.

- TDD-red: 69f83b6 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 69f83b6 | src/pages/History.test.tsx | src/components/wallet/CollectionRecord.tsx
- TDD-red: 69f83b6 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-10 - Iteration 66, collection records on recent sends (#63)

Sends to wallet offers a collection record lookup on collected rows with a usable reference and exact amount when the indexer is configured. It checks the source network before sending account details, then checks the network again in the reply. Only a single event matching the owner, snapshot, leaf index, asset and smallest-unit amount supplies the collection time, network height and optional transaction ID. The result appears on the existing row. An empty reply and a failed check have separate messages and the user can retry.

**Red run.**

At d644e87, the targeted History and indexer tests reported 18 failures and 146 passes: the action and client lookup were missing. The copy check flagged the original height label. At b2e8988 the screen test failed for the missing replacement label. At c4efea2 the exact-amount case caught a one-unit discrepancy above the safe integer limit when comparison was changed to floating point.

**Green run.**

All 5,319 tests in 273 files passed, including 103 History tests and 62 indexer client tests. TypeScript, repository guards and the production build passed. The tests caught all 18 deliberate mutations.

**Mutation probes.**

- The client tests caught dropping either network check, each of the owner, snapshot, leaf, asset and amount comparisons, the duplicate-result guard, and the exact leaf filter in the query.
- The screen tests checked which rows offer a lookup, exact amount conversion, account changes, the collection time and height, and the distinction between an empty response and a failed read.
- A separate precision probe caught rounding both source amounts before comparison.

**Not done.**

This is an on-demand lookup for a collected withdrawal already present in the gateway list. Full indexed transfer lists, date-range and CSV integration of collection records, explorer links, and qualification against a deployed venue indexer remain open. The queries were tested against contract fixtures. UX review used the repository copy because the maintained notes were unavailable.

- TDD-red: d644e87 | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts
- TDD-red: d644e87 | src/lib/indexer/client.test.ts | src/lib/indexer/queries.ts
- TDD-red: d644e87 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: d644e87 | src/pages/History.test.tsx | src/components/wallet/CollectionRecord.tsx
- TDD-red: b2e8988 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-10 - Iteration 65, Waiting order amounts and CSV (#64)

The Waiting tab shows the limit price and the amount still on the book for each order. Its CSV exports those amounts, the order ID, pair, side, coin units, status, available UTC order date and the scope of the read. Both views use the venue's decimal price and remaining lots. For older rows the app can subtract the recorded fill from the order size. Missing or inconsistent amounts stay unknown. Loading, failed and empty lists offer no download.

**Red run.**

At b3ced51, running `yarn vitest run src/pages/History.test.tsx src/core/utils/orderbookService/venue/mapping.test.ts` produced six failures and 127 passes. Waiting had no export or remaining-size heading. Both mapping cases returned undefined for the source price text. Compiling the public order type test also failed with TS2344 because remainingQuantity was absent.

**Green run.**

All 5,292 tests in 273 files passed, including 100 History tests and 33 venue mapping tests. Application TypeScript, the public Order type test, repository guards and the production build passed. All 13 deliberate mutations were caught and restored.

**Mutation probes.**

- The mapping tests caught rounding the exact price and substituting the original size for the remaining lots. The public type test caught making the new field mandatory for older records.
- The screen test caught rounding the displayed price, showing the original size, ignoring older fills and guessing a replacement for a damaged remaining amount.
- The CSV cases caught exporting the original size, assigning Sell to a missing side, swapping the coin units, exporting historical coverage and dropping the UTC date. The failed-read test caught exporting cached rows after an error.

**Not done.**

Waiting describes the current book. The export makes no claim about historical range coverage or fees. Full indexed History and live reconciliation remain open under #64. UX review used the repository copy because the maintained notes were unavailable.

- TDD-red: b3ced51 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: b3ced51 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/venue/mapping.ts
- TDD-red: b3ced51 | src/core/utils/orderbookService/types.test.ts | src/core/utils/orderbookService/types.ts

## 2026-12-10 - Iteration 64, rebuilding inconsistent transfer caches (#63)

Indexed deposits and withdrawals now validate the saved list and its resume point together. A resume point must identify a stored transfer in the latest block. Repeated IDs, out-of-order rows and inconsistent empty or complete states trigger a fresh read from the first page. A valid partial read can resume even when its last source row sorts before another transfer in the same block.

**Red run.**

At 3a01b8a, `yarn vitest run src/lib/indexer/cache.test.ts` reported 17 failures and 83 passes. In every damaged-list case the first cache read returned complete: true. Populated cases also exposed the saved rows. Valid same-block, partial and successful empty reads already passed.

**Green run.**

All 5,282 tests in 273 files passed, including all 100 indexer cache tests. TypeScript, repository guards and the production build passed.

**Mutation probes.**

- The resume-point cases caught accepting an empty list with a cursor, accepting rows without a cursor, matching only the ID, matching only the block and comparing large block numbers as JavaScript numbers.
- The ordering and duplicate cases caught accepting reversed same-block rows and the same withdrawal ID in two blocks.
- The successful-empty and missing-read-time cases caught discarding a valid empty read and trusting a complete flag without a successful read. The shared-block controls caught requiring the final displayed ID to equal the last ID returned by the source. All ten mutations were restored.

**Not done.**

This checks the internal consistency of saved records. Establishing full historical coverage and reconciling gateway records with a live indexer still require the venue handlers and recorded replies. #63 remains open. UX review used the repository copy because the maintained notes were unavailable.

- TDD-red: 3a01b8a | src/lib/indexer/cache.test.ts | src/lib/indexer/cache.ts

## 2026-12-10 - Iteration 63, read times for transfer history (#64)

Funds added and Sends to wallet each show when their last successful read finished, in UTC, and how long ago it was. Empty results also show the read time. Every exported transfer row carries that list's read time alongside its event date. Older cached rows without a recorded read time keep a blank field. A failed or loading list does not display a successful read time.

**Red run.**

At 073a6f6, `yarn vitest run src/core/hooks/venueFunds.test.tsx src/pages/History.test.tsx` reported six failures and 120 passes. The hook returned undefined when the send response arrived. Neither populated nor empty lists showed the read label on either tab. The older-row export returned undefined for the missing CSV column.

**Green run.**

All 5,259 tests in 273 files passed, including 93 History tests and 33 funds hook tests. TypeScript, repository guards and the production build passed.

**Mutation probes.**

- The independent-response hook test caught using render time and reusing the deposit timestamp for withdrawals.
- The screen and CSV tests caught swapping the lists' read times, exporting the event date as the read time and labeling the transfer read as an exchange read.
- The empty-list tests caught omitting a successful empty read and showing old times during loading or failure. The older-cache test caught filling a missing time with the Unix epoch.

**Not done.**

The time records when the app received that list, including an empty response. Full indexed history, event dates for undated transfers and live reconciliation remain open under #64. UX review used the repository copy because the maintained notes were unavailable.

- TDD-red: 073a6f6 | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useTransactions.ts
- TDD-red: 073a6f6 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 073a6f6 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-10 - Iteration 62, withdrawals outside the trading catalogue (#63)

Sends to wallet keeps pending requests and accepted withdrawals for assets that leave the trading catalogue. It reuses known asset details, reads missing details from the chain once per asset per snapshot, and uses the reported decimals for exact amounts. A native send can be listed before markets load. If any required asset has no metadata, the read fails and the next refresh can recover.

**Red run.**

At eb83d39, running `yarn vitest run src/core/utils/orderbookService/venue/service.test.ts` gave four failures and 97 passes. The mixed-asset snapshot returned one of three expected rows. A native send fetched /markets once. Both missing-metadata cases resolved with only the native row instead of rejecting the partial result.

**Green run.**

All 5,252 tests in 273 files passed, including all 101 venue-service tests. TypeScript, repository guards and the production build passed.

**Mutation probes.**

- The mixed-asset snapshot test caught dropping a pending request, dropping an accepted leaf, reading repeated asset metadata twice, substituting zero decimals, and including a proposed leaf.
- The native-send test caught reintroducing the dependency on the market catalogue. Both missing-metadata cases caught substituting the native asset for an unknown asset. All seven changes were restored.

**Not done.**

This covers the gateway withdrawal snapshot. Full indexed transfer history, event dates and live gateway/indexer reconciliation still require venue indexer handlers and a qualified deployment. #63 remains open.

- TDD-red: eb83d39 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts

## 2026-12-10 - Iteration 61, date ranges for transfer history (#64)

Funds added and Sends to wallet show all recent records until a date range is applied. The two lists share the selected local dates, including both boundary days, independently of the order and trade range. Their CSV files contain the same rows as the screen and include the requested UTC bounds. An applied range discloses omitted undated records on screen and in exported rows. Show all dates restores those records. The collection panel continues to use the full set of current sends.

**Red run.**

At c84b8c5, the five transfer-range cases failed because neither transfer list offered the From (local date) control. The other 83 History tests passed. At 097e5e3 both real-reader sorting cases failed with a getTime TypeError for a missing date.

**Green run.**

All 5,248 tests in 273 files passed, including 88 History tests and 32 transfer and wallet hook tests. The focused History and copy suites also passed with TZ=America/Chicago for the 23-hour spring transition. TypeScript, repository guards and the production build passed.

**Mutation probes.**

- Both transfer tab cases caught excluding the first or last millisecond, exporting all rows, losing the CSV disclosure, repeating the start bound as the end, and failing to clear the range.
- The transfer navigation case caught filtering collection actions and reporting dated out-of-range rows as undated. The trade range control caught overwriting the order and trade dates.
- The failed-read case caught suppressing an error while a range was active. The empty-range checks caught losing the scoped message.
- Both real-reader cases caught treating an absent date as the Unix epoch. All 12 mutations were restored.

**Not done.**

This filters the recent records each existing source returns. Full indexed range coverage, transfer event dates and live reconciliation remain open. UX review used the repository copy because the maintained notes were unavailable.

- TDD-red: c84b8c5 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: c84b8c5 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 097e5e3 | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useTransactions.ts

## 2026-12-10 - Iteration 60, finalized deposit log reads (#63)

A Funds added refresh reads the finalized head once and queries every asset's deposit log at that block. Failure to get the head, open its state or read an asset rejects the whole deposit read. Each returned row carries the block hash through History and its CSV under "Network record for this read". Older rows without that reference keep a blank export field. The deposit date remains unknown when the log supplies no event time.

**Red run.**

At 3633921, 6 tests failed and 113 passed in the chain reader, transfer mapping and History suites. The reader returned the moving-head fixture's rows, including in all three simulated failure cases. The mapped block hash was undefined and the History row had no deposit log block reference. The full copy check then flagged two technical terms in the first label. A second draft exceeded the reading-level limit. At e3d6740 the History test failed for the missing final label. At 6490346 the public transfer type test failed with TS2344 because logReadBlock was missing.

**Green run.**

All 5,241 tests across 273 files passed, including 83 History tests. Application TypeScript, the explicit public transfer type check, repository guards and the production build passed.

**Mutation probes.**

The multi-asset test caught reading current storage and attaching the genesis hash. The second-asset failure test caught swallowing an error as an empty asset log. The mapping test caught dropping the hash. The History screen and CSV test caught exposing a malformed hash, exporting a blank hash and labeling the read block as the inclusion block. The withdrawal control caught leaking deposit evidence onto sends. The public type check also caught making the hash mandatory for older transfers. All nine mutations were restored.

**Not done.**

The node and History tests used fixtures. The read block identifies the observed deposit log. Individual event blocks and dates, indexed transfer reconciliation and explorer links remain open under #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 3633921 | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts
- TDD-red: 3633921 | src/core/utils/orderbookService/venue/funds.test.ts | src/core/utils/orderbookService/venue/funds.ts
- TDD-red: 6490346 | src/core/utils/orderbookService/types.test.ts | src/core/utils/orderbookService/types.ts
- TDD-red: 3633921 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: e3d6740 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-10 - Iteration 59, History access with a funding wallet (#64)

When a wallet is connected without a selected trading key, Waiting, Order History, Trade History and Sends to wallet now explain how to choose a key and link to This device. Selecting a key starts the read. Funds added still reads from the funding wallet alone. The embedded order and trade histories in Advanced Trade share the same behavior.

**Red run.**

At 3c94ae9, six new cases failed and 75 passed in src/pages/History.test.tsx. Before a key was selected the real readers produced the empty order and trade messages, a spinner for Waiting and a connection error for Sends to wallet. Both embedded histories lacked the This device link. The funding-only deposit control passed.

**Green run.**

All 5,233 tests across 273 files passed, including all 81 History tests. TypeScript and the production build passed.

**Mutation probes.**

The four tab cases caught bypassing the device check and replacing the prompt with a connection error. The funding-only deposit case caught applying the check to deposits. Both embedded panel cases caught prompting a signed-out wallet, and the embedded trade case failed when that panel bypassed the check. The four tab cases and both embedded cases caught a link pointing to the wallet overview. All six changes were restored.

**Not done.**

The tests used local venue fixtures. Complete indexed History, requested-range exports and live reconciliation remain open under #64. UX review used the repository copy because the maintained file was unavailable.

- TDD-red: 3c94ae9 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 3c94ae9 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-10 - Iteration 58, transfer history page cursors (#63)

The shared account-history reader checks each nonempty page against every cursor seen in the current read, including its starting cursor. A repeat keeps the earlier accepted pages and reports an incomplete read. An empty final page completes the read while retaining the cursor of the last accepted record. Distinct transfers in the same block can still span multiple pages.

**Red run.**

At 64baee2 ten new fixture-backed cases failed across deposits and withdrawals. The reader accepted repeated cursors and replaced the last record's cursor with one from an empty final page. The other 35 client tests passed, including both new same-block controls.

**Green run.**

All 5,225 tests passed across 273 files, including all 122 targeted client and cache tests. TypeScript and the production build passed.

**Mutation probes.**

Tests caught forgetting the starting cursor, comparing only the preceding cursor, skipping the repeated-cursor check on the final page and advancing the cursor on an empty page. All four changes were restored.

**Not done.**

Tests used simulated indexer responses. Live indexed transfer reconciliation, gateway overlap and explorer links remain open under #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 64baee2 | src/lib/indexer/client.test.ts | src/lib/indexer/client.ts

## 2026-12-10 - Iteration 57, validating saved orders and trades (#64)

The first cache read and subsequent refreshes validate saved orders and trades using the same row readers as fresh indexer responses. An order must belong to the selected account. A trade can belong to the account as maker or taker. If any row fails validation, the saved list loses its completion flag and cursor. A successful refresh rebuilds from the first page and the next refresh resumes from the new cursor.

**Red run.**

At d7a7c75 all ten new cache cases failed. The cache accepted another account's order, an overfilled order, a limit order without a price, an unrelated trade, a mismatched fill ID and a malformed fee. Both lists also accepted negative timestamps and missing revocation flags. The other 67 cache tests passed.

**Green run.**

All 5,213 tests passed across 273 files, including all 153 targeted cache and row-reader tests. TypeScript and the production build passed.

**Mutation probes.**

Tests caught bypassing order ownership, bypassing trade participation, accepting only makers, accepting only takers, swallowing validation failures and passing cached numeric timestamps to the wire reader without conversion. All six changes were restored.

**Not done.**

Reconstruction used indexer fixtures and in-memory storage. Full indexed range coverage and live reconciliation remain open under #64. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: d7a7c75 | src/lib/indexer/cache.test.ts | src/lib/indexer/cache.ts

## 2026-12-10 - Iteration 56, validating saved transfer records (#63)

The initial cache read and the refresh path check saved deposits and withdrawals against the account being read and the same row format used for fresh indexer replies. A damaged row invalidates the saved list, including its completion flag and cursor. The next successful refresh reconstructs the list from the beginning and subsequent reads resume at the new cursor.

**Red run.**

At 9039a91 thirteen new cases failed because damaged or misfiled rows were returned as complete history. The other 54 cache cases passed. Both transfer kinds accepted a different account, a mismatched reference, an invalid amount, asset or transaction hash. Withdrawals also accepted an invalid recipient.

**Green run.**

All 5,203 tests passed across 273 files, including 143 targeted cache and row-reader cases. TypeScript and the production build passed.

**Mutation probes.**

Tests caught ignoring the requested account, substituting zero for a saved deposit amount, accepting row validation failures, skipping the comparison with normalized fields and omitting the account check during refresh. All five changes were restored.

**Not done.**

Reconstruction was tested with indexer fixtures and browser storage simulated in memory. Gateway overlap, live indexed reconciliation and explorer links remain open under #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 9039a91 | src/lib/indexer/cache.test.ts | src/lib/indexer/cache.ts

## 2026-12-10 - Iteration 55, dates observed in recent history (#64)

Order History and Trade History show the earliest and latest dated records in the exchange response before applying the requested date range. These UTC timestamps stay visible when the range has no matches and accompany each exported row. Records with unknown dates cannot supply either timestamp. The existing recent-history coverage and undated-record disclosures still apply.

**Red run.**

At 68f3372 four real-reader History cases failed because the record dates were missing on screen. Three reader tests also failed because empty, undated and single-dated reads returned no observed-date metadata. The remaining 74 targeted tests passed.

**Green run.**

All 5,190 tests passed across 273 files, including all 81 targeted History and venue-query tests. TypeScript and the production build passed.

**Mutation probes.**

Tests caught calculating the dates after filtering, losing a valid epoch timestamp, omitting the dates from either reader, duplicating the earliest timestamp in the latest CSV field and removing UTC from the earliest label. All six changes were restored.

**Not done.**

The two dates describe records returned by one exchange read. Full indexed coverage and live reconciliation remain open under #64. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 68f3372 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 68f3372 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 68f3372 | src/core/hooks/venueQueries.test.ts | src/core/hooks/venueQueries.ts
- TDD-red: 68f3372 | src/pages/History.test.tsx | src/core/hooks/useOrderHistory.ts
- TDD-red: 68f3372 | src/pages/History.test.tsx | src/core/hooks/useTradeHistory.ts

## 2026-12-10 - Iteration 54, transfer history ordering (#63)

Funds added and Sends to wallet sort dated transfers newest first. Transfers with equal dates retain their source order, and transfers with unknown dates stay visible in source order after the dated rows. Sorting the display leaves the cached response in the order supplied by the reader.

**Red run.**

At b91c24f both new hook tests failed on mixed dated and undated transfers. An unknown timestamp interrupted chronological sorting in both lists. The 30 existing funds tests passed.

**Green run.**

All 5,185 tests passed across 273 files, including all 32 funds hook tests. TypeScript and the production build passed.

**Mutation probes.**

Tests caught reversing chronological order, placing unknown dates first, reversing undated rows and sorting the cached response directly. Each probe failed on both transfer lists. All changes were restored.

**Not done.**

The ordering was tested with simulated transfer records. Indexed transfer integration, gateway overlap, explorer links and live qualification remain open under #63. UX review used the repository copy of the testnet notes because the maintained copy was unavailable.

- TDD-red: b91c24f | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useTransactions.ts

## 2026-12-10 - Iteration 53, undated records in History ranges (#64)

Order History and Trade History explain when recent records lacked a date and could not be included in the selected range. The notice stays visible when the range has no dated matches. When the range has matches, the CSV includes the same disclosure in its coverage column. Dated records outside the range do not trigger the notice.

**Red run.**

At 1880124 both real-reader History cases with undated records failed because the screen omitted the notice. The two dated-only controls and 70 other History cases passed.

**Green run.**

All 5,183 tests passed across 273 files, including 78 targeted History and venue-query cases. TypeScript and the production build passed.

**Mutation probes.**

The integration tests caught treating an out-of-range date as unknown, dropping the flag from either reader, removing the disclosure from CSV, hiding it with the empty-state read information, and replacing the explanation with a generic date message. All six changes were restored.

**Not done.**

Coverage describes the recent exchange read. Complete indexed date ranges and live reconciliation remain open under #64. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 1880124 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 1880124 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 1880124 | src/pages/History.test.tsx | src/core/hooks/venueQueries.ts
- TDD-red: 1880124 | src/pages/History.test.tsx | src/core/hooks/useOrderHistory.ts
- TDD-red: 1880124 | src/pages/History.test.tsx | src/core/hooks/useTradeHistory.ts

## 2026-12-10 - Iteration 52, deposit history refresh (#63)

Active transfer views check the funding account's settlement deposit log and the venue's applied position every 30 seconds, matching the withdrawal refresh interval. This picks up deposits made elsewhere and changes from pending to confirmed. A failed deposit refresh surfaces its own error and the next scheduled read can recover.

**Red run.**

At 679672a both new tests failed and the existing 28 passed. After 30 seconds the initially empty list still lacked the pending deposit. The separate failure case still reported a successful deposit read because a second read never happened.

**Green run.**

All 5,180 tests passed across 273 files, including all 30 funds hook tests. TypeScript and the production build passed.

**Mutation probes.**

The tests caught removing the deposit timer, polling every five seconds, requiring a trading address for refreshes and stopping the timer after a failed read. All four changes were restored.

**Not done.**

The checks used simulated settlement reads and time. Indexed transfer reconciliation, explorer links and live qualification remain open under #63. The maintained UX file was unavailable, so the review used the repository copy.

- TDD-red: 679672a | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useTransactions.ts

## 2026-12-10 - Iteration 51, executed amounts in Trade History (#64)

Trade History reads each executed amount from the same field as its CSV. The display groups thousands, pads to the base coin's market precision and preserves additional recorded digits. A recorded zero displays as zero. Invalid or explicitly unavailable amounts show the unknown figure. Trades that predate the exact amount field use their available numeric quantity.

**Red run.**

At e8c83e6 one new History test failed and 71 passed. The first row displayed 9,007,199,254,740,992.00 for the recorded 9,007,199,254,740,993.000000000001. Three other rows showed 9.00 for zero, malformed and null amounts.

**Green run.**

All 5,178 tests passed across 273 files, including 72 History cases. TypeScript and the production build passed.

**Mutation probes.**

The regression test caught using the numeric quantity for exact amounts, treating an explicit null as a legacy row, using the quote coin's precision and converting the decimal to a JavaScript number. All four changes were restored.

**Not done.**

Complete indexed date ranges and live reconciliation remain open under #64. UX review used the repository copy of the testnet notes because the maintained copy was unavailable.

- TDD-red: e8c83e6 | src/pages/History.test.tsx | src/pages/History.tsx

## 2026-12-10 - Iteration 50, exact deposit log references (#63)

Funds added shows and exports the settlement pallet's deposit log reference. Adjacent entries above the JavaScript safe-integer range retain distinct references and sort newest first across assets. The field is optional on older transfer records. History leaves it blank when the exact digits are unavailable.

**Red run.**

At 3ed873a the mapper returned undefined for the reference, the service returned the older deposit first and the deposit CSV had no reference column. Three targeted tests failed and 174 passed. A separate type check of the public record test rejected ingressNonce as a key of Transaction. The full copy suite also flagged the original label as jargon. At 8e9d562 the History test failed until the label matched the tab wording, "Funds added reference".

**Green run.**

All 5,177 tests across 273 files passed. The public transaction type check, application typecheck and production build passed.

**Mutation probes.**

Tests caught rounding the nonce during mapping, comparing rounded nonces during sorting, substituting a reference on a legacy row, hiding the reference on screen, and changing its export label. The type check caught making the nonce mandatory for older records. All six probes were restored.

**Not done.**

The reference identifies an entry in the settlement deposit log. Joining it to the indexer's block/event identifier requires additional evidence. Indexed integration, explorer links and live qualification remain open under #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 3ed873a | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 3ed873a | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 3ed873a | src/core/utils/orderbookService/types.test.ts | src/core/utils/orderbookService/types.ts
- TDD-red: 3ed873a | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 3ed873a | src/core/utils/orderbookService/venue/funds.test.ts | src/core/utils/orderbookService/venue/funds.ts

## 2026-12-10 - Iteration 49, exact prices in History (#64)

Order History and Trade History show the decimal price used in their CSV exports. Each row keeps the market's minimum display precision and shows any additional recorded digits. An explicitly unavailable or invalid decimal displays the unknown figure. Older rows that carry only a numeric price still display it.

**Red run.**

At b856003 both new History tests failed. The screen displayed 9,007,199,254,740,992.000 for a recorded price of 9,007,199,254,740,993.000001. Rows with missing or malformed price text displayed the fallback number. The other 68 History tests passed.

**Green run.**

All 5,172 tests passed across 273 files, including all 70 History tests. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Both tests caught converting the recorded price to a JavaScript number, rounding to the market precision, and showing zero for an unknown price. All three mutations were restored.

**Not done.**

Full indexed history and live reconciliation remain open under #64. UX review used the repository copy of the testnet notes.

- TDD-red: b856003 | src/pages/History.test.tsx | src/pages/History.tsx

## 2026-12-10 - Iteration 48, withdrawal references in History (#63)

History shows a Send reference for a withdrawal with a valid snapshot ID and leaf index. Its CSV exports the same snapshot-index pair used by the indexer contract. A pending request without a leaf has a blank reference. The funds-added list and CSV keep their existing fields.

**Red run.**

At cc980bf the withdrawal reference test failed because the CSV had no Send reference field. The deposit baseline and 66 other History cases passed.

**Green run.**

All 5,170 tests passed across 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Tests caught swapping the two identifier fields, accepting an unsafe snapshot number, accepting a negative leaf index, adding the field to deposits and hiding the reference on screen. All five changes were restored.

**Not done.**

A send reference identifies a withdrawal leaf. Its payout status is reported separately. Merging live indexed records, linking to a network explorer and qualifying overlapping rows remain open in #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: cc980bf | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: cc980bf | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-10 - Iteration 47, decimal prices in recent History exports (#64)

The Price column in both History exports preserves the decimal price text calculated from the gateway price and market terms. A market order has no limit price and exports a blank. Invalid decimal text also exports blank. Older rows carrying only numeric prices retain their available precision and export in plain decimal notation.

**Red run.**

At 127a7cb three tests failed and 94 passed across History and venue mapping. The mapper lacked the decimal price field and each CSV used the rounded numeric value.

**Green run.**

All 5,167 tests passed across 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Tests caught rounding the mapped trade price, giving market orders a zero price, using numeric prices in each of the two exports, and falling back to a number for an explicitly absent price. All five mutations were restored.

**Not done.**

The exports still cover recent gateway records. Numeric-only historical prices cannot regain lost precision. Complete indexed coverage and live reconciliation remain open in #64. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 127a7cb | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 127a7cb | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/venue/mapping.ts
- TDD-red: 127a7cb | src/core/utils/orderbookService/types.test.ts | src/core/utils/orderbookService/types.ts

## 2026-12-10 - Iteration 46, indexed transfer calendar dates (#63)

Deposit and withdrawal readers check the calendar date as written before applying a timezone offset. This prevents impossible days such as April 31 from becoming May 1. Valid leap days, fractional seconds and offset crossings retain their meaning. When a stored transfer has an impossible timestamp or its stored milliseconds disagree with the timestamp, the list restarts from the beginning on refresh.

**Red run.**

At c7d6c6e ten cases failed and 120 passed across the row and cache suites. Six impossible dates were accepted and four damaged cached lists were returned. The valid leap-day and offset cases passed on the baseline.

**Green run.**

All 5,163 tests passed across 273 files. The 130 row and cache tests also passed in Pacific/Auckland. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Tests caught dropping calendar validation, validating a date normalized to UTC, ignoring a mismatch in stored milliseconds, and skipping withdrawal cache validation. All four changes were restored.

**Not done.**

The transfer fixtures exercise the reader and cache. Live indexer reconciliation, gateway overlap and integration into the transfer lists remain open in #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: c7d6c6e | src/lib/indexer/rows.test.ts | src/lib/indexer/rows.ts
- TDD-red: c7d6c6e | src/lib/indexer/cache.test.ts | src/lib/indexer/cache.ts

## 2026-12-09 - Iteration 45, history indexer lag (#64)

Trades and Transfers read public health metadata from the configured history indexer. The page checks its reported genesis against the pinned venue network and shows the exact gap between processed and target height, or says the target was reached. A failed or mismatched source check has its own message. The existing coverage line stays visible. With no configured indexer the page makes no indexer request.

**Red run.**

At 5859ae4 six screen tests failed because History had no source lag or failure message. The no-indexer baseline passed. At 2bd9dc1 the matching-network screen case failed before the simpler wording was implemented.

**Green run.**

All 5,149 tests passed across 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

The History tests caught a negative gap when processed height exceeded target, precision loss beyond the safe integer range, accepting another network and removal of the gateway coverage line. All four mutations were restored.

**Not done.**

The indexer reports its own target height. Live venue indexer qualification and indexed account rows remain open. These tests use fixture metadata. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 5859ae4 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 5859ae4 | src/pages/History.test.tsx | src/lib/indexer/coverage.ts
- TDD-red: 5859ae4 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 2bd9dc1 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 44, rebuild transfer caches after a rejected cursor (#63)

When the indexer rejects a saved cursor, the history cache starts a new read. New rows and their cursor replace the old list together. A successful empty read clears stale rows. A partial read stores the new rows and remains incomplete. If the retry fails before returning rows, the cache preserves the previous rows and cursor, reports the retry error and marks the result incomplete. This uses the shared history cache.

**Red run.**

At 09a9acd all eight deposit and withdrawal cases failed, with 42 existing cache cases passing. Old rows survived complete, empty and partial rereads, and a failed retry returned the original cursor error. Tests exercise the returned list, subsequent storage read and the next resume cursor.

**Green run.**

All 5,139 tests passed across 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

The transfer tests caught retaining old rows on restart, ignoring a successful empty reread, ignoring a partial reread and discarding the old rows on a failed retry. All four mutations were restored.

**Not done.**

The reconstruction cases use fixture-backed indexer responses. Indexed transfer UI integration, overlap with gateway records and release-testnet qualification remain open in #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 09a9acd | src/lib/indexer/cache.test.ts | src/lib/indexer/cache.ts

## 2026-12-09 - Iteration 43, grouped History navigation (#64)

History now groups its five existing lists under Trades, Transfers and Waiting. Trades opens Trade History, with Order History alongside it. Transfers opens Funds added, with Sends to wallet alongside it. Waiting opens pending orders directly. Existing links still select their original list, and section changes preserve query parameters including the trade recovery notice. Named navigation regions and current links identify the selected section and list.

**Red run.**

At 2b1a71d all five deep-link cases failed to find the History sections navigation. The copy guard caught the legacy transfer labels. At 0824553 all five group navigation cases failed on the new plain labels before implementation.

**Green run.**

All 5,131 tests passed across 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

The five-route navigation test caught resetting the active section to its first list, dropping query parameters, removing the current-page indication and displaying a redundant Waiting sublist. Each change was restored.

**Not done.**

Indexed history, source lag and live reconciliation remain open. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 2b1a71d | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 2b1a71d | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 0824553 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 42, independent transfer history reads (#63)

Deposits and Withdrawals each use their own loading and error state. A slow withdrawal read leaves a successful deposit list available, and a slow deposit read leaves a successful withdrawal list available. A failed read shows its error even while the other read is pending. A successful empty withdrawal read says that the latest exchange list has no sends.

**Red run.**

At 94f45a4 three History cases failed and 49 passed. Both asymmetric loading cases lacked the export button for available rows. The empty withdrawal case still reported an unqualified absence.

**Green run.**

All 5,118 tests passed in 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Restoring combined loading for deposits and then for withdrawals failed the corresponding tab tests. Hiding a withdrawal error failed its alert text check. Restoring the old empty wording failed the empty list test. All four mutations were restored.

**Not done.**

Indexed transfer history, deduplication of overlapping sources, network record links and live reconciliation remain open in #63. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 94f45a4 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 94f45a4 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 41, recorded order quantities in CSV (#64)

The Order History CSV includes the order ID, Amount traded, Base coin and Quote coin. The original Amount column retains the requested size. The new quantity uses the recorded base amount, preserving exact decimal digits and known zeroes. Unknown quantities and unavailable tickers export blank.

**Red run.**

At e88c331 the downloaded CSV lacked the ID, traded amount and units: one failed test and 49 passed. The copy guard then rejected the term "fill". At f125a60 both the export and copy checks failed before the plain label was implemented.

**Green run.**

All 5,115 tests passed in 273 files. The production build, TypeScript and repository guards passed.

**Mutation probes.**

The CSV test caught conversion of the order ID to a number, substitution of requested quantity for traded quantity, a zero invented for unknown amounts, and swapping the quote ticker for the base ticker. Each mutation was restored.

**Not done.**

Exported rows cover recent gateway records. Indexed history, source lag and live reconciliation remain open in #64. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: e88c331 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: e88c331 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: f125a60 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 40, executed amounts and coins in trade CSV (#64)

The Trade History CSV uses the executed base amount reported by the gateway and includes the base coin, quote total and quote coin. Both amounts retain their decimal digits, including zero. Older rows with only a numeric base quantity keep that value. Missing quote totals and unrecognized exact amounts export blank.

**Red run.**

At b36dfe1 the mapping test expected base_qty and received no field. The download test expected exact amounts and coin names and received the numeric base amount and missing columns. Two tests failed and 77 passed.

**Green run.**

All 5,112 tests passed across 273 files. TypeScript, repository guards and the production build passed. A separate strict type check verified that older Trade records can omit the exact base amount.

**Mutation probes.**

The mapping test caught substituting a quantity calculated from lots for the reported base amount. The download test caught using the rounded numeric base quantity, multiplying numeric price and quantity to reconstruct the quote total, and labeling the quote coin with the base ticker. All four mutations were restored.

**Not done.**

The export covers fills returned by the recent gateway reader. Complete indexed coverage, indexer lag and live reconciliation remain open in #64. Older numeric-only records retain their original precision. UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: b36dfe1 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: b36dfe1 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: b36dfe1 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/venue/mapping.ts
- TDD-red: b36dfe1 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/types.ts

## 2026-12-09 - Iteration 39, last successful history read (#64)

Order History and Trade History show when the exchange last returned a successful read, even if the selected dates contain no rows. The time is in UTC. The elapsed minutes update while the tab stays open. Each exported row includes the exact UTC read time alongside its event time.

**Red run.**

At 64acada, both real-reader tests failed with `Unable to find an element with the text: Last read from the exchange` (2 failed, 46 passed). They exercise the displayed timestamp and aging, empty results after a new read, and the read time in the downloaded CSV.

**Green run.**

All 5,106 tests passed in 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

The order and trade integration cases each caught a frozen elapsed time and a blank CSV timestamp. Replacing the order read time with zero failed the order case. The same change to the trade reader failed the trade case. All four changes were restored.

**Not done.**

Indexer lag requires an indexed head and a chain head. Complete historical exports and indexed transfer dates remain open in #64. No release-testnet qualification was performed. UX review used the repository notes because the maintained file was unavailable.

- TDD-red: 64acada | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 64acada | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 64acada | src/pages/History.test.tsx | src/core/hooks/useOrderHistory.ts
- TDD-red: 64acada | src/pages/History.test.tsx | src/core/hooks/useTradeHistory.ts

## 2026-12-09 - Iteration 38, requested dates for History exports (#64)

On either History tab, traders can edit the first and last local calendar dates and apply the range. The existing session and history readers filter the results, including both endpoints. The picker stays available when the chosen dates return no rows. Empty or reversed dates disable Apply. The CSV records the applied start and end instants in UTC on every exported row. The existing Rows shown column continues to disclose the gateway's recent-history limit.

**Red run.**

At 4a6da39 the order and trade integration tests could read the initial records but failed to find Apply dates. They exercise the shipping query hooks and session context, local midnight and the last millisecond, rejected input, an empty range result, and the CSV download.

**Green run.**

All 5,103 tests passed in 273 files. Both reader and export cases also passed for the 23-hour spring transition day in America/Chicago. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Five breaks were caught and restored. Ending the range at midnight dropped the last record. Allowing invalid dates failed the disabled-button check. Reusing the previous dates retained out-of-range rows. Substituting the end for the exported start or the start for the end failed the UTC bounds assertion.

**Not done.**

The selected dates filter recent gateway records. A complete historical export still needs indexed coverage. Transfer date filtering, source age and lag, and indexed transfer timestamps remain open under #64. No live wallet or release-testnet qualification was run. UX review used the repository notes because the maintained file was unavailable.

- TDD-red: 4a6da39 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 4a6da39 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 37, trade CSV proceeds (#64)

The Trade History CSV names the received coin and exports the gross amount, trading fee and net amount for each mapped fill. Buys receive base coin and sells receive quote coin. The account's maker or taker role determines the fee. The gateway supplies the gross amount and fee in smallest units, so subtraction happens before decimal formatting. A fee equal to the gross amount produces a known zero. A fee greater than the gross amount leaves the net field blank.

The four cells stay blank for a legacy row without exact proceeds or when the received coin or account role is ambiguous. Existing numeric trade fields remain available to older consumers.

**Red run.**

At 10a4d45 eight tests failed before implementation. The mapper returned no exact proceeds on maker and taker fills or the zero, equal and oversized fee cases. The large-value subtraction case lacked its net amount. The actual CSV download lacked the four columns.

**Green run.**

All 5,096 tests passed in 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Seven deliberate changes failed the intended tests and were restored. Using base units for sells or the maker fee for takers failed the side and role cases. Rejecting an equal fee failed the zero-net test. Floating-point subtraction failed the large-amount test. Removing either the party or coin check failed the ambiguous-attribution case. Exporting the legacy numeric fee failed the CSV download test.

**Not done.**

The export covers the current trade view. Requested-range exports, measured source age and lag, and indexed transfer timestamps remain open in #64. The new columns report the gateway's trading fee in the received asset. Live release-testnet reconciliation remains outstanding. Review used the repository UX notes because the maintained copy was unavailable.

- TDD-red: 10a4d45 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/venue/mapping.ts
- TDD-red: 10a4d45 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/types.ts
- TDD-red: 10a4d45 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 10a4d45 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 36, History coverage and transfer amounts (#64)

All five History tabs explain which records they cover, including when the list is empty. Each of the four CSV exports carries the matching description in a Rows shown column. Deposits and withdrawals display and export the exact decimal amount already supplied by the venue reader. Older rows with only a numeric amount still render. An invalid exact amount displays as unknown and exports as an empty cell.

**Red run.**

At 1189fa7 all eleven new History cases failed. The tabs lacked the source descriptions, the downloads lacked coverage and the transfer rows lost precision. The copy checks subsequently rejected two initial descriptions. At 5979be9 four tests reproduced the missing plain-language descriptions before the copy fix.

**Green run.**

All 45 History tests and all 5,082 application tests across 273 files passed. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Seven deliberate changes were caught and restored. Using one coverage line for all tabs failed the tab tests. Substituting trade coverage for orders or swapping deposit and withdrawal coverage failed CSV checks. Exporting the legacy number, rounding the display to four places, substituting a value for invalid exact text, or dropping support for numeric-only rows failed the transfer amount cases.

**Not done.**

Exports cover the rows in the current view. Requested date ranges, measured source age and lag, fee and net totals, and indexed transfer timestamps remain open in #64. Legacy numeric-only rows cannot recover precision already lost upstream. The UX review used the repository copy because the maintained file was unavailable.

- TDD-red: 1189fa7 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 1189fa7 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 5979be9 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 35, History dates and CSV (#64)

All five History tabs show each row's source date and time in UTC when available. The four existing CSV exports include the UTC timestamp with millisecond precision. Missing and invalid dates display "Date not known" and export as empty cells. Gateway orders and trades can supply timestamps. The current transfer readers return unknown times.

**Red run.**

At a7371f5, all nine new History tests failed. Five tabs lacked the timestamp and four real CSV downloads lacked the date column. The tests exercise a valid source date, a missing date and an invalid Date from the transfer reader.

**Green run.**

All 34 History tests and all 5,065 application tests across 273 files passed. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Five changes were applied and restored. Removing invalid-date handling or substituting the Unix epoch failed the display and export tests. Dropping milliseconds from the machine-readable time failed the five tab tests. Omitting order dates failed the order CSV test. Omitting trade and transfer dates failed the remaining three CSV tests.

**Not done.**

Requested-range export, source coverage and lag, fee and net totals, and indexed transfer timestamps remain open in #64. The export still covers the rows in the current view. The maintained UX notes were unavailable, so review used the repository copy.

- TDD-red: a7371f5 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: a7371f5 | src/pages/History.test.tsx | src/copy/history.ts

## 2026-12-09 - Iteration 34, saved stop observations (#92)

A saved stop check reports a waiting trade only when the current book page contains one matching row with positive remaining lots and price. A placement record that originally rested cannot establish whether the trade still waits. This applies to complete and partial pages. A terminal history report still describes the trade and cannot establish that this particular stop succeeded.

When another tab saves a stop receipt, Simple hides the earlier read-only observation and its timestamp, including when that check finishes after the receipt arrives. The venue-team file `src/venue/cancelJournal.ts` changes only the interpretation of a read. The journal format and request protocol are unchanged.

**Red run.**

At ff6fb50, the two focused suites produced six failures. Historical resting entries reported waiting on complete and partial pages. Zero remaining lots and zero price also reported waiting. A waiting observation remained visible alongside a saved stop receipt in both response orderings.

**Green run.**

All 42 focused tests and all 5,053 application tests in 273 files passed. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Restoring the historical waiting inference failed both placement-history tests. Dropping the positive remaining-lot or price check failed the respective zero-value test. Rendering an observation after resolution failed both cross-tab receipt tests. Each mutation was restored.

**Not done.**

Live wallet qualification and exact verified evidence for recovery of a lost receipt remain open in #92. The cross-tab tests exercise storage notifications with controlled check responses. The maintained UX file was unavailable, so review used the repository copy.

- TDD-red: ff6fb50 | src/venue/cancelJournal.test.ts | src/venue/cancelJournal.ts
- TDD-red: ff6fb50 | src/features/simpleTrade/CancelRecovery.test.tsx | src/features/simpleTrade/CancelRecovery.tsx

## 2026-12-09 - Iteration 33, waiting trade quantities (#92)

In Simple, each waiting trade shows its original and filled base-coin amounts when the gateway supplies a matching placement record. The calculation subtracts the live remaining quantity from the original using integer units. It preserves a known zero fill. Holdings reserved by the exchange still use the side-specific coin. If placement evidence is missing or inconsistent, the row gives an explanation and keeps the live remaining and held amounts visible.

The reader joins history across the existing sequence-checked pages. It checks order ID, market, side, price, client ID, entry outcome, lot alignment and consistency with fills at placement. Repeated identical history is accepted. Conflicting records leave progress unavailable.

**Red run.**

At 30bad3b the reader and Simple component suites had 14 failures. The reader returned no progress field for matched, unfilled, absent and contradictory records. The rendered row had no original amount label. At 606b6e4 the plain-language review test failed to find "Amount at start" after the copy suite rejected the three initial labels. Both red commits precede their implementations.

**Green run.**

All 5,048 tests passed in 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Eleven deliberate changes failed tests. Dropping the market, side, price, client ID or resting-outcome comparison failed the corresponding mismatched-entry case. Removing lot alignment or accepting a fill below the placement fill failed the respective inconsistent-quantity case. Overwriting conflicting history failed the duplicate-record case. Substituting fills at entry or converting the original amount to a JavaScript number failed the exact cross-page case. Hiding the unavailable message failed the rendered-row test. All changes were restored.

**Not done.**

These figures describe currently resting orders in a gateway snapshot. Verified terminal outcomes, recovery from a lost cancellation receipt and live-wallet qualification remain open in #92. The UX review used the repository copy because the maintained copy was unavailable.

- TDD-red: 30bad3b | src/core/utils/orderbookService/venue/waitingTrades.test.ts | src/core/utils/orderbookService/venue/waitingTrades.ts
- TDD-red: 30bad3b | src/core/utils/orderbookService/venue/waitingTrades.test.ts | src/lib/trade/waitingTrades.ts
- TDD-red: 30bad3b | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/WaitingTrades.tsx
- TDD-red: 30bad3b | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts
- TDD-red: 606b6e4 | src/features/simpleTrade/WaitingTrades.test.tsx | src/copy/waitingTrades.ts

## 2026-12-09 - Iteration 32, partial fills during stop review (#92)

Simple now checks the latest remaining amount, held funds, price and side against the trade the user reviewed. An observed change disables confirmation and asks the trader to go back and check again. The same check runs when resuming from unlock, before signing and immediately before submission. A newer read with identical details keeps the review usable.

**Red run.**

At 6529ee7, running `yarn vitest run src/features/simpleTrade/WaitingTrades.test.tsx` produced six failures. Each changed-field case still had an enabled confirmation button. The partial-fill drills reached the simulated broadcast after an update before signing and after an update between signing and submission.

**Green run.**

All 45 focused component tests passed. The full suite passed 5,031 tests in 273 files. TypeScript, repository guards and the production build passed.

**Mutation probes.**

Removed each comparison individually and restored it. Removing the remaining-amount comparison failed the changed-remaining test and both signing/submission race tests. Removing held funds, price or side failed the respective changed-field test.

**Not done.**

A fill can still occur on the exchange after the last observed read. Exact receipts and the existing unknown-outcome handling still govern requests already sent. Live-wallet race qualification, original and filled quantities, terminal outcomes and lost-receipt verification remain open in #92. The UX review used the repository notes because the maintained copy was unavailable.

- TDD-red: 6529ee7 | src/features/simpleTrade/WaitingTrades.test.tsx | src/features/simpleTrade/StopWaitingTrade.tsx

## 2026-12-09 - Iteration 31, inbound bridge trade need (#91)

When a trader chooses another network from Add funds, the inbound bridge shows the coin and exact shortfall for the selected wallet and venue. The transfer screen also passes an unedited suggestion. The bridge leaves the source coin and send amount under the user's control. It hides the trade need on outbound routes, on a wallet or venue mismatch, and when the venue asset cannot be identified. An unknown or unrepresentable shortfall shows only the coin.

**Red run.**

At fc92b84, `yarn vitest run src/pages/{AddFunds.flow,Bridge}.test.tsx` produced six failures. Both navigation tests received null instead of the scoped trade need. Both live and preview bridge tests could not find the exact shortfall. The unknown and over-precision cases could not find the requested coin.

**Green run.**

5,024 tests passed across 273 files. TypeScript, the production build and the signed-out Chrome bridge preview passed. The focused suite passed all 55 tests after the mutations were restored.

**Mutation probes.**

- Removing the chooser handoff failed the deposit navigation test.
- Forwarding a manually edited transfer failed the discard-after-edit test.
- Showing the trade need in both directions failed the inbound-only test.
- Selecting the first venue asset failed the unknown-asset test.
- Removing decimal precision validation failed the coin-only test.
- Converting the shortfall to a JavaScript number failed the exact-amount test.
- Fixing the draft owner to its initial value failed the wallet-change assertion.

**Not done.**

The handoff carries a destination need. The source route still requires a confirmed asset mapping and a fee quote before it can suggest how much to send. Approval review, resumable arrival and trading-credit tracking, and live route qualification remain open under #91. The Chrome check covered the staged preview. The public Soak testnet still needs the venue runtime for Q1. The UX review used the repository copy because the maintained copy was unavailable.

- TDD-red: fc92b84 | src/pages/AddFunds.flow.test.tsx | src/pages/Deposit.tsx
- TDD-red: fc92b84 | src/pages/AddFunds.flow.test.tsx | src/pages/Transfer.tsx
- TDD-red: fc92b84 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: fc92b84 | src/pages/Bridge.test.tsx | src/copy/bridge.ts

## 2026-12-09 - Iteration 30, runtime-upgrade readiness (#82)

Refs #82 (E7) and #88 (Q1). Iteration 30 started from merged PR #135 at fc32aa2. This covers the frontend runtime-upgrade requirement in the candidate plan and the testnet metadata check before account setup.

**What changed.** The exchange remembers the first verified runtime name, spec version and transaction version for its cached chain API. When the SDK replaces metadata or the connection becomes ready again, a changed identity removes the live trading controls and presents a reload button. The stop survives reconnects and returning from another route on the same API. After reloading, the app checks the network again and advises checking History before retrying an earlier action.

The journey harness now verifies the configured venue pallet and venue ID before returning a connection to code that funds development accounts. The supplied public testnet RPC and faucet are documented with a finalized metadata observation in the e2e guide.

**Red run.** At abfd29c three tests still found the live exchange after changing the verified metadata. At 73da551 remounting on the same API allowed the controls back. At 0fb6d43 a previously closed action mounted once before the changed runtime was noticed. At 2d9291c the harness tests specified a missing pallet, missing venue ID and wrong venue ID. Before adding that guard all three configurations were accepted after genesis and runtime verification.

**Green run.** 5,012 application tests in 273 files, TypeScript, repository guards and the production build passed. Chrome 159 exercised the shipping provider with a simulated API: it stopped trading, kept the stop across navigation and opened the same URL with the new verified version after an explicit page reload. The script checks include 18 journey qualification cases. The standalone whole-e2e typecheck retains six known errors in unrelated files.

The public RPC matched the operator's genesis, node and runtime at finalized block 363132. All 48 pallet names were inspected. VenueSettlement was absent. The revised read-only preflight refused that endpoint for the venue journey before account setup. No faucet call, wallet signature, transaction or deployment took place.

**Mutation probes.** Twelve deliberate breaks failed the intended tests. Eight removed a version field, the metadata listener, listener cleanup, the persistent stop, the pre-mount check or the reload action. Four disabled the venue check, defaulted a missing ID to zero, accepted a wrong ID, or removed disconnect on refusal.

**Not done.** The frontend check cannot cancel a request already sent or revoke a prompt already open in an external wallet. The Chrome drill used simulated metadata events. Repeat on a staged venue runtime upgrade with supported wallets. The public chain exists; its venue pallet, confirmed gateway/indexer, deployed frontend commit/CID and funded disposable accounts are still required for the release journey. The mainnet candidate and its financial actions remain gated on the release plan dependencies and operator authorization. The review used the repository UX notes because the maintained copy was unavailable.

- TDD-red: abfd29c | src/core/providers/public/nativeApi/provider.test.tsx | src/core/providers/public/nativeApi/provider.tsx
- TDD-red: abfd29c | src/core/providers/public/nativeApi/provider.test.tsx | src/copy/shell.ts
- TDD-red: 73da551 | src/core/providers/public/nativeApi/provider.test.tsx | src/core/providers/public/nativeApi/provider.tsx
- TDD-red: 0fb6d43 | src/core/providers/public/nativeApi/provider.test.tsx | src/core/providers/public/nativeApi/provider.tsx
- TDD-red: 2d9291c | e2e/scripts/qualification.test.mjs | e2e/scripts/verifiedChain.ts
- TDD-red: 2d9291c | e2e/scripts/qualification.test.mjs | e2e/lib/chain.ts

## 2026-12-09 - Iteration 29, independent hosting and exit qualification (#74)

Refs #74 (Q4, FC-15) and #73 (FC-16 exit drill). Started from merged PR #134 at 97d8c2d. Both feature rows remain Partial.

**What changed.** Operators can verify the EC2 site and both pin origins against one trusted release record in one command. The verifier normalizes origin identity, rejects duplicates and checks the served root, release stamp and each asset at every origin. The single-origin invocation still works. The packaging rehearsal runs the verifier against HTTP copies from the two separate offline CAR imports as well as the switched site.

A two-origin Chrome rehearsal found a testnet-specific dependency on market data while opening Trading risks. Public legal routes in the IPFS build now load before exchange providers. The browser drill blocks all requests outside the surviving origin, checks deep link and reload, confirms origin-local storage isolation and makes a practice deposit. It repeats with the two roles reversed.

**Red run.** fde5a8b added the verifier and operator CLI cases first. The multi-origin verifier was missing and the CLI tried to fetch before rejecting a duplicate origin. Both Chrome cases failed with connection refused at the second host. Once it existed, both cases recorded two unexpected gateway market requests when opening the risk page. e96443d reproduced the route mounting the exchange instead of the risk reference. e282b7c added the release rehearsal test before the two-replica verification step existed.

**Green run.** 5,004 application tests across 273 files, TypeScript, guards and production build passed. All 16 IPFS Chrome cases passed. The exit fixture also passed with the trading gateway offline and waited for a simulated finalized payment. The release tests passed in the clean release environment. An extra local run inherited hosted-only settings and was correctly rejected by IPFS profile validation.

**Mutation probes.** Six deliberate changes were caught: removing duplicate detection, dropping the second origin during iteration, discarding extra CLI arguments, restoring the mainnet-only route, serving the first peer directory twice and omitting the second peer from the verification command.

**Not done.** Live qualification still requires an operator-reviewed CID, two independently administered pins and a live wallet journey from each origin with the company host unavailable. X9 requires a halted venue testnet with an authorized wallet and observed finalized payout. The browser isolation drill used two local ports. The separate exit drill used simulated settlement. No production or testnet account was changed. The maintained upstream UX notes were unavailable; the review used the repository copy.

- TDD-red: fde5a8b | scripts/verifyReleaseHost.test.mjs | scripts/verify-release-host.mjs
- TDD-red: fde5a8b | e2e/ipfs/host-loss.spec.ts | e2e/ipfs.config.ts
- TDD-red: e96443d | src/providers/AppRouter.test.tsx | src/providers/AppRouter.tsx

## 2026-12-09 - Iteration 28, beginner usability study (#90)

PR #133 merged at `396b93d`. The [Q3 study guide](Q3-USABILITY-STUDY.md) gives Product and testers the participant prompts, moderator answer key, per-task observation record and scoring rules for demo and testnet. Chrome rehearsed the production demo, including the four core tasks, the balance question, waiting funds, cancellation and recovery from an uncertain send after reload. No application behavior changed.

No participant observations exist. Product and testers still need to run the adult sessions. Testnet qualification requires the deployment tracked under #88. Keep #90 open until observed outcomes, failures and decisions are recorded.

## 2026-12-09 - Iteration 27, accessibility and performance (#89)

Refs #89 (QUAL-2). Started from merged PR #132 at `9c6b108`. Q2 can exercise the production UI while Q1 (#88) awaits the release testnet.

**What changed.** The shared confirmation sheet keeps Tab and Shift+Tab inside while it waits with no enabled controls. Moving backward from the panel reaches the last available action. Phone header links and buttons have a minimum 44 by 44 CSS pixel target. In practice mode, focus follows a review to its heading, returns to the amount when editing, and moves to the outcome or refusal after confirmation.

A production IPFS browser test uses the keyboard to encounter a balance error, add funds, buy, sell and send them back at 320 CSS pixels with reduced motion enabled. It verifies the active element and horizontal fit. Desktop and tablet layout checks continue to cover existing behavior.

**Red run.** At 847a828 the two new Sheet tests failed and Chrome failed both header size cases. Controls measured as little as 26px wide and 31px high. At 621d01b two tests in Demo failed because review and refusal did not receive focus. Both checkpoints preceded their fixes.

**Green run.** 5,003 application tests in 273 files, application TypeScript, repository guards and the production build passed. Chrome passed all 27 layout and 14 IPFS cases. The four-task practice run used a rendered release build with synthetic balances and no wallet.

On the production /demo page, five fresh Chrome 159 contexts at 390x844, reduced motion and 4x CPU slowdown produced median first contentful paint of 144 ms (144-152), first verified Buy selection at 168 ms (167-182) and local document response start at 2 ms (2-6). The entry module measured 244,761 bytes raw and 82,382 bytes gzipped. These measures exclude venue latency, use a desktop processor and cover the entry module only. The Buy figure includes browser automation overhead. Representative-device targets remain open.

**Mutation probes.** Seven deliberate breaks were caught. Removing empty-dialog containment, reverse entry from the panel or hidden-control filtering failed the Sheet tests. Removing the phone target height failed both browser size cases. Removing focus movement to the practice heading, amount or outcome failed the corresponding Demo test.

**Not done.** Q2 remains open for real screen-reader and wallet journeys, physical phone and keyboard switching, actual 400% zoom, contrast and reduced-motion review across the remaining screens, and agreed first-paint, bundle and interaction budgets on a representative device. The local browser measurements do not qualify release performance. The review used the repository UX notes because the upstream copy was unavailable. No live account, venue or deployment was changed.

- TDD-red: 847a828 | src/ui/Sheet.test.tsx | src/ui/Sheet.tsx
- TDD-red: 847a828 | e2e/layout/header.spec.ts | src/components/layout/Header.tsx
- TDD-red: 621d01b | src/pages/Demo.test.tsx | src/pages/Demo.tsx

## 2026-12-08 - Iteration 26, testnet journey qualification (#88)

Refs #88, QUAL-1. PR #131 merged at `da6cfa0`. Item #82 depends on Q1 through Q4 and the live release gates, so Iteration 26 starts with Q1.

**What changed.** The existing release-testnet journey now has a daily GitHub Actions run at 06:17 UTC and a manual trigger on the default branch. The operator supplies a disposable deployment through the qualification-testnet environment. Each harness RPC connection checks genesis and, for scheduled runs, the expected runtime version before returning a connection to the test accounts. The summary records the harness revision, operator-reported app revision and API version, origin, node, gateway, expected chain identity, wallet type and observed browser version. Jobs run serially. Browser storage, traces and wallet state stay on the ephemeral runner.

**Red run.** The new Node suites initially failed with ERR_MODULE_NOT_FOUND for the chain guard and journey report checker. After adding the guard the workflow test still failed because the scheduled workflow was missing. The tests were committed before the implementation at 9014db3, 35d2aa6 and 826b02e.

**Green run.** All 4,999 application tests across 273 files, 98 script checks (including the 14 new tests), application TypeScript, guards and the production build passed. Playwright discovered 55 journey cases across 13 files. An additional typecheck of the whole e2e directory reported the same six errors at the same locations on merged main and on this branch.

**Mutation probes.** In a disposable copy, the identity tests caught removing each of mainnet rejection, mismatched genesis, malformed identity, disconnect and runtime version comparison. The integration test caught bypassing verification at connection creation. Workflow tests caught removing the cron and replacing execution with discovery. Report tests caught accepting a skipped, unexpected or flaky case, a runner error, zero cases, or a missing count. All 14 changes failed the intended test.

**Not done.** No operator-approved release-testnet deployment or disposable account readiness was supplied. The release job stays disabled until the operator confirms the pinned deployment. Scheduling and test discovery provide no live qualification evidence. The injected wallet does not qualify supported wallet extensions. Keep #88 open for observed runtime/API and deployment evidence, remaining failure cases, real wallets, per-feature outcomes and follow-up on failures. #81 still awaits counsel. The review used the repository UX notes because the maintained copy was unavailable.

- TDD-red: 9014db3 | e2e/scripts/qualification.test.mjs | e2e/lib/chain.ts
**December 9 handoff.** The CTO reported no reachable release target or disposable accounts. Plan to stage VenueSettlement on the public testnet under X1. A check from this workspace found neither the loopback gateway nor the RPC listening. The provisional journey was blocked before execution. A new test failed on the unconditionally scheduled job. Removing operator confirmation, the CID requirement or the indexer evidence each makes the updated test fail.

- TDD-red: 92463d2 | e2e/scripts/qualification.test.mjs | .github/workflows/testnet-journey.yml
- TDD-red: 9014db3 | e2e/scripts/qualification.test.mjs | .github/workflows/testnet-journey.yml
- TDD-red: 9014db3 | e2e/scripts/qualification.test.mjs | e2e/scripts/verifiedChain.ts
- TDD-red: 826b02e | e2e/scripts/qualification.test.mjs | e2e/scripts/verifiedChain.ts
- TDD-red: 35d2aa6 | e2e/scripts/journeyResult.test.mjs | e2e/scripts/journeyResult.mjs

## 2026-12-08 - Iteration 25, mainnet eligibility and launch content (#81)

Started from merged PR #130 at `a2a608d`. Work began ahead of the October 29 through November 11, 2027 Project slot. The CEO selected the spot sanctions rule and approved [the current orderbook](https://orderbook.polkadex.ee) as the destination for former ocex users. FC-14 remains Partial pending launch review.

The mainnet interface asks about applicable sanctions, barred parties, comprehensive territorial restrictions and acting on another person's behalf before it opens live wallet or exit routes. The answer stays in page memory and reload clears it. Help, practice and legal pages remain public. The eligibility wording draws on the [Uniswap Labs terms](https://support.uniswap.org/hc/en-us/articles/40074478311437-Uniswap-Labs-Terms-of-Service). Readers can check current [OFAC programs](https://ofac.treasury.gov/sanctions-programs-and-country-information) and [sanctions lists](https://sanctionssearch.ofac.treas.gov/).

Terms, Privacy and Trading risks are reachable while signed out, trading, in maintenance or waiting for a working RPC. The disclosures cover partial trades, uncertain replies, fees, device authority, transfers and bridges. Privacy describes the eligibility answer and the different diagnostic payloads on mainnet and testnet. Help makes these pages and the former ocex notice searchable.

- TDD-red: 73d7dd2 | src/App.home.test.tsx | src/App.tsx
- TDD-red: 43a0d26 | src/components/common/LegalLinks.test.tsx | src/components/common/LegalLinks.tsx
- TDD-red: 43a0d26 | src/components/common/RpcUnavailable.test.tsx | src/components/common/RpcUnavailable.tsx
- TDD-red: 43a0d26 | src/components/layout/AppShell.test.tsx | src/components/layout/AppShell.tsx
- TDD-red: 43a0d26 | src/components/layout/Maintenance.test.tsx | src/components/layout/Maintenance.tsx
- TDD-red: 43a0d26 | src/config/legal.test.ts | src/config/legal.ts
- TDD-red: 43a0d26 | src/pages/Help.test.tsx | src/copy/help.ts
- TDD-red: 43a0d26 | src/config/legal.test.ts | src/copy/legal.ts
- TDD-red: 43a0d26 | src/config/legal.test.ts | src/lib/routes/legal.ts
- TDD-red: 43a0d26 | src/pages/Help.test.tsx | src/pages/Help.tsx
- TDD-red: 43a0d26 | src/pages/Legal.test.tsx | src/pages/Legal.tsx
- TDD-red: 73d7dd2 | src/App.home.test.tsx | src/pages/legalRoutes.tsx
- TDD-red: 73d7dd2 | src/providers/AppRouter.test.tsx | src/providers/AppRouter.tsx
- TDD-red: e37b892 | src/providers/AppRouter.test.tsx | src/providers/AppRouter.tsx
- TDD-red: 3e03718 | src/config/legal.test.ts | src/copy/legal.ts
- TDD-red: dcc222c | src/pages/Legal.test.tsx | src/pages/Legal.tsx
- TDD-red: b066126 | src/pages/Help.test.tsx | src/pages/Help.tsx
- TDD-red: e11397d | src/providers/AppRouter.test.tsx | src/providers/AppRouter.tsx

**Red run.** The first focused Vitest run recorded 12 failures and 52 passes. The risk document, footer links and searchable answers were missing. Chrome at 320px could not find the risk link. Subsequent tests observed a direct mainnet route opening without confirmation, the answer being lost after reading Help, missing eligibility privacy and official sources, no approved ocex destination, and the public route saying it was checking the network.

**Green run.** All 4,999 tests in 273 files passed with the example environment. TypeScript, guards and the production build passed. Chrome passed all 13 IPFS cases, including opening the risk page at 320, 768 and 1280px with Markets still open. A locally built mainnet fixture exercised decline, public terms and risks without external requests, explicit acceptance, retention of the requested URL, and a fresh prompt after reload.

**Mutation probes.** All 16 deliberate changes were caught. AppRouter tests caught bypassed confirmation, an incorrect decline, a forgotten answer, public references being gated and incorrect loading text. App route registration caught a missing risks page. Maintenance, AppShell and config tests caught the loss of a maintenance link, footer links or the public risk route. Help tests caught a misdirected FAQ and former ocex link. Legal config tests caught missing report scope, regional scope, trading risks and eligibility privacy. The Legal page test caught missing OFAC sources.

**Launch review.** Counsel approval of the interim terms, privacy and risk wording remains open. The browser records a declaration for the loaded page. It performs no identity, IP-location or sanctions-list screening. Counsel and the operator still need to determine the applicable controls across the hosted interface, gateways and venue, and confirm privacy contact and provider details. The notice is in this frontend's Help. Publication on the retired site remains with its operator. The repository's UX notes were available for the review. The maintained upstream copy was unavailable for comparison.

## 2026-12-08 - Iteration 24, frontend security hardening (#80)

Started from PR #129 at `d92afd7`. The Project slot is October 15 through October 28, 2027. Work started early. [Security review record](SECURITY-REVIEW.md) lists all 12 remaining advisory IDs, evidence for wallet and origin isolation, package licences and the external decisions. FC-03 and FC-15 remain Partial.

- TDD-red: 7343b8f | scripts/browserSecurity.test.mjs | scripts/browserSecurity.mjs
- TDD-red: 7343b8f | scripts/dependencyAudit.test.mjs | scripts/dependencyAudit.mjs
- TDD-red: 7343b8f | scripts/networkProfile.test.mjs | vite.config.ts
- TDD-red: 2ba7326 | scripts/networkProfile.test.mjs | vite.config.ts
- TDD-red: 11f4b90 | scripts/securityWorkflow.test.mjs | .github/workflows/dependency-audit.yml
- TDD-red: 11f4b90 | scripts/securityWorkflow.test.mjs | .github/workflows/release.yml
- TDD-red: ebb4a10 | scripts/browserSecurity.test.mjs | scripts/browserSecurity.mjs
- TDD-red: ebb4a10 | scripts/securityWorkflow.test.mjs | .github/workflows/ci.yml
- TDD-red: 20aabef | scripts/networkProfile.test.mjs | vite.config.ts
- TDD-red: 20aabef | scripts/browserSecurity.test.mjs | scripts/browserSecurity.mjs

**Red.** The initial run failed three cases: missing browser and audit modules and Vite exposing an undeclared fixture value. A real build copied a private marker from public assets and failed its expected-rejection assertion. Workflow tests found no PR audit or tag dependency. Further tests reported a missing exception for a token fingerprint and no licence inventory step. The first GitHub layout run also failed with ENOENT for a nested HTML entry. Two focused tests reproduced that in 20aabef. The guard now verifies each HTML file Vite emits while scanning the entire output directory. The base lockfile scan returned 82 matches. During upgrades three suites could no longer import an example env file through Vite and a reused fetch mock leaked between cases. Tests now read the checked-in examples directly in Node and reset the mock for each test.

**Green.** 4,931 application tests in 273 files, TypeScript, guards and the production build passed. All 45 targeted build-profile, artifact-security and audit tests passed. Chrome passed 11 wallet-flow fixtures and 10 IPFS cases. All 12 IPFS artifact tests and all 43 release tests passed. Updated Vite, Vitest, React Router, TronWeb and compatible transitive dependencies. The same-snapshot scan now has 20 matches, including zero critical and nine high, and adds none. A strict scan intentionally exits 1. A missing database exits 127.

**Mutation probes.** Restoring the default Vite prefix exposed the fixture. Removing the build hook shipped the copied marker. Bypassing gzip or font inspection exposed the corresponding fixture. Removing either private-key or provider-token detection, or following a link, failed the respective output test. Ignoring a missing lockfile or dropping the package version from the comparison failed the audit policy tests. Removing the tag qualification dependency or the licence inventory step failed the workflow tests. A twelfth mutation forced a root-only HTML entry and failed the nested-entry test. All probes used disposable copies.

**Review.** No advisory has been accepted. Independent security review, K1 (#99), real wallet and deployed-origin qualification, and distribution licence review remain open under #80. Operations still owns the live work on #79.

## 2026-12-08 - Iteration 23, operations (#79)

Started from merged PR #128 at `3fed10d`. The project slot for P0 #79 is
October 1 through October 14, 2027. Work started early. FC-15 remains Partial.

The [operations runbook](../deploy/OPERATIONS.md) covers six alert signals and
owners, the public status document, mainnet diagnostic retention, maintenance
and RPC recovery. A read-only monitor checks the served homepage, gateway, RPC
and indexer. Private rate-limit and sponsor-float samples supply the other two
signals. The strip labels stale or foreign data as unknown. The mainnet
reporting transport sends only fixed error classes with an event ID and time.
The proposed mainnet retention period is 14 days and requires provider confirmation.

Fresh sessions probe up to two RPCs, including genesis, venue, syncing and
finality. On a live disconnect the app withdraws the signing API. The user can
reload for a new check. A new session authenticates and reads current state.
Both probes failing keeps wallets closed and leaves recovery, help and legal
accessible. The monitor and browser rehearsals used fixtures.

- TDD-red: f2f6ab5 | scripts/taggedRelease.test.mjs | scripts/tagged-release.mjs
- TDD-red: f2f6ab5 | src/components/common/ConnectionBanner.test.tsx | src/components/common/ConnectionBanner.tsx
- TDD-red: f2f6ab5 | src/components/common/ConnectionBanner.test.tsx | src/components/common/ServiceStatus.tsx
- TDD-red: f2f6ab5 | src/components/common/ConnectionBanner.test.tsx | src/copy/shell.ts
- TDD-red: f2f6ab5 | src/config/envKeys.test.ts | src/config/envKeys.ts
- TDD-red: f2f6ab5 | scripts/networkProfile.test.mjs | src/config/networkProfile.ts
- TDD-red: f2f6ab5 | src/main.test.tsx | src/main.tsx
- TDD-red: f2f6ab5 | src/lib/sentry.test.ts | src/lib/sentry.ts
- TDD-red: f2f6ab5 | src/core/providers/public/nativeApi/provider.test.tsx | src/core/providers/public/nativeApi/provider.tsx
- TDD-red: f2f6ab5 | src/core/utils/orderbookService/venue/sessionRpc.test.ts | src/core/utils/orderbookService/venue/sessionRpc.ts
- TDD-red: f2f6ab5 | src/core/utils/orderbookService/venue/serviceRpc.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 721ea01 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 18272a6 | src/components/common/RpcUnavailable.test.tsx | src/components/common/RpcUnavailable.tsx
- TDD-red: 18272a6 | src/config/networkProfile.test.ts | src/config/networkProfile.ts

Red observations at `f2f6ab5`: the strip never fetched service status, rich
diagnostic fields left the transport, the fallback selector and monitor were
missing, and a disconnected API remained available. The actual Vite/release
entry points dropped or refused new configuration and accepted missing mainnet
reporting. At `721ea01` a stale homepage stayed green, a syncing node won,
a stored login survived a provider switch, and the closure test failed with
maintenance off. At `18272a6` two rejected probes still opened the service and
a malformed primary produced a generic URL error. Copy tests flagged jargon.

Green: 4,931 frontend tests in 273 files, strict TypeScript, all repository
guards, web build, 24 build-profile tests, 23 Node release tests and 20
Python release/operations tests. Chrome passed the maintenance drill and all
10 static checks after reopening. The maintenance drill reached the canonical
terms URL and direct exit. The pending cancel retained its ID across an RPC
change, made a fresh auth challenge and sent zero duplicate cancellations.

| Deliberate mutation | Test that failed |
| --- | --- |
| Accept old status | Missing status for stale data |
| Trust a different venue's status | Missing status for wrong venue |
| Omit the incident strip when the local API is healthy | Announces an outage |
| Forward a rich diagnostic envelope on mainnet | Mainnet error counts exclude arbitrary text |
| Skip the secondary RPC | Bounded silent primary |
| Skip identity checks | Refuses both mismatched nodes |
| Accept a syncing RPC | Moves past a syncing node |
| Use the persisted login after changing RPCs | Reauthenticates and keeps pending writes |
| Open the wallet after selection fails | Both rejected RPCs stay away from the wallet |
| Accept a late ready callback after disconnect | Removes signing API immediately |
| Permit identical primary and secondary | Refuses a second spelling of the primary |
| Allow missing mainnet reporting | Requires a public DSN on a mainnet tag |
| Skip the served homepage hash | Wrong homepage pages web operations |
| Accept stale private samples | Missing private samples produce unknown |
| Compare the sponsor balance as a float | Base-unit threshold above the safe integer range |

Self-review uncovered the persisted login, a green stamp on a broken site and
the failure path that still started a wallet. All three now have regression
tests. The repository UX copy was used. Its external maintained copy was
unavailable for comparison. Operations owns live paging, threshold and
retention settings, provider qualification and the beta rehearsal under #79.

## 2026-12-08 - Iteration 22, release engineering and hosting (#78)

Started after PR #127 merged at `ca4e90f`. The project slot is September 17
through September 30, 2027. Work on its sole P0 item started early. FC-15
remains Partial pending live EC2, independent pins, DNSLink and rollback.

Two clean checkouts build the same tag. CI compares the byte manifests, CAR
and release records, then imports the CAR on two offline Kubo nodes, reads
the whole site through each and rehearses an nginx promotion and rollback.
The EC2 switch rehashes the staged directory, checks two different recursive
pin peers, switches the Cloudflare DNSLink record and the web root and checks
all authoritative answers. The release operator retains the previous CID.
[Operator instructions](../deploy/README.md) include qualification and recovery.

- TDD-red: 682f6ab | scripts/taggedRelease.test.mjs | scripts/tagged-release.mjs
- TDD-red: 682f6ab | scripts/verifyReleaseHost.test.mjs | scripts/verify-release-host.mjs
- TDD-red: ef2afe4 | scripts/taggedRelease.test.mjs | vite.config.ts
- TDD-red: 9b4b0e6 | scripts/taggedRelease.test.mjs | vite.config.ts
- TDD-red: 2ee2be4 | scripts/taggedRelease.test.mjs | scripts/tagged-release.mjs

| Red checkpoint | Test and observed failure |
| --- | --- |
| `682f6ab` | The tagged-release and host-verification Node tests could not run the missing modules. The deployment switch tests could not import the missing Python switch. |
| `2db5dff`, `96b34bc` | First deployment and interrupted rollback also failed at switch import. The static-route test failed reading the missing nginx release locations. |
| `ef2afe4` | Two actual builds of the same tag produced different Bridge chunks and CIDs. The build-option test found no deterministic CommonJS setting. Both credential-bearing URL fixtures also passed packaging before the fix. |
| `9b4b0e6` | A second repeat on the submitted commit differed. Vite chose the emitter library's ESM wrapper or its CommonJS file depending on which consumer resolved it first. With an ESM consumer first, the resolver regression returned index.mjs instead of index.js. |
| `5c12bc4` | Five Cloudflare tests failed because the provider adapter and authoritative confirmation function were missing. |
| `2ee2be4` | The static packager accepted all three server proxy/faucet settings. |

Local green run: 4,897 tests in 270 files, strict TypeScript, repository
guards, web build, 21 Node release tests, 14 Python tests and 10 Chrome static
checks. Six clean checkouts at `5ff42ea` produced the same 35-file
release and CAR, CID `bafybeide5erxmmod5fm2almffmabilfec4tl47vh2oh2eqwmw5cede75gu`.
Both offline nodes traversed it, the loopback host passed byte verification and
the previous fixture was served after rollback. The stamped source changes the
CID on later commits. The workflow publishes the receipt for its exact head.

Twelve deliberate mutations ran in disposable checkouts. Each failed:

| Mutation | Test that caught the break |
| --- | --- |
| Accept unequal release records | Two packages for one tag agree |
| Ignore version mismatch | Tag packaging refuses version |
| Allow unreviewed configuration | Tag packaging refuses private profile key |
| Allow a server-only proxy | Tag packaging refuses server proxy in static profile |
| Disable deterministic CommonJS loading | IPFS release uses deterministic CommonJS initialization |
| Remove the emitter entry pin | IPFS resolves the emitter consistently and preserves nested versions |
| Skip HTTP file hashing | Refuses changed served bytes at the root |
| Admit two copies of the same pin peer | Two recursive pins need different peer IDs |
| Overwrite a changed DNS record | Refuses stale or ambiguous records |
| Accept agreement from just one nameserver | Checks all authoritative answers |
| Skip the EC2 symlink replacement | Switch, retry and one-command rollback |
| Drop the legacy route fragment | Static release preserves hash routes |

Self-review found the nondeterministic bridge chunk and the need to reject
server-only proxy settings in a static profile. The repository UX reference
was available. Refresh it against the maintained copy before live release.
Operations still needs to supply the reviewed public network profile,
independently operated hosts and live qualification evidence under #78.

## 2026-12-07 - Iteration 21, network profiles (#76, #85)

Started after PR #126 merged at `0bb87e2`. Project Iteration 21 is the
September 3 through September 16, 2027 slot. Both P0 issues were started early.

`NETWORK` selects one settlement profile for web and static builds. Mainnet
validates the registered genesis, token and address format and rejects local
endpoints, faucet settings and development accounts. The shell hides the faucet
and the testnet bridge. Every signed gateway write checks an unsigned challenge
before signing. The chain adapter checks the RPC genesis and pallet venue before
reads and transaction construction, including after reconnect. Existing market
metadata, existential deposits and quote-unit device limits still use their
chain and market inputs.

The browser scopes remembered accounts, review shortcuts, history and encrypted
keys by genesis and venue. Private alerts are also bound to their funding account. A late order notice returns to the wallet that started it. It retains the original testnet's encrypted store
on that deployment. Unscoped remembered accounts require a fresh selection.
Order and cancel journals, pending devices, funding and backup drafts already
bind the user's applicable account, genesis and venue.

- TDD-red: f553783 | scripts/networkProfile.test.mjs | src/config/envKeys.ts
- TDD-red: f553783 | scripts/networkProfile.test.mjs | src/config/networkProfile.ts
- TDD-red: f553783 | src/config/networkIsolation.test.ts | src/config/activeNetwork.ts
- TDD-red: d7c324b | src/config/networkPresentation.test.ts | src/config/brand.ts
- TDD-red: f553783 | src/config/networkIsolation.test.ts | src/core/providers/user/profile/localstore.ts
- TDD-red: f553783 | src/config/networkIsolation.test.ts | src/lib/faucet/api.ts
- TDD-red: f553783 | src/config/networkIsolation.test.ts | src/lib/indexer/idbStore.ts
- TDD-red: f553783 | src/config/networkIsolation.test.ts | src/lib/trade/orderReviewPreference.ts
- TDD-red: f553783 | src/config/keyringScope.test.ts | src/config/keyringScope.ts
- TDD-red: f553783 | src/config/keyringScope.test.ts | src/providers/NetworkAccounts.tsx
- TDD-red: f553783 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: f553783 | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: d7c324b | src/config/networkPresentation.test.ts | src/config/wagmi.ts
- TDD-red: f553783 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: f553783 | src/core/utils/orderbookService/venue/service.test.ts | src/venue/session.ts
- TDD-red: f553783 | src/venue/sponsor.test.ts | src/venue/sponsor.ts
- TDD-red: 755b15e | src/providers/Providers.test.ts | src/providers/Providers.tsx
- TDD-red: 755b15e | src/venue/rest.test.ts | src/venue/rest.ts
- TDD-red: 755b15e | src/core/helpers/getAddressFromMnemonic.test.ts | src/core/helpers/getAddressFromMnemonic.ts
- TDD-red: 755b15e | src/core/utils/orderbookService/venue/chain.test.ts | src/core/utils/orderbookService/venue/chain.ts
- TDD-red: 2503531 | src/core/providers/public/nativeApi/provider.test.tsx | src/core/providers/public/nativeApi/provider.tsx
- TDD-red: 2503531 | src/core/providers/public/nativeApi/provider.test.tsx | src/core/providers/public/nativeApi/reducer.ts
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/public/settings/actions.ts
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/public/settings/constants.ts
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/public/settings/context.tsx
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/public/settings/helpers.ts
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/public/settings/provider.tsx
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/public/settings/reducer.ts
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/public/settings/types.ts
- TDD-red: 9c47083 | src/core/providers/public/settings/notificationIdentity.test.tsx | src/core/providers/user/profile/provider.tsx

Red runs: all 20 Vite profile cases failed. Four signing paths accepted a
switched venue with a warm session. Account selection and quick review crossed
network boundaries. The default wallet exposed eight development signers by
address. The RPC prepared calls and reported exit status for the wrong venue,
and the native API provider kept an old connection after a mismatch. An additional
review found private trade alerts were visible after switching wallets. Both alert
isolation cases failed before the fix.

Green runs: 4,897 tests across 270 files, TypeScript, all repository guards,
20 build-profile cases, 12 IPFS artifact cases and 66 script cases. Chrome
passed all 25 layout, 11 wallet and 10 IPFS cases. Built the web and verified
IPFS packages. A separate mainnet production build rendered the disabled bridge
and omitted Test tokens with all external services blocked.

Mutation probes: removing the mainnet genesis check failed two build cases.
Retaining development pairs failed the mainnet wallet test. Removing the venue
from browser storage failed both account/review and history isolation.
Dropping the gateway venue comparison failed the four warm-session write
cases. Routing late notifications to the currently displayed wallet failed the
account-switch test. These changes ran in a disposable copy.

FC-15 stays partial. Mainnet runtime and venue identity (X1), gateway and RPC
operations (X2), and history endpoint (X4) need deployment-owner confirmation
and live qualification. No funds moved and no mainnet release was published.

## 2026-12-07 - Iteration 20, journey help and chart coverage (#84, #66, #83)

Started early after PR #125 merged at `ebda569`. Project Iteration 20 follows the
existing 14-day cadence, August 20 through September 2, 2027. All three Sprint
20 milestone issues are assigned. The dates are board slots, not release dates.

P0 #84 gives nine plain-language answers for setup, permissions, adding, held
coins, price limits, waiting trades, sending, bridging and recovery. The shared
shell opens the relevant answer in a separate tab, preserving drafts. Help
loads outside the live providers, searches titles and answers, recognises
common support terms and can reset to every topic. The recovery answer links
to local key restore and the independent exit as separate actions. Support
details are built locally from the linked topic, hosting mode and browser's
connection flag. The user sees the exact text before copying. Clipboard denial
leaves that text available for manual copying.

P1 #66 adds the first observed candle time in UTC and a price-free mark per
internal gap. The selected interval determines spacing. A later poll containing
the missing bars removes the gap. A very long gap costs one mark. Timestamps
outside the JavaScript date range are discarded before display. No elapsed-time
metric is inferred from the spacing or from the length of a session.

### Test-first evidence

- TDD-red: 71a173c | src/lib/routes/appPaths.test.ts | src/lib/routes/appPaths.ts
- TDD-red: 71a173c | src/pages/Help.test.tsx | src/providers/AppRouter.tsx
- TDD-red: 71a173c | e2e/ipfs/independent.spec.ts | src/providers/AppRouter.tsx
- TDD-red: 71a173c | src/components/layout/AppShell.test.tsx | src/components/layout/AppShell.tsx
- TDD-red: 71a173c | src/components/layout/AppShell.test.tsx | src/components/common/HelpLink.tsx
- TDD-red: 71a173c | src/pages/ExitRecovery.test.tsx | src/pages/ExitRecovery.tsx
- TDD-red: 71a173c | src/copy/help.test.ts | src/copy/help.ts
- TDD-red: 71a173c | src/pages/Help.test.tsx | src/pages/Help.tsx
- TDD-red: 540e1e5 | src/pages/Help.test.tsx | src/pages/Help.tsx
- TDD-red: 540e1e5 | src/pages/Help.test.tsx | src/copy/help.ts
- TDD-red: 3317f92 | src/pages/Help.test.tsx | src/pages/Help.tsx
- TDD-red: 3317f92 | src/pages/Help.test.tsx | src/copy/help.ts
- TDD-red: 7298df7 | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: 7298df7 | src/components/trading/PriceChart.test.tsx | src/copy/tradeView.ts
- TDD-red: 7298df7 | src/lib/chart/udf.test.ts | src/lib/chart/udf.ts

Red runs before implementation:

- Help, routing and context tests: 18 failed, 15 passed, plus an unresolved
  shared copy deck. The live exchange mounted for /help. Topic headings, search,
  support controls and contextual links were absent. Chrome could not find the
  waiting-trade answer on a nested static release with remote calls blocked.
- Follow-up vocabulary and copy tests: 7 failed, 3 passed, including missing
  results for permissions, recovery, deposit and withdraw. The two-path restore
  test then failed on the missing link to restore the local trading key.
- Candle and parser tests: 3 failed, 50 passed. No first-time label existed,
  two adjacent rendered rows concealed a large gap, and an unusable timestamp
  survived parsing.

Mutation probes, each restored:

- Wrong help route, removed registered path, removed shell link, reversed the
  transfer direction, same-tab navigation, removed the exit help link: caught
  by the Help, appPaths, AppShell and ExitRecovery cases respectively.
- Removed backup-file wording, disabled text matching, kept the previous search
  on reset, dropped the withdraw alias, removed the restore link: caught by
  the copy-deck recovery, cross-topic search, reset, vocabulary and separate
  recovery path checks.
- Copied the raw topic parameter, wrote to the clipboard during preview, and
  reported success after a denied copy: each failed its reviewed-details or
  denied-copy test. The browser test also checks hash links and static hosting.
- Suppressed gap markers (two failures), used one hour at every resolution,
  labelled the last candle as the first, replaced the gap explanation and
  accepted an out-of-range timestamp: all caught by PriceChart or parseUdf.

Green after restoring all 19 probes: Node 22, TypeScript clean, 4,865 Vitest
checks in 263 files, 66 script checks and 12 IPFS artifact tests. All guards,
the production build and static package verification passed. Chrome passed
25 layout, 11 wallet/draft and 10 IPFS cases, including the external-service
block on nested help. Vite retains the existing chunk-size warning.

Self-review: a bridge arrival and tradable funds are separate steps. The
browser connection flag describes the browser alone. A missing candle gives
no reason for the gap. #66 still needs verified longer-range coverage from
B4 or X8. #83 remains blocked on the one-balance Funds view (#60) and an
approved USD price source with timestamps (X8). No price or endpoint was
assumed. Independent review and beginner qualification under #90 remain open.
The maintained UX learnings file was unavailable for comparison. The in-repo
copy was used; obtain the maintained copy from Ajeesh before release.

## 2026-12-07 - Iteration 19, independent exit recovery (#73)

PR #124 merged at `940d9ab` with both checks passing. The August 6 to 19,
2027 Project iteration started early at the CEO's request. P0 #73 advances
FC-16. Funds and the maintenance notice link to the same independent screen
as a direct hosted visit to `/exit` or a static visit to `#/exit`.

The page uses the configured settlement RPC and checks its genesis and venue
ID. The gate, snapshot summary, deposit logs and prior exit payments for each
lookup come from the same finalized head. Users can fetch the ledger from the
archive named on chain or select the indicated file from another copy. Both
paths verify its root. The review shows the beneficiary, asset, exact amount
and estimated native fee in smallest units. Only explicit confirmation enables
the chosen wallet. Eligibility, amount and fee are checked again before sending.
A finalized success and matching Exited event supply the paid amount. A lost
reply leaves the transaction hash available and requires a manual check.

Runtime evidence covers the pallet's exit call, the two paid markers and the
Exited event on the audited venue branch. The official vector includes separate
leaf and deposit entitlements and a deposit-only exit.
[Pallet implementation](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/pallets/venue-settlement/src/lib.rs#L2294-L2379)
and [published vectors](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/docs/exit-proof-vectors.json).

### Test-first evidence

- TDD-red: 2e00561 | src/providers/AppRouter.test.tsx | src/providers/AppRouter.tsx
- TDD-red: 2e00561 | e2e/ipfs/independent.spec.ts | src/providers/AppRouter.tsx
- TDD-red: 2e00561 | src/lib/routes/appPaths.test.ts | src/lib/routes/appPaths.ts
- TDD-red: 2e00561 | src/components/layout/Maintenance.test.tsx | src/components/layout/Maintenance.tsx
- TDD-red: 2e00561 | src/pages/Funds.test.tsx | src/pages/Wallet.tsx
- TDD-red: 2e00561 | src/pages/ExitRecovery.test.tsx | src/pages/ExitRecovery.tsx
- TDD-red: 2e00561 | src/pages/ExitRecovery.test.tsx | src/copy/exitRecovery.ts
- TDD-red: 2e00561 | src/core/utils/orderbookService/venue/exitRecovery.test.ts | src/config/exit.ts
- TDD-red: 2e00561 | src/core/utils/orderbookService/venue/exitRecovery.test.ts | src/core/utils/orderbookService/venue/exitRecovery.ts
- TDD-red: 2e00561 | src/core/utils/orderbookService/venue/exitSigner.test.ts | src/core/utils/orderbookService/venue/exitSigner.ts
- TDD-red: 2e00561 | src/core/utils/orderbookService/venue/exitReceipt.test.ts | src/core/utils/orderbookService/venue/exitReceipt.ts
- TDD-red: 2e00561 | src/venue/chain.test.ts | src/venue/chain.ts
- TDD-red: b08ad1b | src/venue/chain.test.ts | src/venue/chain.ts
- TDD-red: b49199d | src/venue/chain.test.ts | src/venue/chain.ts
- TDD-red: b49199d | src/core/utils/orderbookService/venue/exitRecovery.test.ts | src/config/exit.ts
- TDD-red: b49199d | src/core/utils/orderbookService/venue/exitRecovery.test.ts | src/core/utils/orderbookService/venue/exitRecovery.ts
- TDD-red: b49199d | src/core/utils/orderbookService/venue/exitSigner.test.ts | src/core/utils/orderbookService/venue/exitSigner.ts
- TDD-red: b49199d | src/pages/ExitRecovery.test.tsx | src/pages/ExitRecovery.tsx
- TDD-red: b49199d | src/pages/ExitRecovery.test.tsx | src/copy/exitRecovery.ts
- TDD-red: 06eb65b | src/pages/ExitRecovery.test.tsx | src/pages/ExitRecovery.tsx
- TDD-red: 06eb65b | src/venue/exit.test.ts | src/venue/exit.ts

| Behavior | Observed red | Deliberate changes and detecting tests |
|---|---|---|
| Reach the page without trading | Four suites could not import the new modules. Hosted and static visits mounted the fallback, the path check returned false, and both entry links were missing. Packaged Chrome could not find the recovery heading. | Changing the route, path registry, Funds destination or maintenance destination failed the corresponding router, path and component tests. |
| Identity and eligibility | The pinned reads fetched a new head. Unreadable disputes, an unknown base and malformed halt data returned usable records. The hosted RPC alias returned no network. A hold found during review lost its reason. | Changing the head, defaulting the base or dispute count, accepting malformed halt data, omitting genesis or venue checks, or ignoring a hold failed chain and adapter tests. Dropping the hosted RPC alias or ID bound failed the config cases. Hiding a new hold failed the screen test. |
| Proof and amount | The adapter and archive-file helper were absent. An oversized prior-payment ID was accepted. The filename disappeared on Back and the screen did not identify the required snapshot file. | Skipping the root check, including archive credentials, dropping reserved funds, reversing the deposit cutoff, conflating paid markers, accepting an oversized marker, attaching a proof to a deposit-only exit, or removing proof siblings failed the vector and adapter cases. Hardcoding the filename or displayed snapshot failed the path and screen tests. Remounting the file input failed the Back case. |
| Wallet review and send | The signer and review screen were missing. A mixed-address wallet threw before finding the selected beneficiary. The first copy deck failed seven readability checks. | Requesting a wallet during the quote, accepting a different beneficiary, rejecting another address family, ignoring a changed root, amount or fee, skipping the post-signing check, or broadcasting twice failed signer and adapter tests. Showing a late lookup or calling a failed lookup empty failed the screen tests. |
| Receipt | There was no receipt observer. In the browser drill at `923a656`, an offline RPC left the address input unavailable until the fixture settlement node was connected. | Accepting a different hash, phase, beneficiary, asset, snapshot or duplicate event failed receipt tests. Reporting inclusion as payment failed both the timer test and the Chrome drill. Shortening the observation window or misclassifying a finalized dispatch failure failed receipt tests. Showing a made-up payment amount or rewriting an unknown receipt as paid failed the screen tests. |

Validation used Node 22 and the example configurations. TypeScript passed, all
4,786 Vitest cases in 261 files passed, and all 46 unit/component mutation
probes plus the Chrome finality probe were caught. Guards, the hosted build,
66 script tests and 12 IPFS artifact tests passed. Chrome passed 25 layout,
11 wallet/draft and 9 packaged IPFS tests. The production build retains its
existing chunk warnings.

The Chrome drill used the published ledger and simulated wallet and settlement
node, with all external requests blocked. The packaged IPFS test used the real
connection code with the node offline. X9 still requires the venue team to
supply a halted testnet for a real wallet payment with the trading gateway
offline. Record the transaction, finalized block and paid balance there.
Keep #73 and FC-16 open for that drill and independent review. The repository
UX learnings were available. Ajeesh's maintained copy is needed before release.

## 2026-12-07 - Iteration 18, Advanced trading speed (#69)

PR #123 merged at `9fda426` with both checks passing. Started the July 23 to
August 5, 2027 Project iteration early at the CEO's request. P1 #69 advances
FC-12. The history tabs use the available recent orders and trades. Complete
history coverage still depends on B3 (#64).

On screens at least 1280px wide, Buy and Sell have separate drafts. Focus or
B/S selects the side that receives the next keyboard command. Enter follows
that form's existing review and signing path. Esc clears the selected draft.
Arrow keys move between book prices. Enter on a price selects it. Controls,
typing and dialogs keep their own key handling.

The 1x book uses the live feed. At 10x and 100x the display requests up to 200
levels every 30 seconds in a separate cache. It groups in integer venue ticks,
rounds bids down and asks up, and sums exact sizes before limiting the display.
Order sizing and review still use the execution book.

The tabs under the chart show waiting trades, recent orders, recent trades and
funds. Advanced offers a separate confirmed action across all markets. Its
preview counts waiting orders and explains what the venue will cancel on
receipt. The result uses the count in the signed operation's reply, including
zero or a count smaller than the preview. A missing count directs the trader
back to waiting orders. [Venue API, bulk cancel](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/docs/engine/api.md#L436-L462)

### Test-first evidence

- TDD-red: d5c3007 | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: d5c3007 | e2e/tests/13-wallet-draft.spec.ts | src/pages/Trade.tsx
- TDD-red: d5c3007 | src/pages/Trade.pro.test.tsx | src/components/trading/OrderbookSide.tsx
- TDD-red: d5c3007 | src/pages/Trade.pro.test.tsx | src/pages/History.tsx
- TDD-red: d5c3007 | src/pages/Trade.pro.test.tsx | src/pages/Wallet.tsx
- TDD-red: d5c3007 | src/pages/Trade.pro.test.tsx | src/copy/terminal.ts
- TDD-red: d5c3007 | src/components/trading/AllMarketsCancel.test.tsx | src/components/trading/AllMarketsCancel.tsx
- TDD-red: d5c3007 | src/core/hooks/useBookLevels.test.tsx | src/core/hooks/useBookLevels.ts
- TDD-red: d5c3007 | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCancelAllOrders.ts
- TDD-red: d5c3007 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: d5c3007 | src/lib/trade/advancedSizing.test.ts | src/lib/trade/advancedSizing.ts
- TDD-red: 4b541df | src/ui/index.test.tsx | src/ui/index.tsx
- TDD-red: 4b541df | src/components/trading/AllMarketsCancel.test.tsx | src/components/trading/AllMarketsCancel.tsx
- TDD-red: 486a373 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 486a373 | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: 486a373 | e2e/tests/13-wallet-draft.spec.ts | src/copy/terminal.ts

| Behavior | Observed red | Deliberate changes and detecting tests |
|---|---|---|
| Book depth and grouping | The venue received depth 20 for a request for 200. The deep hook and grouping function were absent. There was no grouping control. | Change the endpoint depth, share the execution cache, stop polling, or request 20 from the hook. Service and hook tests caught each. Round asks down, replace the sum, ignore 100x or accept off-tick input. Sizing tests caught each. The off-tick probe first survived because the sample was also fractional per lot. A whole-unit price between two venue ticks caught it on replay. |
| Display and keyboard | The group selector was absent, arrows left focus on the ask, and S never selected Sell. A custom switch later lost its draft on Esc. | Force 1x, hide an error or pending read, clear a picked price, remove the row marker or reverse arrow direction. Trade.pro caught each. Remove typing, custom-control, modifier or repeat protections, break B, S, clearing or submission. Trade.drafts caught each. |
| Two forms | Chrome could not find separate Buy and Sell groups at 1280px or identify the active keyboard side. | Stack the columns, ignore form focus, move the breakpoint by one pixel or mark the other side active. The wallet/draft browser test caught each. The focus change survived until the test checked the indicator immediately after focusing Buy from Sell. |
| Tabs and cross-market rows | Order history was absent. A market-specific decimal scale rounded another pair's 0.000003. The all-market count skipped a waiting row missing its market. | Swap history panels, suppress Funds, claim full coverage, include a closed order, exclude an order lacking market metadata, reuse the current market's precision or show stale controls after a failed read. Trade.pro caught each. |
| Cancellation scope and receipt | The account-wide component was absent and the mutation returned undefined. A recovered read could reopen an earlier confirmation. Existing modal controls had no dialog role. | Send a market instead of the explicit global request, substitute a constant count, accept another scope's receipt, turn a missing count into zero or widen a blank market. The venueWrites tests caught each. Send a scoped action on confirmation, report the preview count, swallow failure or retain an expired confirmation. Component tests caught each. Removing the modal role failed its accessibility test. |

The full suite passed 4,718 tests in 257 files. TypeScript, guards, 66 script
tests, 12 package tests, hosted and IPFS builds, and IPFS verification passed.
Chrome passed 25 layout, 10 wallet/draft and eight static-release tests.
All 43 deliberate mutations were caught and restored. Browser data and wallet
interactions used fixtures. Independent review and live qualification of order
entry, fills and bulk cancellation remain open. The maintained UX file was
unavailable locally. Ask Ajeesh for the current copy before release.

## 2026-12-07 - Iteration 17, Home (#61)

PR #122 merged at `9ec4703` with verify and layout passing. Started the July 9
to July 22, 2027 Project iteration early at the CEO's request. P1 #61 advances
FC-11. P1 #52 still depends on X14. The [venue ticker implementation](https://github.com/Mitrio-Exchange/mitra-venue/blob/d36488f821a916600e412c1cffe37564d8cd8aab/engine/venue-engine/src/gateway/stream.rs#L251-L262)
and section 12 of the API specify bid, ask, last price and last lots. Daily
change and volume require a covered 24-hour window from the venue.

Home opens at `/`. Anyone can read last prices and choose a listed pair to buy.
A connected account also sees wallet, available and held funds by coin, waiting
orders, unfinished transfers and links to resolve locally saved attempts.
Each read has its own loading or unavailable state. The four main destinations
are shared across screen widths. On a narrow phone the tabs wrap at large text.

### Test-first evidence

- TDD-red: d9dd404 | src/App.home.test.tsx | src/App.tsx
- TDD-red: d9dd404 | src/pages/Home.test.tsx | src/pages/Home.tsx
- TDD-red: d9dd404 | src/pages/Home.test.tsx | src/copy/home.ts
- TDD-red: d9dd404 | src/lib/routes/nav.test.ts | src/lib/routes/nav.ts
- TDD-red: d9dd404 | src/lib/routes/nav.test.ts | src/copy/terms.ts
- TDD-red: d9dd404 | src/lib/routes/appPaths.test.ts | src/lib/routes/appPaths.ts
- TDD-red: d9dd404 | src/components/layout/AppShell.test.tsx | src/components/layout/AppShell.tsx
- TDD-red: d9dd404 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/venue/mapping.ts
- TDD-red: d9dd404 | src/core/utils/orderbookService/venue/mapping.test.ts | src/core/utils/orderbookService/types.ts
- TDD-red: d9dd404 | src/core/hooks/useMarkets.test.tsx | src/core/hooks/useMarkets.ts
- TDD-red: d9dd404 | src/core/hooks/useFunds.test.tsx | src/core/hooks/useFunds.ts
- TDD-red: d9dd404 | src/core/hooks/venueFunds.test.tsx | src/core/hooks/useTransactions.ts
- TDD-red: 290aec8 | e2e/layout/header.spec.ts | src/components/layout/Header.tsx
- TDD-red: 290aec8 | src/pages/Home.test.tsx | src/pages/Home.tsx
- TDD-red: 290aec8 | src/pages/Home.test.tsx | src/copy/home.ts
- TDD-red: 290aec8 | src/core/hooks/useFunds.test.tsx | src/core/hooks/useFunds.ts
- TDD-red: 5a3cdf2 | e2e/ipfs/independent.spec.ts | src/components/layout/AppShell.tsx

| Behavior | Failure before the fix | Deliberate changes and tests that caught them |
|---|---|---|
| Home route and navigation | The root redirected to Markets, the route check returned false, and the first destination was Markets. | Restore the redirect, remove the root from recognised paths, drop Home from shared navigation or omit the first mobile tab. The App, appPaths, nav and AppShell tests caught each change. |
| Public prices and Buy | Home failed to import. The exact price was undefined and the market list returned the numeric value. | Mount private data when signed out, preselect the first pair, buy or link to the wrong pair, turn an unknown price into zero, hide price loading or ignore a failed or empty catalogue. Home tests caught all eight. Rounding the mapped price or using only its numeric fallback failed mapping and useMarkets tests. |
| Holdings | A confirmed absent asset lacked exact zero fields. An empty market list hid known funds, and the asset read state was undefined. | Round reserved funds, copy free funds into the reserved field, lose confirmed zero, invent a zero for a legacy row, ignore a failed coin catalogue, tie account data to the market list or show stale trading balances. Mapping, public balance record, useFunds and Home tests caught each change. |
| Activity | Home was missing and independent transfer read flags were undefined. | Show stale orders or transfers, share their loading flags, include a completed send, hide an unknown send, link to the wrong transfer or order tab, load orders without a device key, ignore saved trade/add attempts or swap the empty wording. Home and venueFunds tests caught these changes. The device-key probe first survived. An explicit assertion on the hidden order caught it on replay. |
| Layout and keyboard | At 768px the connected header controls wrapped by 42px. At 320px and 200% text the Markets label extended outside its tap target. | Restoring wider tablet spacing failed the header row test. Restoring fixed four-column tabs failed the large-text tap target test. A browser run also selected a listed pair by keyboard and opened its Simple Buy tab. |

Local checks passed 4,680 unit and component tests in 255 files, TypeScript,
the repository guards, 66 script tests, 12 package tests and both builds.
The static package verified all 32 files. Chrome passed 25 layout, nine
wallet/draft and eight static-release checks. All 34 deliberate changes in the
table were caught and restored. The browser account and venue data were fixtures.
Live qualification and independent review remain open. The maintained UX file
was unavailable locally. Ask Ajeesh for the current copy before release.

## 2026-12-07 - Iteration 16, signed trade records (#65)

PR #121 merged at `78cc8f7` with verify and layout passing. Started the
June 25 to July 8, 2027 Project iteration early at the CEO's request.
P0 B4 remains in progress. The venue format and its vector are available
at the same revision as the frontend codec. The testnet handler is still a
dependency. The tracked configurations have no venue indexer URL.

History now identifies recent orders and trades whose network record the app
has not checked. Each exported row carries the same status. An empty recent
window says what was searched.

The verifier consumes the official file, checks its root against a supplied
finalised operator summary, and decodes all five record types. Trade merge
checks each indexed field, snapshot and acceptance block against the signed
fill before marking the row proven. A fresh revocation read is also required.
A revoked fill remains visible in the merged list. Matching the root establishes
inclusion in that snapshot. It cannot establish irrevocable settlement.

### Test-first evidence

- TDD-red: 297dc25 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/outcomes.ts
- TDD-red: 297dc25 | src/lib/indexer/merge.test.ts | src/lib/indexer/merge.ts
- TDD-red: 297dc25 | src/venue/scale.test.ts | src/venue/scale.ts
- TDD-red: 297dc25 | src/venue/codec.test.ts | src/venue/codec.ts
- TDD-red: 297dc25 | src/venue/exit.test.ts | src/venue/exit.ts
- TDD-red: 297dc25 | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 297dc25 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: ae8ee16 | src/lib/indexer/outcomes.test.ts | src/lib/indexer/outcomes.ts
- TDD-red: ea6080e | src/pages/History.test.tsx | src/copy/history.ts

| Behavior | Observed red | Restored mutation and detecting test |
|---|---|---|
| Whole file and exact values | The outcomes module and reader position were missing. | Allow governance recovery, change the empty root, skip root comparison or the end check, hash from byte zero, reverse records, accept unknown tags, round through Number or flip Post only. The official replay, empty, malformed, tag and large-integer tests caught these changes. |
| Shared venue primitives | The record offset, shared asset reader and shared tree were unavailable. | A fixed zero offset failed the slice test. Converting a local asset id to Number failed the codec test. Pairing the odd leaf with the first failed the three-leaf fill test. |
| Fill position and identity | The missing verifier prevented reconciliation. A repeated signed fill silently replaced its earlier ordinal. | Reset on every fill, carry the ordinal into the next sequence, or accept a duplicate id. The second-maker, next-entry and duplicate-id tests caught them. Removing the per-entry reset initially survived. The new next-entry test failed on that mutation and passed against the restored source. |
| Joined trade evidence | A revocation read by itself returned `proven: true` in both merge and cache tests. | Ignore a changed price, accept a known snapshot id without comparing the fill, accept an unverified file, ignore revocation or ignore a missing revocation read. The field-by-field and merged-vector tests and the no-file test caught each change. |
| Recent screen and CSV | History used unbounded empty messages, had no row evidence and exported a different final column. The first labels failed the plain-language checks. | Revert either empty label, replace the per-row label, export the wrong value or rename the evidence column. The empty-state and per-tab screen and CSV tests caught each change. |

The full suite passed 4,633 tests in 252 files and TypeScript passed. All 25
deliberate mutations were caught and restored. The 66 script tests, 12 IPFS
package tests, guards, hosted build, static build and package verification
passed. Chrome passed 25 layout, eight wallet/draft and four static-release
tests.

The official vector contains 24 records and two fills. No live operator file
was fetched for a user's account. Q3 remains open for the venue handler and
testnet endpoint. The handler's actual responses, cross-window past-order
projection, History integration and independent rebuild still need qualification.
The maintained UX file was unavailable locally. The repository copy was used.
Obtain the current reference from Ajeesh before release.

## 2026-12-07 - Iteration 15, Advanced order controls (#68)

PR #120 merged at `7d2939f` with verify and layout passing. The Project
assigns ready P1 story C2 to Iteration 15, June 11 through June 24, 2027.
The CEO requested an early start. Trading tests used local fixtures.

Advanced buy and sell now open a review sheet by default. It shows side,
coin, size, order type, limit price or estimated value, applicable fee
estimates, time in force, Post only and the absolute expiry when selected.
Back keeps the draft. Settings offers a browser-local shortcut for Advanced.
Missing, unreadable or unrecognized preferences keep review on. A failed save
reports the problem. Simple always requires its own review.

Limit orders keep the reviewed price, quantity, options and expiry through
unlock. Market orders retain venue market semantics. Their displayed cost or
proceeds must be estimable for the whole size from the current book. The
sheet explains that the execution price has no cap. A failed, invalidated,
old or future-dated book cannot qualify a market order. The signed request
and fee estimates are compared against current terms and wallet context.

Review and book freshness are each bounded to one minute. This follows the
existing one-minute review convention for removal estimates. A changed or
expired approval requires another explicit review. The signing service checks
the approval after the nonce lookup and again after signing, before journaling
or posting. Refusals use failureOf and the existing copy mapping. The
informational treatment of no trade and unknown outcome stays covered.

### Test-first evidence

- TDD-red: 06bdc1b | src/components/layout/SettingsPanel.test.tsx | src/components/layout/SettingsPanel.tsx
- TDD-red: 06bdc1b | src/components/layout/SettingsPanel.test.tsx | src/lib/trade/orderReviewPreference.ts
- TDD-red: 06bdc1b | src/pages/Trade.drafts.test.tsx | src/components/trading/AdvancedOrderReview.tsx
- TDD-red: 06bdc1b | src/pages/Trade.drafts.test.tsx | src/copy/orderOptions.ts
- TDD-red: 06bdc1b | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: 06bdc1b | src/lib/trade/advancedReview.test.ts | src/lib/trade/advancedReview.ts
- TDD-red: 06bdc1b | src/core/hooks/useBookLevels.test.tsx | src/core/hooks/useBookLevels.ts
- TDD-red: 06bdc1b | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCreateOrder.ts
- TDD-red: 06bdc1b | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: 06bdc1b | src/lib/trade/orderFailure.test.ts | src/lib/trade/orderFailure.ts
- TDD-red: 34c3a7d | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: 3049709 | src/pages/Trade.drafts.test.tsx | src/components/trading/AdvancedOrderReview.tsx
- TDD-red: 3049709 | src/pages/Trade.drafts.test.tsx | src/copy/orderOptions.ts
- TDD-red: 3049709 | src/core/hooks/useBookLevels.test.tsx | src/core/hooks/useBookLevels.ts
- TDD-red: 621ead6 | src/core/hooks/useBookLevels.test.tsx | src/core/hooks/useBookLevels.ts

| Behavior | Observed red | Caught mutations |
|---|---|---|
| Default, persistence and scope | The checkbox and sheet were missing. Buy invoked the signing gate immediately. | Enable skipping by default, drop the saved choice, invert failed-save feedback, always send, send on Back, or consult the Advanced shortcut in Simple. |
| Frozen signed terms | The snapshot module was absent. Deferred confirmation could recalculate expiry. | Round through Number, share mutable asset definitions, ignore Post only, rebase expiry on confirm, or label a limit order as market. |
| Changed approval | The form still sent after the shortcut was revoked during unlock. First selecting a device key left a prior approval usable. | Ignore stale or backwards time, a new fee rate, the wallet/key change, or revocation. A fractional fee test now changes the rate while both displayed amounts round to the same unit. |
| Market estimates | An order with no current full-size quote could proceed. Failed reads left the former total visible. Invalidation without another component render left the former price displayed. | Accept partial depth, fix an estimate at one price, reuse old, invalidated or failed data, leave stale sizing controls visible, or observe changes to level data alone. The status-only probe was masked by the cache invalidation flag. Accepting a retained failed entry failed the test. |
| One write and checks at signing | The write hook dropped the approval check. The signing service still returned a reply after approval was refused. | Drop the callback in the hook or skip either check in the service. The warmed-session test counts order signatures as well as posts. Two concurrent unlock callbacks catch removal of the one-write guard. The disabled button alone had masked the missing guard. |
| Visible outcome | A local approval refusal produced a generic message. | Show a diagnostic for changed approval, trust a reasonless invalid message, or send no-trade and unknown replies through the success toast. |

The final run passed 4,604 tests in 251 files and TypeScript. All 30 mutation
probes were caught and restored. The 66 script tests, 12 IPFS package tests,
guards, hosted build, static build and package verification passed. Chrome
passed 25 layout, eight wallet/draft and four static-release tests.

Independent review and merge remain open for #68. FC-12 still needs live
qualification and the later terminal controls. The maintained UX reference
was unavailable locally. The team used the repository copy. Obtain the current
copy from Ajeesh before release.

## 2026-12-07 - Iteration 14, Advanced order form (#67)

PR #119 merged at `11ea50f` with verify and layout passing. Started the
May 28 through June 10, 2027 Project iteration early at the CEO's request.
The board assigns C1 to this iteration with P1 priority and no dependencies.

The Advanced form shows the paying coin's ready-to-trade balance, the market's
maker and taker rates, and estimated fees in the coin received. A standard
limit order can trade at either rate. Post only shows the maker estimate.
Immediate orders show the taker estimate. A failed or pending balance read
leaves sizing disabled. An absent fee rate stays unknown.

The four chips and the 0 to 100 slider edit the base quantity in whole lots.
A limit buy uses the entered price. Market sizes use the displayed side of
the book, best price first, up to the available depth. The draft stays fixed
when prices move and the percentage updates. Fees are estimates at the market
rates. Actual trades may have different prices, rates and per-trade rounding.

The market finder searches both coin names and pair symbols and uses the same
stars as Markets. Escape closes the finder and returns focus. Book clicks use
the venue's decimal text. The exact price and size survive the path to the
draft, including prices at the 38th decimal place.

### Test-first evidence

- TDD-red: 2a251a2 | src/lib/trade/advancedSizing.test.ts | src/lib/trade/advancedSizing.ts
- TDD-red: 2a251a2 | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: 2a251a2 | src/pages/Trade.drafts.test.tsx | src/copy/orderOptions.ts
- TDD-red: 2a251a2 | src/pages/Trade.pro.test.tsx | src/components/trading/MarketFinder.tsx
- TDD-red: 2a251a2 | src/pages/Trade.pro.test.tsx | src/copy/marketSwitch.ts
- TDD-red: 2a251a2 | src/lib/trading/marketOptions.test.ts | src/lib/trading/marketOptions.ts
- TDD-red: 2a251a2 | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: ac3048c | src/core/utils/orderbookService/venue/units.test.ts | src/core/utils/orderbookService/venue/units.ts
- TDD-red: ac3048c | src/lib/format.test.ts | src/lib/format.ts
- TDD-red: ac3048c | src/pages/Trade.drafts.test.tsx | src/components/trading/OrderSizingControls.tsx
- TDD-red: ac3048c | e2e/layout/market-summary.spec.ts | src/components/trading/MarketFinder.tsx

| Behavior | Observed red | Deliberate regression caught after green |
|---|---|---|
| Funds, chips and slider | The form omitted the balance and share controls. The exact sizing module was absent. | Sizing buys with the base lot, displaying quote funds on sells, disabling the balance-read check, or forcing the chips or slider to 100% each failed its sizing or form test. |
| Fee rates and estimates | The form had no maker rate or fee lines. | Using quote proceeds for a buyer's fee, scaling the rate by 1,000, defaulting a missing rate to zero, and showing a taker estimate for Post only each failed. |
| Depth and tick checks | No exact market-buy budget or market-sell estimate existed. | Reversing book priority and valuing a partial book as a complete trade failed the depth tests. The first tick probe survived because the test price was between quote units. Added a representable 51-unit price at a five-unit tick. Disabling the tick check now sizes that invalid order and fails the new test. |
| Click-to-fill | The first bid button exposed 0.4 rather than the raw 9007199254740993.02. | Parsing the selected price as a Number, overwriting size, or invoking the mocked order write on click each failed the book-pick test. |
| Search and shared stars | Search was missing and the options lacked full names and star state. | Removing quote names, searching symbols alone, ignoring the favourites filter, navigating on a star, and opening the current market for every result each failed. |
| Book movement, fine ticks and keyboard | A moved ask still showed 50% instead of 100%. Both price conversion and cell display returned 0 for 7 units at 38 decimals. Escape left the search field open. Chrome failed to find the no-match message on a one-market phone screen. | Keeping the old percent, limiting wire conversion to 18 places, limiting display to 20, ignoring Escape, and restoring the one-market empty message all failed their respective tests. |

The final run passed 4,567 tests in 249 files and TypeScript. All guards, 66
script tests, 12 static packaging tests, hosted and static builds and static
verification passed. Chrome passed 25 layout, eight wallet/draft and four
static-release tests. All 25 deliberate regressions were caught and restored.

Review found a rounded display book was unsuitable for an actionable price.
Both the form and visible depth now use the same exact levels. Existing
order signing, venue checks and shared favourite storage remain in place.
FC-12 remains partial. Review and merge are pending for #67. Live order
qualification and the review controls in #68 are separate work. The maintained
UX file was unavailable locally. The repository copy was used for this sprint;
obtain the current copy from Ajeesh before release.

## 2026-12-07 - Iteration 13, independent builds and local backups (#71, #72)

PR #118 merged at `12c5fdf` with both checks passing. Started the Project's
May 14 through May 27, 2027 iteration early with both ready P0 stories.

The nginx example enforces its headers on error responses as well as successes.
Its connection and frame allowlists name the example deployment's origins.
Operators configure their own indexer, alternate RPCs and optional reporting.
The IPFS package verifies its enforcing meta policy before any resource can
load. Both builds serve seven Latin IBM Plex Sans and Mono faces. The WOFF2
assets come from Fontsource IBM Plex Sans 5.3.1 and Mono 5.3.2 under the
bundled SIL Open Font Licenses.

The app no longer resumes Drive sessions or exposes hosted key backup. Its
bundles use the SDK's original browser wallet from the ES module. The three
unused Drive constructors in local-wallets 1.0.0 only initialize fields.
Rollup can drop them, and the production browser test checks the loaded wallet
scripts for both Drive endpoints and its client. The chain and device setup
still use the existing wallet and keyring.

Restoring an encrypted file saves it locally even when the chain is offline.
Only a restored key already listed for this funding wallet starts the normal
ownership and selection check. Address comparisons use key bytes. The Chrome
test rejects a wrong password, restores with the file password, reloads and
confirms that the key is already present. It uses public development accounts.

### Test-first evidence

- TDD-red: f9e2dbc | src/config/deployNginx.test.ts | deploy/security-headers.conf
- TDD-red: d76e6d9 | src/config/deployNginx.test.ts | deploy/security-headers.conf
- TDD-red: 46615e8 | src/config/deployNginx.test.ts | deploy/security-headers.conf
- TDD-red: f9e2dbc | src/config/ipfsHtml.test.ts | index.html
- TDD-red: f9e2dbc | src/config/ipfsHtml.test.ts | scripts/viteBrandHtml.ts
- TDD-red: f9e2dbc | src/config/ipfsHtml.test.ts | scripts/ipfsPolicy.mjs
- TDD-red: f9e2dbc | scripts/ipfsArtifact.test.mjs | scripts/ipfsArtifact.mjs
- TDD-red: f9e2dbc | e2e/ipfs/independent.spec.ts | src/index.css
- TDD-red: f9e2dbc | e2e/ipfs/independent.spec.ts | .github/workflows/layout.yml
- TDD-red: 0351a1e | e2e/ipfs/independent.spec.ts | vite.config.ts
- TDD-red: f9e2dbc | src/config/envKeys.test.ts | src/config/envKeys.ts
- TDD-red: f9e2dbc | src/core/helpers/isFeatureDisabled.test.ts | src/core/config/index.ts
- TDD-red: f9e2dbc | src/core/helpers/isFeatureDisabled.test.ts | src/core/config/types.ts
- TDD-red: f9e2dbc | src/core/helpers/isFeatureDisabled.test.ts | src/core/helpers/isFeatureDisabled.ts
- TDD-red: f9e2dbc | src/core/providers/user/connectWalletProvider/defaults.test.tsx | src/core/providers/user/connectWalletProvider/index.tsx
- TDD-red: f9e2dbc | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: d76e6d9 | src/core/hooks/useImportProxyAccount.test.tsx | src/core/hooks/useImportProxyAccount.ts
- TDD-red: d7b58dc | src/core/hooks/useImportProxyAccount.test.tsx | src/core/hooks/useImportProxyAccount.ts
- TDD-red: d76e6d9 | e2e/ipfs/local-backup.spec.ts | src/core/providers/user/connectWalletProvider/index.tsx
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/i18n.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/index.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/validations/index.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/helpers/noop.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/lib/hyperbridge/useEvmTokenBalance.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useBackupTradingAccount.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useConnectGoogle.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useGoogleTradingAccounts.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useImportGoogleAccount.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useRemoveGoogleTradingAccount.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useLimitOrder.tsx
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useMarketOrder.tsx
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useOrderbookTable.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useExtensionAccountFromBrowserAccount.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/validations/marketConfig.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/helpers/tryUnlockTradeAccount.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/format/balances.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/constants/queryKeys.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/helpers/index.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/index.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/format/index.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/main.tsx
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/hooks/useImportProxyMnemonic.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/core/providers/user/sessionProvider/provider.tsx
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/lib/hyperbridge/ethereumToSubstrate.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | src/lib/hyperbridge/substrateToEthereum.ts
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | package.json
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | yarn.lock
- TDD-red: 0351a1e | src/config/legacyDependencies.test.ts | .env.example

### Red, green and mutation results

| Delivered behavior | Observed red before the change | Deliberate breaks caught and restored |
| --- | --- | --- |
| Hosted policy | The nginx test found only Report-Only. The first enforcing example still allowed any HTTPS and secure socket origin and omitted the bridge wallet frame host. | Reverted the header to Report-Only, reintroduced unrestricted connections and removed the wallet frame origin. The nginx tests failed. |
| IPFS release policy | The shell had no policy. Six malformed packages with recomputed digests passed verification. | Removed the verifier's policy check. Missing, report-only, permissive script/font, late and body-only policies all failed their regressions. Dropping the early template marker or widening the font directive failed the HTML test. |
| Local fonts | Hosted Chrome requested Google Fonts. In the static package, the browser found zero of seven requested faces. | Restored the external stylesheet in the hosted shell. Removed the 600-weight Mono face from a static build. The HTML and Chrome tests caught each break. |
| Drive retirement | Chrome observed a Drive-specific storage read in addition to the keyring's enumeration. Hooks, browser config, query keys, provider actions and the compiled Drive client were present. | Reintroduced the env getter, build key, feature switch, query key, hook export, setup option and provider action. Rebundling the SDK's unused singleton returned its endpoints to the served JavaScript and failed Chrome. |
| Legacy files and dependencies | Seventeen retired source paths were present, empty i18n ran at startup and twelve unused runtime packages were direct dependencies. | Restored the seventeen files, the direct dependencies, legacy Vite preloads, startup import and example Drive settings in an isolated checkout. The file, manifest and configuration tests caught them. |
| Debug output | The setup refusal printed the underlying error. Five kept modules logged account or bridge details. | Restoring console.log calls in setup, mnemonic import, session and the two bridge directions failed the source tests. The setup test still checks the trader's visible failure. |
| Local backup and selection | Offline Chrome stayed on Restoring after the key was saved. The hook selected an unconfirmed key. A text-only identity comparison missed a confirmed key with a different SS58 prefix. | Forcing selection, suppressing selection and comparing address text each failed the hook tests. Forcing selection also stalled the browser restore again. |

Reconciled all seven delivered behavior groups with red, green and caught
mutation evidence. The focused suite passed 165 tests in 12 files. The full
suite passed 4,536 tests in 248 files plus TypeScript. All 66 script tests,
12 IPFS tests, guards and the hosted build passed. Chrome passed 24 layout,
eight wallet/draft and four static-release cases. The static tests use a
nested directory on a dedicated local origin with external services blocked.

| Hosted build bytes | Before | After |
| --- | ---: | ---: |
| All JavaScript | 7,484,171 | 6,945,723 |
| All JavaScript, gzip | 2,239,107 | 2,056,197 |
| Complete package | 7,626,384 | 7,237,206 |
| Complete package, gzip | 2,316,297 | 2,276,374 |

Measured with the same Node 22 hosted build inputs. Gzip totals compress each
file separately at level 9. The 138,996 font bytes and their licenses count in
the complete package. The retired OFE-only market-config validator had its
own historical fixture suite. The current market formatters, navigation shim
and venue exit/recovery code still have callers or separate acceptance work.

Self-review corrected two test assumptions. jsdom's Node filesystem is
shimmed, so the retirement test uses Vite's source inventory and was replayed
against merged main. The Polkadot keyring enumerates local storage entries,
so the browser compares access to a control key. Its backup fixture uses the
shipping app's keyring version. The standalone e2e harness uses a newer
scrypt format. The repository UX learnings copy was available, the separately
maintained copy was unavailable for comparison. Live deployment, two-gateway
qualification (#74) and independent review remain open.

## 2026-12-06 - Iteration 12, practise with separate funds (#62)

PR #117 merged at `793b234` with both checks passing. Project Iteration 12
(April 30 through May 13, 2027) started early with the ready P0 demo story.
Markets links to `/demo`. Normal hosted and static hash routes choose the
practice page before mounting the live exchange.

The demo starts with 20 pretend PDEX and 100 pretend USDT in a demo wallet.
A trader can add either coin to the exchange, buy with a budget, sell an
amount, or send funds back. The fixed practice rate is 2 USDT per PDEX and
the simulated fee is zero. Transfers ask for simulated wallet confirmation.
Orders and cancellations use the practice venue alone. The funds table
shows what can trade, what waiting orders hold, what is in the wallet and
the total. Waiting orders release exactly the held amount when cancelled.

Practice settings offer an explicit refusal, a partial trade, a waiting
trade or a lost reply. The latter blocks new requests until the trader
checks demo history. Reloading replays accepted commands locally to rebuild
the demo. It cannot send any request to a live venue. A corrupt journal
offers a fresh start and a failed save remains usable in memory.

- TDD-red: 852ec59 | src/main.test.tsx | src/main.tsx
- TDD-red: 852ec59 | src/providers/AppRouter.test.tsx | src/providers/AppRouter.tsx
- TDD-red: 852ec59 | src/lib/routes/appPaths.test.ts | src/lib/routes/appPaths.ts
- TDD-red: 852ec59 | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: 852ec59 | src/pages/Demo.test.tsx | src/pages/Demo.tsx
- TDD-red: 852ec59 | src/pages/Demo.test.tsx | src/copy/demo.ts
- TDD-red: 852ec59 | src/lib/demo/venue.test.ts | src/lib/demo/venue.ts
- TDD-red: 852ec59 | e2e/wallet-draft/demo.spec.ts | src/pages/Demo.tsx
- TDD-red: 8ed9392 | src/lib/demo/venue.test.ts | src/lib/demo/venue.ts
- TDD-red: 8ed9392 | src/pages/Demo.test.tsx | src/pages/Demo.tsx
- TDD-red: 8ed9392 | src/pages/Demo.test.tsx | src/copy/demo.ts
- TDD-red: 891bdb7 | src/main.test.tsx | src/main.tsx
- TDD-red: 891bdb7 | src/pages/Demo.test.tsx | src/pages/Demo.tsx
- TDD-red: 6e5f209 | src/lib/demo/venue.test.ts | src/lib/demo/venue.ts

Red runs:

- On main, the startup spy saw both live modules load for a direct demo
  visit. The hosted and hash routers rendered their live child and Markets
  had no practice link. The new venue and screen suites reported missing
  modules. The app-path test rejected the demo URL. Chrome navigated to
  live Markets and timed out waiting for the practice heading.
- The next six failures included unsupported venue requests being accepted
  and wallet and trade refusals showing the same message. The copy check
  rejected four draft strings. A browser assertion initially counted the
  site's existing fonts as venue traffic. Its final test blocks those fonts
  and checks outgoing data requests, scripts, navigation, sockets, wallet
  requests and live local storage.
- Changing the transfer coin retained the previous amount, and a direct
  demo visit started live reporting. Both were reproduced before fixing.
- Removing the one-lot minimum originally returned a different refusal and
  passed an assertion that checked only the failure flag. The stronger test
  failed with the wrong remedy, then passed after restoring the minimum.

Green runs: 1,243 targeted tests in seven files, including the copy suite.
Chrome exercised all four money tasks at phone width from Markets and
recovered a lost reply after reload on a direct practice visit. All 35
mutation probes were caught and restored.

| Suites | Deliberate changes caught and restored |
| --- | --- |
| Venue amounts and refusals | Change the exchange rate or transfer direction, subtract the received coin, accept an unsupported decimal place or a budget too small for a lot, allow overspending or unsupported action/coin pairs, round a buy up, charge the unfilled quantity, or accept a refused trade. |
| Waiting and lost trades | Make reserved funds spendable, cancel the wrong order, accept a duplicate cancellation, report a lost reply as complete, accept a repeat write before checking a lost reply, change balances during a status check, or skip an impossible journal entry. |
| Review and funds screen | Settle before confirmation or on Back, prompt the simulated wallet for an order, omit held funds from the total, reuse an amount after switching coins, keep forcing a refusal after retry, show the previous success on failure, or allow a second submission during a lost reply. |
| Practice storage | Ignore saved history, write the journal to the wrong store, hide a failed save or silently reset corrupt history. |
| Entry points and wording | Mount live providers for a demo route, point Try demo back to Markets, remove the demo from known destinations, drop live reporting on exit or call a wallet refusal a trade failure. Chrome also caught the demo label disappearing after the first action. |

The fixed demo price and outcomes are local fixtures. Adult usability
sessions remain under #90. #56 and #57 retain their vocabulary and wallet
qualification scope. Review and merge are pending for #62.

## 2026-12-06 - Iteration 11, local key backup and restore (#56)

PR #116 merged at `f0efe9d` with both checks passing. The Project schedules
Iteration 11 for April 16 through 29, 2027. Work started early on the P0
backup recovery portion of A2. #75 has its merged implementation. GitHub
shows no submitted review on #116. The broader #56 stays in progress.

A trader can choose and check a local backup while the network connects.
The selected file and its password stay together when reads finish out of
order. The browser can retry a failed read of the same file. Restore waits
for the local wallet address list, checks equivalent address formats and
locks the form for the duration of the write. The page owns the success
message. File, password and storage refusals have distinct next steps.
An unrecognised error directs the trader to check the local keys before
retrying. A missing export provider cannot report that a download started.

- TDD-red: f2eb3fe | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: f2eb3fe | src/lib/account/importBackup.test.ts | src/lib/account/importBackup.ts
- TDD-red: f2eb3fe | src/lib/account/importBackup.test.ts | src/copy/deviceRemoval.ts
- TDD-red: f2eb3fe | src/core/hooks/useImportProxyAccount.test.tsx | src/core/hooks/useImportProxyAccount.ts
- TDD-red: f2eb3fe | src/core/providers/user/connectWalletProvider/defaults.test.tsx | src/core/providers/user/connectWalletProvider/index.tsx
- TDD-red: 14e395f | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 14e395f | src/lib/account/importBackup.test.ts | src/copy/deviceRemoval.ts
- TDD-red: 5d64a9a | e2e/wallet-draft/backup-restore.spec.ts | src/pages/TradingAccounts.tsx
- TDD-red: 5d64a9a | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: 9d4911f | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 9d4911f | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts

Red runs and results:

- The first 25 failures across four suites reproduced a stale file being
  passed to the wallet, an old read error replacing a newer file, an
  unavailable retry, editable controls during a write, a duplicate import
  for the same address, raw diagnostics, a second success message and a
  no-op writer. The parser and keyring tests pinned the next action for
  each refusal. The generic decode match had blamed the file password.
- Follow-up tests caught the missing read status and pinned a shorter
  password prompt. The existing copy suite rejected two draft messages.
- Chrome opened the real Accounts route with a remembered public address
  and a pending chain connection. It showed the loading status but never
  showed the restore button. A component test reproduced the same condition.
- The readiness test found an enabled restore action while the browser
  wallet was still loading its list of local addresses.

Green runs covered 1,203 focused tests in five files. Chrome opened the form
with the network still connecting, rejected an empty file, and displayed
the replacement filename with Restore enabled. It used a synthetic file.
All 32 mutation probes failed as expected and were restored.

| Tests | Deliberate regressions caught and restored |
| --- | --- |
| Choosing/replacing files | Kept the old file or password, accepted obsolete reads and errors, kept a read alive after closing the form, hid the read status, cleared the successful native selection or blocked retry of the same failed file. |
| Local restore form | Unlocked the file picker, password or close action during a write, bypassed the duplicate check, exposed raw errors or hid the empty-file remedy. Removed the local form, enabled restore before wallet readiness or ignored stored addresses. |
| Parser, refusals and duplicate detection | Replaced each of the nine file, password, format, storage and unknown-result messages. Compared printed addresses, classified all decode errors as wrong passwords or ignored the browser storage error name. |
| Wallet defaults and import hook | Restored the no-op export handler, emitted a duplicate success message or logged the raw wallet exception. |
| Chrome Accounts route | Reintroduced the dependency on the pending chain read. The restore button disappeared and the browser test failed. |

#57 still needs deployed links and real-wallet verification. The app can
prepare a backup locally while chain access is pending. The existing
trading-key selection after import can still wait for the network.

## 2026-12-06 - Iteration 10, enforce the journey copy check (#75, #56)

PR #115 merged at `5f3c334`. Project Iteration 10 (April 2 through 15,
2027) started early with P0 D6-copy (#75) and part of A2 (#56).
The default CI guard now fails on the first reported inline sentence. Its
previous warning allowance covered 43 findings across 15 screens. Their
wording now lives in the copy decks and goes through the existing automatic
readability and vocabulary tests.

History explains which transfers it can show. The fee preview names the coin
for the separate network fee and explains that the displayed amount excludes
it. Trading Accounts distinguishes the backup password from the key password,
explains what removing the selected key does, and waits for the local wallet
operation before announcing a successful restore or removal.

- TDD-red: 2e7fa7a | scripts/checkInlineCopy.test.mjs | scripts/check-inline-copy.sh
- TDD-red: 2e7fa7a | src/pages/Bridge.test.tsx | src/components/bridge/BridgeFees.tsx
- TDD-red: 2e7fa7a | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: 2e7fa7a | src/components/common/ErrorBoundary.test.tsx | src/components/common/ErrorBoundary.tsx
- TDD-red: 2e7fa7a | src/components/common/ErrorBoundary.test.tsx | src/copy/shell.ts
- TDD-red: 2e7fa7a | src/components/common/NotificationsPanel.test.tsx | src/components/common/NotificationsPanel.tsx
- TDD-red: 2e7fa7a | src/components/layout/Maintenance.test.tsx | src/components/layout/Maintenance.tsx
- TDD-red: 2e7fa7a | src/components/layout/SettingsPanel.test.tsx | src/components/layout/SettingsPanel.tsx
- TDD-red: 2e7fa7a | src/components/onboarding/TourCard.test.tsx | src/components/onboarding/TourCard.tsx
- TDD-red: 2e7fa7a | src/components/onboarding/TourCard.test.tsx | src/copy/tour.ts
- TDD-red: 2e7fa7a | src/components/trading/PriceChart.test.tsx | src/components/trading/PriceChart.tsx
- TDD-red: 2e7fa7a | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 2e7fa7a | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts
- TDD-red: 2e7fa7a | src/pages/Faucet.test.tsx | src/pages/Faucet.tsx
- TDD-red: 2e7fa7a | src/pages/Faucet.test.tsx | src/copy/faucet.ts
- TDD-red: 2e7fa7a | src/pages/History.test.tsx | src/pages/History.tsx
- TDD-red: 2e7fa7a | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: 2e7fa7a | src/pages/Legal.test.tsx | src/pages/Legal.tsx
- TDD-red: 2e7fa7a | src/pages/Markets.test.tsx | src/pages/Markets.tsx
- TDD-red: 2e7fa7a | src/pages/TradingAccounts.test.tsx | src/pages/TradingAccounts.tsx
- TDD-red: 2e7fa7a | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: 2e7fa7a | src/pages/TradingAccounts.test.tsx | src/copy/deviceAccess.ts
- TDD-red: 2e7fa7a | src/pages/Trade.pro.test.tsx | src/pages/Trade.tsx
- TDD-red: 2e7fa7a | src/pages/Trade.pro.test.tsx | src/components/trading/CancelAllOrdersButton.tsx
- TDD-red: 2e7fa7a | src/pages/Trade.pro.test.tsx | src/copy/tradeView.ts
- TDD-red: 2e7fa7a | src/lib/account/removal.test.ts | src/lib/account/removal.ts
- TDD-red: 4dfe748 | src/pages/TradingAccounts.test.tsx | src/copy/deviceRemoval.ts
- TDD-red: 4dfe748 | src/pages/TradingAccounts.test.tsx | src/copy/deviceAccess.ts
- TDD-red: 4dfe748 | src/pages/History.test.tsx | src/copy/history.ts
- TDD-red: fc5f3a4 | src/core/providers/user/connectWalletProvider/defaults.test.tsx | src/core/providers/user/connectWalletProvider/index.tsx
- TDD-red: fc5f3a4 | src/pages/Bridge.test.tsx | src/copy/bridge.ts

The first red run had six failed guard tests, 22 failed screen tests and one
failed removal-model test. A fixture with a single inline sentence passed
the old guard, and the shipping tree reported 43 findings. Seven follow-up
History and backup assertions failed on connectivity, scope and recovery
wording. The final four failures showed that both default wallet callbacks
resolved with no provider mounted and both bridge previews omitted the fee
exclusion. After the fixes, 1,311 focused tests across 17 files and all eight
guard fixtures passed.

Forty deliberate regressions were run separately and restored.

| Tests that failed | Changes they caught |
| --- | --- |
| Inline-copy guard, one shipping screen restored per run (15 probes) | BridgeFees 1, ErrorBoundary 2, NotificationsPanel 2, Maintenance 1, SettingsPanel 1, TourCard 2, CancelAllOrdersButton 3, PriceChart 1, ConnectWallet 1, Faucet 8, History 6, Legal 1, Markets 1, Trade 1, TradingAccounts 12. Each run caught every original finding in that file. |
| Guard fixtures (1 probe) | Restoring the old scanner made the three one-sentence fixtures, warning compatibility and empty-scan tests fail. |
| Bridge preview (2 probes) | Replacing a wallet-quoted fee with zero and removing the explanation that the amount excludes the fee. |
| Error boundary, notification action, maintenance and settings (4 probes) | Removing reporting guidance, detaching the tooltip from its accessible action, substituting an operator note for the closure heading and mislabelling price colors. |
| Tour, Trade, PriceChart and ConnectWallet (5 probes) | Removing the accessible dismiss action, dropping the cancel consequence, describing waiting orders as past orders, ignoring the selected candle interval and offering a file in place of secret words. |
| Faucet, History, Markets and Legal (6 probes) | Removing the test-coin disclosure, naming the wrong bridge network, hiding History's limited transfer coverage, dropping its wallet prompt, swapping exchange and network names and mislabelling the legal return link. |
| Trading Accounts and removal model (5 probes) | Asking for the key password for a backup, announcing success with either required tool missing, announcing an unfinished restore and hiding backup-based recovery after removal. |
| Wallet provider defaults (2 probes) | Restoring either resolved no-op made its pre-mount availability test fail. |

The scanner still operates on lines in pages, features and components. Short
labels, strings inside expressions and some multiline wording need manual
review under #56. Review and merge are pending for #75. #57 still requires
deployed links and real wallets before release Sprint 06.

## 2026-12-06 - Iteration 9 kickoff, bridge outcomes (#56)

PR #114 merged at `41a4b99`. Project Iteration 9 (March 19 through April 1,
2027) started early with the independent A2 vocabulary work. #56 is in
progress. Release Sprint 06 still waits on #57.

The public bridge preview lets a trader inspect both routes and their fees
without connecting a wallet. A live send reports the source network. Its
next step names the receiving wallet and, for incoming coins, the separate
Add funds step. An explicit wallet refusal has a remedy. An unconfirmed
result asks the trader to check recent sends before sending again. A wallet
on the wrong EVM network gets a network picker before it can send. Its
address can still receive coins on the return route.

Fee guidance distinguishes an unread wallet balance, a confirmed zero,
a partial reserve and a sufficient reserve. A late read from a previous
wallet cannot replace the current wallet's balance.

- TDD-red: 1d3c877 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: 1d3c877 | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: 1d3c877 | src/lib/hyperbridge/useSubstrateNativeBalance.test.ts | src/lib/hyperbridge/useSubstrateNativeBalance.ts
- TDD-red: 1d3c877 | src/lib/bridge/feeBreakdown.test.ts | src/lib/bridge/feeBreakdown.ts
- TDD-red: 8cf50ea | e2e/wallet-draft/bridge-preview.spec.ts | src/pages/Bridge.tsx
- TDD-red: 8cf50ea | src/pages/Bridge.test.tsx | src/copy/bridge.ts
- TDD-red: 3343702 | src/lib/bridge/feeBreakdown.test.ts | src/lib/bridge/feeBreakdown.ts
- TDD-red: d59a526 | src/pages/Bridge.test.tsx | src/pages/Bridge.tsx
- TDD-red: d59a526 | src/pages/Bridge.test.tsx | src/copy/bridge.ts

Red: 17 cases failed across the page, fee model and balance hook. The old
page gave an arrival time or called the transfer failed. A failed read
returned zero. Switching from a wallet with 9 units exposed 9 for the new
wallet. Chrome opened the merged Bridge page signed out and could not find
the preview status. Six later page cases failed on pending/refusal wording,
three draft sentences failed the copy checks and the partial-reserve
tests reproduced a false empty-wallet message down to a tiny positive balance.
With the EVM wallet on mainnet, the network-switch button was missing.

Green: all 1,115 focused page, copy, fee and balance tests passed.
Chrome opened the built app at /wallet/bridge signed out, entered an
amount, switched direction and checked that sending stayed unavailable.

Mutation probes were run individually and restored:

| Test | Deliberate changes caught |
| --- | --- |
| Read-only preview, with and without a main wallet | Expose a send action, require a wallet for preview, assume an unread balance is zero |
| Direction labels, Max and destination guidance | Label both choices with the same network, omit the fee network, remove the step to make coins tradable |
| Source submission and pending state | Announce success on the incoming leg, name the wrong outgoing destination, promise a timed arrival, hide pending status, submit to the wrong recipient |
| Refusal and unknown result | Ignore the direct or wrapped refusal code, describe an unconfirmed send as failed, remove the check before resending |
| Wallet readiness | Require an EVM sending client just to receive, allow sending without the client, accept a missing receiving address |
| EVM network selection | Allow a send on the wrong network, require a switch just to receive, open the account screen instead of the network picker, label a receiving address as connected to the route network |
| Fee model | Treat an unread wallet as funded, describe a partial reserve as empty, omit its top-up advice |
| Native balance subscription | Turn malformed data or a failed read into zero, show a value while switching wallets, leak a late subscription, accept an obsolete callback |

The status checks use simulated transfer adapters. #91 still owns
end-to-end arrival tracking, resumable recovery and live network
qualification. #56 remains open for other journey copy and independent
review. #75 tracks the remaining inline-copy guard work. The maintained UX
file was unavailable, so this change used section 7.8 of the repository copy.

## 2026-12-06 - Iteration 8 kickoff, trade and transfer notices (#56)

PR #113 merged at `23adf06` with both GitHub checks passing. Project
Iteration 8 (March 5-18, 2027) started early with the independent P0
vocabulary story A2. The release Sprint 05 wallet item #57 still needs
deployed app links, real wallet runs and independent review.

Order notices name the buy or sell request and report its observed outcome.
The notification panel keeps the exact traded and remaining amounts, even
for a one-unit change above JavaScript's safe integer range. Unreadable or
inconsistent size data cannot establish that an order finished. An open
remainder keeps waiting. A closed remainder is described as cancelled.
Transfer notice builders use History's transfer status and distinguish
pending from completed. The device setup toast and saved notice agree.

- TDD-red: c22c388 | src/core/constants/notifications.test.ts | src/copy/tradeNotices.ts
- TDD-red: c22c388 | src/core/constants/notifications.test.ts | src/core/constants/notifications.ts
- TDD-red: c22c388 | src/core/helpers/fillReport.test.ts | src/core/helpers/fillReport.ts
- TDD-red: d4951b4 | src/core/helpers/fillReport.test.ts | src/core/helpers/fillReport.ts
- TDD-red: 10136d3 | src/core/helpers/fillReport.test.ts | src/copy/fillReport.ts
- TDD-red: c22c388 | src/core/providers/user/subscription/orderUpdateNotice.test.ts | src/core/providers/user/subscription/orderUpdateNotice.ts
- TDD-red: c56810e | src/core/hooks/useAddProxyAccount.test.tsx | src/core/hooks/useAddProxyAccount.ts
- TDD-red: 10136d3 | src/core/utils/orderbookService/venue/funds.test.ts | src/core/utils/orderbookService/types.ts
- TDD-red: 10136d3 | src/core/utils/orderbookService/venue/funds.test.ts | src/core/utils/orderbookService/venue/funds.ts
- TDD-red: c22c388 | src/components/common/NotificationsPanel.test.tsx | src/core/constants/notifications.ts

Red: 36 tests failed and 45 passed across the first four suites, including
the rendered bell. Old transfer notices always reported success and large
partial trades rounded to complete. The setup hook still emitted "Trading
account created". Both inconsistent-total cases failed. Testing actual
transfer mappers then exposed the missing decimal text in all three paths;
the first remainder wording also failed the copy checks.
Green: all 1,168 focused tests passed, including the order-write hook,
device setup, account-stream comparisons, transfer mappers, copy checks
and a newly generated notice beside a stored older one. The regression for
exact and legacy transaction rows now lives beside the public transaction
type in `src/core/utils/orderbookService/types.test.ts`.

All 23 deliberate regressions were caught and restored:

| Tests | Changes caught |
|---|---|
| Fill amounts, titles and descriptions | Rounding the observed decimal or the displayed dust, inferring completion from inconsistent sizes, closing a waiting remainder, calling a partial full, or describing a cancelled remainder as waiting |
| Stream comparisons | Comparing through JavaScript numbers, announcing equality as a new trade, or accepting a malformed amount |
| Order and device notices | Swapping buy/sell labels, describing a request as a trade, converting an unknown result to placed, cancelling the original size after a partial, restoring the legacy setup toast, or implying funding is required after setup |
| Transfer notices and mappers | Using the wrong direction, promoting a pending status to success, hiding a failure, preferring the approximate number, displaying an unsafe legacy number, or dropping exact text on any of the three input paths |

Scope: the order subscription and device setup produce notices in the app.
The two legacy transfer notice builders currently have no live caller.
They are covered at the builder boundary. Existing stored notices keep
their original wording. Other journey copy, inline-copy enforcement (#75)
and independent review remain open. The repository UX learnings were used;
the separately maintained file was unavailable.

## 2026-12-06 - Iteration 7 kickoff, retry an empty wallet (#57)

PR #112 merged at `e3e4ad3` with both GitHub checks passing. Project
Iteration 7 (February 19 through March 4, 2027) started early with P0 #57
(A4, FC-04). The release milestone is still Sprint 05.

After a wallet shared no addresses the account screen told the trader to
reload, which discards the open draft. The chooser now explains how to share
an address and offers an explicit check of the chosen wallet. It handles
a refused, failed or still-empty request and returns to wallet discovery
when the provider is gone. Leaving this step discards its pending UI result.
When the selected wallet is cleared the chooser no longer lists other wallets'
addresses. The trader chooses the address after it appears.

- TDD-red: 7e4a0d3 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 7e4a0d3 | e2e/tests/14-wallet-accounts.spec.ts | src/features/connect/ConnectWallet.tsx
- TDD-red: cd70c0f | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts

Red: six component cases failed on the missing guidance, retry action and
unscoped address list. Chrome reached the old reload instruction with a sell
draft of 9007199254740993.000001 and an empty SubWallet response. The new
browser assertion timed out on the missing retry button. The first wording
also failed four existing plain-language checks.
Green: all 49 connect tests and 1,040 copy checks passed. The browser test
exercised the shipping account provider with a simulated SubWallet bridge.
It refused the first retry, shared an address on the second and retained
the exact draft, side, units and market when the chooser closed. The same
CI job now exercises the previous Nova discovery/refusal test as well.

All 11 mutation probes failed their intended component tests and were
restored:

| Test case | Deliberate changes caught |
|---|---|
| Retry only the chosen wallet on request | Omitting the share instruction, telling the trader to reload, sending the request to another provider, allowing overlapping retries, hiding the pending prompt |
| Refusal, exception and still-empty response | Reporting success on a refusal, swallowing a provider exception, dropping the still-empty result |
| Wallet disappears or selection clears | Calling a missing provider, showing unscoped addresses |
| User goes back while waiting | Moving retry state to the longer-lived connect flow and showing its old refusal on a later visit |

Self-review: receiving wallet permission can still leave the list empty.
A positive provider reply never selects an address or advances setup.
The desktop and mobile wallet runs, deployed app links and independent
review remain with #57. The maintained UX learnings file was unavailable;
the repository copy was used.

## 2026-12-06 - Iteration 6 kickoff, move a Simple draft to a wallet browser (#57)

PR #111 merged at `ba6ce78` with passing [verify](https://github.com/Mitrio-Exchange/polkadex-orderbook-fe/actions/runs/47714213497)
and [layout](https://github.com/Mitrio-Exchange/polkadex-orderbook-fe/actions/runs/47714213499) jobs.
P0 #57 (release Sprint 05, FC-04) carries into Project
Iteration 6, scheduled February 5-18, 2027. Work started early.

A trader can save an unsigned buy or sell amount on the idle Simple form,
open the public market link in the wallet browser and choose the local file.
The destination validates the network, venue, pair and spending units, shows
the side and exact amount, and waits for the trader to apply the draft.
Only the file contains the amount. Applying it edits the form without
requesting a wallet connection, signature or order.

- TDD-red: ba1aa1c | src/lib/trade/walletDraftFile.test.ts | src/lib/trade/walletDraftFile.ts
- TDD-red: ba1aa1c | src/features/simpleTrade/WalletDraftFile.test.tsx | src/features/simpleTrade/WalletDraftFile.tsx
- TDD-red: ba1aa1c | src/pages/Trade.drafts.test.tsx | src/pages/Trade.tsx
- TDD-red: ba1aa1c | src/pages/Trade.drafts.test.tsx | src/copy/tradeView.ts
- TDD-red: ba1aa1c | src/features/connect/ConnectWallet.test.tsx | src/copy/connectWallet.ts
- TDD-red: ba1aa1c | e2e/tests/13-wallet-draft.spec.ts | src/features/simpleTrade/WalletDraftFile.tsx

Red: both Chrome cases filled the amount and stopped at the missing handoff
control. Two Trade screen assertions and the mobile guidance assertion
failed. The new format and component suites could not load the missing modules.
Green: 1,141 focused tests passed. Both real file download/upload cases
restored 9007199254740993.000001 in a fresh browser context, spending the
quote coin on Buy and the base coin on Sell.

All 16 mutations failed the intended tests and were restored:

| Behavior | Changes the tests caught |
|---|---|
| Private, exact export and valid import | Rounding the amount, including wallet fields, using buy units on sell, ignoring venue identity, misclassifying pair/unit changes, accepting invalid amounts or unknown file versions |
| File choice and review | Applying on file read, reading an oversized file, letting an older read win, suppressing the invalid-amount feedback |
| Trade and mobile guidance | Putting the amount in the market link, removing the privacy notice, offering handoff in Advanced or during review, omitting the mobile save instruction |

The browser fixture supplies a public market list. The Trade screen, file
transfer, routing and amount controls run from the built app. Actual phone
file access, deployed wallet app links, desktop and mobile wallet runs and
independent review remain open on #57. The repository UX learnings were
used because the separately maintained copy was unavailable.

## 2026-12-06 - Iteration 5 kickoff, Nova wallet connection (#57)

After #110 merged, Iteration 5 started early with the open P0 wallet item
from Iteration 3. The Project calendar dates are January 22 through February
4, 2027. The release milestone for #57 is still Sprint 05.

The Node 22 checks for [#97](https://github.com/Mitrio-Exchange/polkadex-orderbook-fe/actions/runs/46124319069)
and [#109](https://github.com/Mitrio-Exchange/polkadex-orderbook-fe/actions/runs/47710639731)
passed. #109 covered late injection using a simulated Nova ID. In the
installed provider, `novawallet` names an icon. Account discovery, permission
and account filtering use `polkadot-js`. Nova documents its runtime marker in
its [integration guide](https://docs.novawallet.io/nova-wallet-wiki/misc/developer-documentation/integrate-nova-wallet).

| Behavior | Failure before the fix | Mutation caught after the fix |
|---|---|---|
| Name the Polkadot.js connection Nova Wallet only when Nova identifies itself | A Nova browser showed Polkadot.js | Ignoring the marker failed the late-wallet case. Always renaming failed the ordinary Polkadot.js case |
| Keep an icon-only alias out of discovery and the wallet list | Recheck registered an unsupported ID. A remembered alias offered a second choice | Registering the alias failed the mobile setup case. Restoring it to the list failed the duplicate case |
| Use the provider ID when the user chooses Nova | The built app had no Nova button to select | Passing the display name to the provider failed the selection assertion |

- TDD-red: 5c8f526 | src/lib/connect/extensionList.test.ts | src/lib/connect/extensionList.ts
- TDD-red: 5c8f526 | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 5c8f526 | e2e/tests/12-nova-wallet.spec.ts | src/features/connect/ConnectWallet.tsx

Red: four focused tests and the browser test failed. Green: 56 focused tests
and the browser test passed. The shipping provider requested access only
after selection, recovered from a refusal, and listed the test account on the
original market route. All five probes were caught and restored. The wallet
bridge was simulated in Chrome. Deployed app links, cross-browser trade
drafts, real wallet qualification and independent review remain open.

## 2026-12-06 - Iteration 4 kickoff, Advanced feedback (#102)

The Project schedules Iteration 4 for January 8-21, 2027. It started early
with #102 after PR #109 merged. The remaining wallet work stays with #57.

| Behavior | Failure before the fix | Deliberate break caught after the fix |
|---|---|---|
| Show the six order form corrections for price, amount and options | All six errors had a null reason | Removing the local form reason failed six service cases |
| Keep market, signer and encoding diagnostics out of Advanced order errors | All three raw messages reached the form | Accepting every invalid error failed three cases. Trusting the reason alone also displayed a gateway message in a fourth case |
| Report a zero-fill cancellation or an unknown result as information | Neither result reached the information toast | Using the success toast for every result failed both cases |
| Keep the History notice when a host omits its optional information toast | The old hook showed a success toast. Calling the missing handler threw before saving the notice | Removing the optional call broke the host-without-info test |
| Explain wallet confirmations and fees as a fallback if coins do not arrive | All four fee hints began with signing instructions. The disconnected wallet hint also sounded unconditional | Dropping the fallback sentence failed the four count and fee-coin cases. Restoring the old wallet hint failed its own case |

- TDD-red: da042e7 | src/core/utils/orderbookService/venue/service.test.ts | src/core/utils/orderbookService/venue/service.ts
- TDD-red: da042e7 | src/lib/trade/orderFailure.test.ts | src/lib/trade/orderFailure.ts
- TDD-red: da042e7 | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCreateOrder.ts
- TDD-red: 861aa9f | src/core/hooks/venueWrites.test.tsx | src/core/hooks/useCreateOrder.ts
- TDD-red: da042e7 | src/lib/wallet/claims.test.ts | src/copy/collect.ts

Red: 16 failed, 120 passed in the first four suites. The missing-handler
case also failed on the original hook. Green: 1,177 passed across the four
suites, the rendered History tests and the copy checks. All seven mutation
probes were caught and restored. Independent review is pending.

## 2026-12-06 - Iteration 3 kickoff, wallet discovery (#57)

The Project's Iteration 3 starts December 25 on its calendar. Work began early
with the P0 wallet onboarding carryover from release Sprint 05. The installed
account provider reads the injected extension's `enable` method when selected.
A wallet can publish its entry before that method becomes available.

| Behavior | Red result on the pre-fix branch | Mutation caught after the fix |
|---|---|---|
| Offer only wallets with a callable connection method | A null entry, an empty object and a non-callable method all returned usable | Accepting any defined entry failed all three cases |
| Discover a late mobile wallet without prompting it | Rechecking registered an incomplete Nova entry | Registering on presence alone failed the discovery test |
| Omit unavailable mobile connection options | A remembered SubWallet entry appeared as a connection button | Removing the mobile filter restored the button |
| Recover on the current route if the selected wallet disappears | A stale selection still called the provider | Skipping the last availability check called it again |
| Keep the draft when a desktop wallet is unavailable | The explanation instructed the user to reload | Restoring the reload instruction failed the copy assertion |

- TDD-red: 8c8791f | src/lib/connect/extensionList.test.ts | src/lib/connect/extensionList.ts
- TDD-red: 8c8791f | src/features/connect/ConnectWallet.test.tsx | src/features/connect/ConnectWallet.tsx
- TDD-red: 4e2b74d | src/lib/connect/extensionList.test.ts | src/copy/connectWallet.ts
- TDD-red: 4e2b74d | src/lib/connect/extensionList.test.ts | src/lib/connect/extensionList.ts

Green: the two focused suites passed all 53 tests. Five of five behaviors in
this change have red, green and caught-mutation evidence for review. Issue #57
remains open for verified mobile app links, cross-browser draft handoff,
real-wallet qualification and independent review.

## 2026-12-06 - Iteration 2 responsive layout (#100, #101)

The phone header uses the brand mark and scrolls with the page. From 768px it
stays at the top with the full wordmark. The Add funds shortcut appears from
1024px. At smaller widths Funds remains in the navigation. The daily summary
can wrap beside the other market controls with smaller gaps on phones.

- Red run on main at `588fbac`: after scrolling 400px on a 390px phone, the
  header's bottom edge was still at 56px and its logo was 4.76 times as wide as
  it was tall. At 768px the connected header still showed Add funds.
- At 200% root font size the summary ended at 339.97px on a 320px viewport.
  At 390px it occupied a row by itself.
- Mutation probes: restoring the old logo, sticky behavior and Add funds
  breakpoint failed the phone and tablet checks. Restoring the fixed summary
  and original gap failed both enlarged-text checks. After restoring the fixes,
  all 24 browser cases passed.
- The browser fixture renders the shipping bars and styles with deterministic
  market and wallet state. It checks both sides of the header breakpoints and
  retains the desktop controls. Live daily ticker data remains tracked by #52.

Five layout behaviors have recorded red, green and mutation results: the phone
logo, phone scrolling, tablet shortcut breakpoint, 320px summary overflow and
390px summary wrapping. Independent review of the five remains pending.

- TDD-red: 916a384 | e2e/layout/header.spec.ts | src/components/layout/Header.tsx
- TDD-red: 916a384 | e2e/layout/market-summary.spec.ts | src/pages/Trade.tsx

## State on 2026-11-28

When planning moved to the project:

- `main` holds sprints 0 to 4 and 10, the venue team's PRs #39 to #44, #46 and
  #47, #45, #49 (TDD in CI and the mainnet plan), #51 (the TDD rule in every
  coding agent's file), #53 (issue #52, front-end half), #54 and #48 (the
  venue team's layout fix; `main` at `92b8ae1`).
- The next piece of work was sprint 5 (Get a wallet). What comes next is now
  the project's current iteration.
- Open then: issue #52, until the venue team serves the 24-hour block (X14).
  Follow-ups from #48's review: Ajeesh's answers to its points 3 and 4 (one
  row at tablet width, a compact top bar on phones), and our fix for the #53
  sentence that will not shrink at 390 px.
- Outside dependencies: X1 to X14 in `MAINNET-RELEASE-PLAN.md` section 2.

## How work flows

1. Work comes from the GitHub Project (https://github.com/orgs/Mitrio-Exchange/projects/1).
   One branch per item, from the latest `main`. Link the pull request to its item and move the item as the
   work moves. When `main` moves, merge it into the open branches.
2. Work is test-driven (`HANDOVER.md` section 7): each behaviour's test is
   written first and seen failing (red), then passes (green), then a
   deliberate break of the code shows the test catches it (mutation probe).
   Each section below records its red runs and probes. Sprints 1 to 3 did
   not record them; from sprint 4 every piece of work does. From 2026-11-25 CI
   enforces it (`HANDOVER.md` 7.1): `check-tdd` fails a branch whose changed
   module has no changed test reaching it, and `check-pr-body` fails a pull
   request without red, green and mutation evidence for changed behavior.
3. Work is done when `tsc` is clean, every test passes with `.env.example`
   sourced, `yarn guards` and `yarn build` pass, an independent review has been
   answered, the project item is moved, and this file records the outcome.
4. Work that hits an outside dependency ships what it can, marks the rest in
   its project item, and names who it waits on. It never fakes the missing
   part.
5. New GitHub issues are read at the start of each working day and raised for
   the project (Ajeesh manages it), unless one blocks the journey and is fixed
   at once (as #52 was). Work that waits on another team is an X row in
   `MAINNET-RELEASE-PLAN.md` section 2.

6. At sprint close, reconcile the behaviors delivered against the Project
   acceptance criteria and the final diff. Record how many have a verified
   failing test, passing result and caught mutation out of the total delivered.
   An item with a gap stays open. See HANDOVER section 7.1 for the evidence row.

## 2026-12-06 - Verifiable test-first evidence for every sprint

- Green evidence and PR scope: before the change the guard returned success
  for a missing green run, a misleading heading and a docs-only declaration
  on a code change. The new tests expected exit 1 and received 0.
- Commit order and source coverage: the same suite showed that a missing
  checkpoint or a test committed alongside its implementation also passed.
  The CI check now compares the actual PR base and head and reads the newly
  recorded checkpoints. Unit and browser regression files are accepted.
- Compatibility: the first checker rejected a documentation correction to
  historical evidence and a Markdown heading with trailing spaces. Both cases
  were captured before their fixes and now pass.
- Mutation probes: removing the green check, accepting missing evidence,
  allowing implementation in the red commit, rechecking historical
  documentation and dropping whitespace handling each failed its regression.
  Removing the docs-only diff check exposed a missing configuration case.
  Adding it caught the mutation, then passed against the restored checker.
- Test command: `yarn test:scripts`. For review, compare the red commits
  below with the passing run on the PR. The distinct behaviors are green
  evidence, docs-only classification, coverage of changed implementation
  files, commit order, historical notes and Markdown heading compatibility.

- TDD-red: cbd75e4 | scripts/checkTdd.test.mjs | scripts/check-pr-body.sh
- TDD-red: cbd75e4 | scripts/checkTdd.test.mjs | scripts/check-sprint-evidence.mjs
- TDD-red: ea89fb3 | scripts/checkTdd.test.mjs | scripts/check-pr-body.sh
- TDD-red: ea89fb3 | scripts/checkTdd.test.mjs | scripts/check-sprint-evidence.mjs

## Plan (frozen 2026-11-28)

The sprint list as planned on 2026-11-25 in `MAINNET-RELEASE-PLAN.md`, with each
status as of 2026-11-28. It is no longer updated: the project's iterations
replace it.

| # | Branch | Stories | FC | Size | Outside dependency | Status |
|---|---|---|---|---|---|---|
| 0 | `sprint-00-handover` | Handover, AI prompt, backlog, this plan, review | - | S | none | merged |
| 1 | `sprint-01-journey-defects` | A1, D6 | 01, 11, 14 | 2 d | none | merged |
| 2 | `sprint-02-one-vocabulary` | A2 part 1: Funds, Add funds, Transfer, header, navigation, shared, `TERMS`; inline-copy guard warns | 08, 14 | 3 d | none | merged |
| 3 | `sprint-03-indexer-client` | B1 | 09 | 3 d | none (fixture); Q3 to go live | merged |
| 4 | `sprint-04-setup-one-screen` | A3, D1 | 03, 04 | 3 d | Q7; K1 (default applies); V3 for the sponsored path | merged (#50) |
| 5 | `sprint-05-get-a-wallet` | A4 | 04 | 2 d | W1 (default applies) | todo |
| 6 | `sprint-06-add-funds-in-place` | A5 | 05 | 3 d | none for this slice | todo |
| 7 | `sprint-07-history-v2` | B3, A2 part 2; inline-copy guard fails | 09, 14 | 3 d | none | todo |
| 8 | `sprint-08-send-to-wallet` | A6 without lost-reply resolution (the network pays withdrawals: PR #42) | 06 | 3 d | V8 to close FC-06 | todo |
| 9 | `sprint-09-funds-one-balance` | A7 without USD | 08 | 2 d | none | todo |
| M1 | | **Milestone: the beginner journey is usable end to end, about 14 actions. First internal walkthrough on the reset testnet** | | | | |
| 10 | `sprint-10-adopt-venue-pr33` | R1 (jumped the queue: runs after 2, before 3) | 09, 16 | 1 to 2 d | PR #33 (merged 2026-11-19) | merged |
| 11 | `sprint-11-indexer-transfers` | B2 | 09 | 2 d | Q3, venue handlers in the testnet indexer | todo |
| 12 | `sprint-12-demo-mode` | A9 demo half | 14 | 3 d | none | todo |
| 13 | `sprint-13-remove-legacy` | D3, D2 (nginx half done in PR #43) | 03, 15 | 2 d | none | todo |
| 14 | `sprint-14-advanced-form` | C1 (tick and lot display done in PR #41) | 12 | 2 d | none | todo |
| 15 | `sprint-15-advanced-controls` | C2 remainder: the review preference and market-order estimate (time in force, maker only and expiry done in PR #44) | 12 | 2 d | none | todo |
| 16 | `sprint-16-indexer-trades` | B4 | 09 | 3 d | Q8 (vector and `formats.md` section 10), Q3; PR #33 done | blocked |
| 17 | `sprint-17-home-markets` | A8, B6 (issue #52), markets sort and movers | 11, 10, 12 | 3 d | X14 for 24-hour figures (venue team, #52); sparklines need 16 or Q4 | todo |
| 18 | `sprint-18-advanced-speed` | C3 | 12 | 3 d | none | todo |
| 19 | `sprint-19-exit-screen` | D4 | 16 | 3 d | halted testnet drill; PR #33 done | blocked |
| 20 | `sprint-20-help-usd-charts` | A9 help half, A7 USD, B5 | 14, 08, 10 | 3 d | Q4; B4 for ranges | todo |
| 21 | `sprint-21-network-profiles` | E1 | 15 | 2 d | mainnet values: X1, X2, X4 | todo |
| 22 | `sprint-22-release-hosting` | E3 | 15 | 3 d | Ajeesh's hosts | todo |
| 23 | `sprint-23-operations` | E4: observability, status, runbook, RPC fallback | 15 | 3 d | Ajeesh's monitoring | todo |
| 24 | `sprint-24-security-hardening` | E5 | 03, 15 | 3 d | K1; an independent reviewer | todo |
| 25 | `sprint-25-legal-content` | E6 | 14 | 2 d | counsel, Ajeesh | todo |
| Q1 | qualification | testnet journey, `e2e/` on a schedule, live evidence per FC row | section 4.3 | 4 d | testnet | todo |
| Q2 | qualification | accessibility and performance budgets | section 4.2, 4.4 | 4 d | none | todo |
| Q3 | qualification | `UX.md` section 8 usability test | section 4.1 | 4 d | testers, demo mode | todo |
| Q4 | qualification | D5 two independent origins; exit drill | 15, 16 | 3 d | X9, Ajeesh's hosts | todo |
| 26 | `sprint-26-mainnet-candidate` | E2, E7 (candidate) | all | 2 d | X1 to X4, X13 | blocked |
| 27 | `sprint-27-add-from-another-network` | FC-07 bridge handoff and qualification | 07 | 3 d | decision L1; Hyperbridge confirmation | todo |
| 28 | `sprint-28-waiting-trades-to-the-end` | FC-02 remainder | 02 | 2 d | none (indexer outcomes after 16) | todo |
| B | closed beta | E7 | all | 2 weeks | mainnet venue | todo |
| L | launch | E7 | all | - | go/no-go signed | todo |

Critical path for O1: sprint 3 (done in code), then Q3 (a testnet indexer with the venue
handlers), then sprint 11, then Q8 (the outcomes test vector) and an indexer
that checks `outcomes_root`, then sprint 16. PR #33 is merged.

---

## Sprint 0: handover, backlog and plan

Branch `sprint-00-handover`, from `main` at `3af42c4`.

Done:

- `reviews/2026-11-18-full-review.md`: an independent review of the whole
  repository against O1, O2, O3 and rebrandability, with a state map, defects
  by file and line, the backlog and this sprint order.
- `HANDOVER.md`: the project summary for Vivek.
- `AI-ASSISTANT-PROMPT.md`: the prompt for an AI coding assistant.
- `RELEASE-BACKLOG.md` and this file.
- `README.md`, `ROADMAP.md`, `FEATURE-COMPLETION.md` and `CLAUDE.md` point at
  them; the learnings note in `CLAUDE.md` says what to do on a machine without
  Ajeesh's maintained copy.

Not done: nothing in code. The review did not see PR #33's diff; sprint 10
checked every statement about it against the merged diff (see sprint 10 and
the note at the top of the review).

---

## Sprint 1: journey defects

Branch `sprint-01-journey-defects`, from `sprint-00-handover`. Stories A1 and
D6. Defect IDs are those in `reviews/2026-11-18-full-review.md`.

Done:

- 3.1 C2: notification links come from `lib/routes` (`WALLET`, `transferLink`,
  `historyLink`); no `/transfer/PDEX`, no `/history`, no `/balances`. The
  removal notice no longer says "Don't worry your funds are safe".
  `notifications.test.ts` checks every href with `isAppPath`
  (`lib/routes/appPaths.ts`) and that none goes through a redirect.
- 3.1 C3: `lib/routes/history.ts` exports `HISTORY_TAB`, `historyTab` and
  `historyLink`; History, the notifications, OrderRecovery, SetPriceTrade,
  SimpleTrade and WaitingTrades all use them.
- 3.1 C4: the trading bar's market select lists `useMarkets()` (the Markets
  page's hook) through `lib/trading/marketOptions.ts`, navigates with
  `TRADE.trading`, is disabled while a trade step is open, and keeps the
  current market with a `MARKET_SWITCH` note when nothing is listed (loading,
  failed or empty) or only one market is. Never an empty select.
- 3.1 C5: `lib/connect/afterConnect.ts`. Connecting stays on the page it
  started from (query and typed draft kept); only `/` and `/trading` go to the
  landing market. ConnectWallet tests go through the real done screen.
- 3.1 C6: "created the first time you trade" replaced by
  `ADD_FUNDS.needsDevice`; Transfer links to the device page
  (`DEVICE_ACCESS.setup`, `/wallet/accounts`) beside that sentence only.
- 3.1 C7: the connect flow's Advanced step says backup files load from Wallet,
  backups (`CONNECT_WALLET.backupFile`). No Google Drive, no "account menu".
- 3.1 C8: language select removed from Settings.
- `/rewards`: out of the nav, route removed (the catch-all sends it to
  `/markets`), `TRADE.rewards` and `pages/Rewards.tsx` deleted.
- 3.4 U1: `num`, `usd`, `pct` return `UNKNOWN_FIGURE` (the ticker's hyphen,
  reused) for missing input or any string that is not a plain decimal. Real zero stays
  zero; `usd(0)` was "$0.00" by accident and is now so on purpose.
  `lib/format.test.ts` is new. No existing test asserted "0 for undefined".
- 3.4 U2: `orderStatusText` shows `ORDER_STATUS.unknown` for a missing status
  in Pro open orders and in History's open orders and order history.
- 3.4 U3: `tradeToneClass` paints a recent trade with no `price_change` in the
  neutral text colour.
- 3.4 U6: a blank wallet address on Add funds shows `ADD_FUNDS.addressUnknown`
  and no Copy button.
- CSV file names start with `CSV_PREFIX`, a slug of `BRAND.wordmark`.
- `check-brand.sh`: every name matches case-insensitively, the current one as
  `polkadex[ -]?orderbook`. Planted `dexifi`, `polkadex-orderbook`,
  `POLKADEX ORDERBOOK` and `PolkadexOrderbook` in a new file: all caught;
  "Polkadex chain": passes. Excludes unchanged.
- D6: `ci.yml` runs `yarn guards` in place of four named guards.
- New copy decks `marketSwitch`, `orderStatus`, `connectWallet`, checked in
  `copy.test.ts`; two sentences added to `ADD_FUNDS`.

Review fixes (independent review of sprint 1, "ship after fixes"):

1. Stored notifications keep their old hrefs in localStorage, so
   `lib/routes/notificationHref.ts` maps them on read in `normaliseLog`:
   `/transfer/<coin>` to the transfer form, old tab names to current ones,
   legacy paths through the redirects, anything naming no page to no link.
2. `num`, `usd`, `pct` accept a string only if it is a plain decimal, so
   "0x1A", "12abc" and "1,234.5" are unknown, not 0, 12 and 1.
3. Corrected this section's note on `CLAUDE.md` (fixed by the coordinator);
   the notifications comment names `isAppPath`, now an exported route list
   (`APP_PATHS`) with a test against `App.tsx`'s literal routes.
4. `claimTransfer`, `customTransfer`, `removeTradingAccount` and `claimReward`
   deleted (never emitted). The two transfer notices link to the Deposits and
   Withdrawals tabs; the test asserts every History link names a real tab.
5. Brand guard current name case-insensitive, as above.
6. The switcher keeps a stale list on a failed refresh; the failure note shows
   only when nothing is listed.
7. Transfer's setup link shows only with the needs-device sentence.
8. `pct` uses `tickerChange`, so 0 reads "0.00%" in both.
9. Tests: switcher disabled while an Advanced order waits for unlock (and
   enabled after); a History row with a missing price shows `UNKNOWN_FIGURE`;
   a typed amount survives a first connect plus the finish decision on the
   Trade screen. That last test drives `afterConnectPath` directly rather than
   mounting ConnectWallet, whose provider mocks conflict with the Trade
   test's; ConnectWallet's own tests cover its finish() through the done screen.
10. `afterConnectPath` stays on every page; only `/` and `/trading` go to the
   landing market.
11. `core/helpers/fillReport.ts` reads missing or unparseable quantities as
   unknown (`null`): "Some PDEX traded. We could not read how much." and a
   neutral title (`FILL_REPORT`), never "Filled 0". Its old test asserted 0
   and was corrected.

Results after the review fixes: `tsc` clean; 205 test files, 3341 tests pass
with `.env.example` sourced; `yarn guards` passes all nine; `vite build`
succeeds.

Not done, with reasons:

- D6 is only partly met: its criteria name an inline-copy guard and a
  chain-literal guard that do not exist yet (sprints 2 and 7). They will run in
  CI as soon as they are added to `package.json` "guards".
- The rest of the notification copy is still protocol words ("trading
  account", "funding account", emoji). That is A2, sprints 2 and 7.
- `CLAUDE.md`, `HANDOVER.md` and `AI-ASSISTANT-PROMPT.md` no longer say CI
  runs only some guards; the coordinator fixed them during review.
- `transferToTradingAccount`, `transferToFundingAccount` and
  `newTradingAccount` are kept; only `newTradingAccount` is emitted today.
- The maintained UX learnings file is not on this machine, so the local copy
  was not diffed. Ask Ajeesh for the current file before a release.

Self-review:

1. Which assumption did I make fastest? That "a trade or market page" means
   `/trading/:id` only; the review widened it to every page (fix 10). Second: that the Add funds address can be empty.
   `ConnectGate` already blocks an empty `mainAddress`, so U6 is a defensive
   branch and its test has to use a blank (`"   "`) address to reach it.
2. Did I do what the learnings warn against? The tone fix also turns an exact
   zero `price_change` neutral, like the ticker's "flat". That is a behaviour
   change beyond U3, stated rather than hidden. I also first missed that
   `parseFloat` reads a prefix, and that stored notifications outlive the
   producer fix; the review caught both (fixes 1, 2). History's
   transfers still show "-" for a missing status, which is the unknown figure,
   not a value, but is not words.
3. What did I delete or skip? Deleted `pages/Rewards.tsx`, `TRADE.rewards` and
   the language select; nothing else used them. `usd` and `pct` have no
   callers, so their fix is latent. History's tab labels and the Trade screen's other typed
   words remain (A2).

---

## Sprint 2: one vocabulary

Branch `sprint-02-one-vocabulary`, from `sprint-01-journey-defects`. Story A2
part 1. Words only: no layout or flow was redesigned.

Done:

- Navigation (`lib/routes/nav.ts`): Markets, Trade, Funds, from `TERMS`. Wallet
  and Activity are gone from the bar; History is linked from the Funds page and
  its page title is `TERMS.history`. No Home link (no Home page until sprint 17).
- View toggle: `TERMS.simple` / `TERMS.advanced`; the terminal's error label is
  `TERMS.advancedView`. No user-visible "Pro" remains (identifiers keep `pro`).
- New decks: `shell` (header, drawer, connect prompt), `funds`, `moveFunds`,
  `sendToWallet`, `collect`, `unlock`. Funds page heading "Funds"; panels
  "In your wallet" and "Ready to trade", column "In waiting trades"; Send to
  wallet sits on the Ready to trade panel. The transfer page is titled Add
  funds or Send to wallet by direction, its switch uses the same terms, its
  button is `TERMS.confirmInWallet`, "Asset" is "Coin". Send to wallet offers
  the wallet first, another network second (review 2.2 stuck point 9).
  ReadyToClaim, `lib/wallet/claims.ts`, `lib/wallet/transfer.ts`,
  `lib/account/lockState.ts` read from decks; claims say "collect"
  (UX.md 3.3); an unknown fee coin is said in words, never "".
- Account menu: This device (to `/wallet/accounts`), Settings, Disconnect.
  "Add money" is Add funds; "Connect Wallet" is `TERMS.connectWallet` in the
  header, `_shared`, Trade, ConnectWallet title and ConnectPrompt.
- UnlockModal (review 3.2 S2): no "encrypted". It says the key is kept in this
  browser, can trade within the device limits and cannot send funds out.
- `TERMS` gained `collect`, `markets`, `trade`, `inWallet`, `readyToTrade`,
  `inWaitingTrades`, `simple`, `advanced`; `UX.md` 6.1 gained the three
  balance names and Collect. Decks no longer retype terms (`addFunds`,
  `buyCoins`, `pricedOrder`, `waitingTrades`, `priceDraft`, `resultBalances`,
  `connectWallet`, `tour.ts`).
- Chain literals: `connectionStatus.ts` uses `CHAIN.name`; the two
  `core/constants` errors use `CHAIN.nativeSymbol`.
- `copy.test.ts` finds every deck with `import.meta.glob` (865 cases), fails
  when a deck types a multi-word term as a string, and checks that the per-deck
  allow list is used, real jargon, and reasoned. JARGON gained "node", "chain"
  (catches "on chain") and "sponsor". `stopTrade`, `waitingTrades` and
  `recentPrices` (Simple screens) were reworded to "the exchange" and "the
  network" to pass without an exception.
- `scripts/check-inline-copy.sh` (bash 3.2; `--fail` or
  `INLINE_COPY_MODE=fail`; `--list`), in `yarn guards`, warn mode.
  **51 findings at first** (62 after the review added toasts, below): TradingAccounts 10, Faucet 8, ConnectWallet 8,
  History 6, Bridge 3, CancelAllOrdersButton 3, TourCard 2,
  NotificationsPanel 2, ErrorBoundary 2, and one each in Trade, Markets,
  Legal, PriceChart, SettingsPanel, Maintenance, BridgeFees. Planted samples
  (title, aria-label, template label, one-line and multi-line JSX text) are
  caught; the old Wallet, Transfer and ReadyToClaim each produced findings.
- Tests: new `pages/Funds.test.tsx` (Funds and Send to wallet had none) and
  `components/layout/Header.test.tsx`; existing tests that asserted old wording
  (Trade drafts, Transfer, AddFunds flow, History, UnlockModal, lockState,
  claims, transfer, nav) now import the decks. Negative assertions have
  positive twins.

Results before review: `tsc` clean; 207 test files, 3512 tests; guards pass
(inline-copy warned 51); `vite build` succeeds.

Review fixes (independent review of sprint 2, "ship after fixes").

Answered questions: Collect is kept as the term; Confirm in wallet for both
directions is correct (no direction signs with the device key, now tested);
History stays under Funds; Send to wallet stays on the Ready to trade panel.

1. The withdraws provider's toasts and errors ("Processing Claim Withdraw ...
   block is finalized", "withdrawn your assets to your funding account") come
   from `COLLECT`. Every sentence about collecting links to History's
   withdrawals tab (`historyLink(HISTORY_TAB.withdrawals)`): the Funds page's
   History link (moved into the title row), Send to wallet's note, and the
   transfer result, which lands on withdrawals for a send and deposits for an
   add (it went to Open Orders). Tab labels stay for sprint 7.
2. `transferProgress` and `deviceTrade` reworded ("the exchange", "the
   network") and removed from the allow list; `UX.md` 3.2 and 3.3 amended.
3. (Superseded on 2026-11-23 by PR #42: the network pays withdrawals, ruling
   74, seen in the #39 testnet run, so a ready send says the network is
   sending it and collecting is a fallback.) "On their way to your wallet" is
   now "not ready to collect yet".
   `src/venue/README.md` (ruling 74) says verifiers pay a leaf on their own
   while a lane is open, but the app does not read that state until sprint 8
   and it is unproven live, so `COLLECT.afterSend` says "You may need to
   collect your coins in History later. That costs a small network fee."
   Send to wallet's page, the send form and the transfer result all use that
   one sentence (`SEND_TO_WALLET.collect` is `COLLECT.afterSend`).
4. The send form shows `SEND_TO_WALLET.collect` above "Confirm in wallet",
   with a test that it is above the button and a twin that it is absent when
   adding.
5. The allow list is frozen: a fixed set of seven decks, each with a `MAX`
   count of jargon strings (deviceSetup 17, deviceAccess 9, deviceRemoval 28,
   depositRecovery 13, orderRecovery 4, cancelRecovery 5, recoveryPrivacy 2).
   A count over max fails; under max fails with "Lower MAX.x to n".
6. Guard: an unknown `INLINE_COPY_MODE` exits 2; "/*" inside a "..." or
   `...` string on the line no longer opens a comment; `toast(...)`,
   `toast.error(...)` and the like with 3+ words are reported. Checked with
   mawk (this machine's awk; no gawk features used). Findings: **62** (51 +
   11 toasts in ConnectWallet, Bridge, TradingAccounts; the string fix found
   none). One and two word labels are a documented gap: counting them gives
   212 findings, mostly button names and headings, which would bury the
   sentences. Blind spots, also in the script header: 1-2 word labels; strings in
   expressions, function arguments, `purpose="..."`, `new Error(...)` and
   `onHandleAlert(...)`; prose lines with quotes or brackets; multi-line
   strings; "/*" inside a '...' string or multi-line template.
7. Tests: `core/hooks/useWithdraw.test.tsx` pins that a send is signed with
   `walletKey(main, getSigner(main))`, never the device; the Header test
   checks Funds is `aria-current` on `/wallet/activity`.
8. `UX.md` "Activity" to History (lines 148, 311). `TERMS` now has
   `inSentence`, so sentences name terms mid-sentence ("or add funds", "to
   collect") from `TERMS`; the terms.ts claim now says inflected forms
   ("Collecting...", "sends") still need a hand check. Removed
   `COLLECT.accepted` and its only caller `withdrawAcceptedMessage` (no screen
   used it). Tour "Add money" is `TERMS.addFunds`. The button between the
   Funds panels says Add funds. `UNLOCK.noDevice` no longer tells a
   connected user to connect. Lowercase terms in sentences come from
   `inSentence(TERMS.x)` (pricedOrder, addFunds, collect).

Results after the review fixes: `tsc` clean; 208 test files, 3525 tests pass
with `.env.example` sourced; `yarn guards` passes all ten (inline-copy warns
62); `vite build` succeeds.

Not done, with reasons:

- Recovery decks keep "node" and "chain" under the frozen allow list
  (`deviceSetup`, `deviceAccess`, `deviceRemoval`, `depositRecovery`,
  `orderRecovery`, `cancelRecovery`, `recoveryPrivacy`). Not mass-rewritten,
  per the brief; `deviceSetup` goes with A3 (sprint 4).
- `TRANSFER_PROGRESS` still says "transfer"; the transfer page still has two
  directions and a code-level funding/trading model until sprints 8 and 9.
- The withdraws provider still passes chain and gateway error text through
  `onHandleError` unchanged when signing or the venue fails; only the errors
  it throws itself are from the deck.
- `core/constants/notifications.ts`, History's tabs and empty texts,
  ConnectWallet, TradingAccounts, Faucet, Bridge: A2 part 2 (sprint 7) and
  later. `ErrorMessages` in `core/constants` still say "funding account" and
  "atleast"; only the token symbol was fixed.
- Trade.tsx passes `purpose="place this order"` to UnlockModal (a prop the
  guard does not scan), and its stat labels ("Last", "24h Volume") are typed.
- Chain and token literals left: `lib/hyperbridge/substrateToEthereum.ts`
  (`web3Enable("Polkadex Bridge")`, console text, two errors),
  `ethereumToSubstrate.ts:58`, `config/bridge.ts:82-90`,
  `core/helpers/getChainFromTicker.ts`, `isAssetPDEX.ts`,
  `signAndSendExtrinsic.ts:23` (asset ids), `Bridge.tsx` `AUTOSWAP_PDEX`.
  Bridge files are sprint 13 or later; there is still no chain-literal guard.
- Account menu has no Help or Status (they do not exist yet).
- The maintained UX learnings file is not on this machine, so the local copy
  was not diffed. Ask Ajeesh for the current file.

Self-review:

1. Which assumption did I make fastest? That "Collect" is UX.md's word: 3.3
   uses "collected" in the Returned row and A6 names a "Collect" button, so I
   added it to `TERMS` and 6.1. Second: that the transfer button can be
   `Confirm in wallet` for both directions. Send to wallet is signed by the
   wallet (`useWithdraw` uses the main address signer), so it is true today,
   but a reviewer should confirm no direction signs with the device key.
2. Did I do what the learnings warn against? Moving History out of the bar
   removes a top-level route on desktop and mobile alike (no 5.9 drift), and
   the Funds page links it; but it is one more click. Also, the new Funds
   test asserts "deposit" and "withdraw" are absent from rendered text, which
   would break if a coin were named so; it uses a fixture coin.
3. What did I delete or skip? Deleted `ADD_FUNDS.have` (its caller moved to
   `MOVE_FUNDS`) and the "Withdraw" button under the wallet panel (moved to
   Ready to trade as Send to wallet). Removed the Wallet item from the account
   menu (Funds is in the bar). The inline-copy guard misses strings inside
   ternaries and prose lines with quotes, so 51 is a floor, not a count.

Fixes from Vivek's review of PR #36 (2026-11-20), test-driven:

- `src/lib/onboarding/tour.ts` still said "trading account" and claimed there
  is no second account, which is false while Funds shows the wallet apart from
  what is ready to trade (review C12, shown on Markets). The walk-through's
  sentences now live in `src/copy/tour.ts` in plain words. Red first: the new
  test failed on the missing deck; then it passed. Probe: putting "There is no
  second account." back into the deck fails the test; restored.
- `scripts/check-inline-copy.sh` exited 0 in warn mode at any count. It now
  fails above a `BASELINE` of 62, so the count can only go down. Probe: one
  typed sentence added to a screen made the guard exit 1 at 63; removed.

---

## Sprint 10: adopt venue PR #33

Branch `sprint-10-adopt-venue-pr33`, from `sprint-02-one-vocabulary` rebased on
`main` at `31f96ac`, which merged venue PR #33 (`venue/api-d36488f`, commits
`6359ad2` to `083fd83`) on 2026-11-19. Story R1. It jumped the queue: the order
is now 0, 1, 2, 10, 3, 4 and on, and the branches merge in that order.
`src/venue/` and `.env` untouched.

Done:

- Disputed holds in plain words. Since ruling 82 the venue service writes
  "DISPUTED: the slow lane waits for a dispute on an earlier snapshot" for a
  held slow-lane claim, and History printed every status as it came ("READY:
  fast lane, paid at once", "WAITING: slow lane opens at block 1300 (now
  1100)", "CONFIRMED"). `lib/wallet/transferStatus.ts` (import-free) reads the
  word before the reason into a kind per direction; `copy/transferStatus.ts`
  words each kind; History's deposits and withdrawals, on screen and in the
  CSV, show only those words. A dispute hold reads `COLLECT.held` (reworded
  in review, below). No time is said. An
  unknown or missing status reads "We do not know where this stands yet.",
  never the value (it was the raw text, or "-").
- The collect panel (`ReadyToClaim`) says `COLLECT.held` in place of its usual
  line when a not-ready send is held (`claimState` settling now counts `held`;
  `isHeld` in `lib/wallet/claims.ts`). Tests pin that a held send is settling
  and never claimable, gets no Collect button beside a ready one, and that the
  withdraws provider claims only the ready leaf of a snapshot with a held one.
- Places searched for a status shown to the user: History (both lists and the
  CSV), the collect panel, Transfer progress (`TRANSFER_PROGRESS` shows no
  withdrawal status), notifications (none carries a status), the withdraws
  provider's toasts (from `COLLECT`). Only History printed one.
- The exit gate in the service layer, for sprint 19: the service's
  `ChainReader.exitRecord` calls the venue layer's `exitRecord` on the shared
  connection; `venueService().exitStatus()` returns `{ state: "open",
  snapshotId }` or `{ state: "closed", reason, refusal, refusals, detail,
  opensAt, now }` (`venue/exitStatus.ts`). `reason` is the plain sentence from
  `copy/exitStatus.ts` (one per `EXIT_REFUSALS` name, an unknown name said as
  not known); `detail` is the venue's own sentence (`exitRefusalText`) for
  Advanced. Tested against a mocked chain per the venue README's mock notes
  (halted, haltedSince, openDisputes, exitDelay at the finalised head), each
  refusal, the open twin and a failed read. No `src/venue` change was needed.
- Docs: `INDEXER.md` section 1 has the file (`snapshots/<id>/outcomes.scale`),
  format reference (`formats.md` section 10, `OutcomeRecord`), the root
  (`outcomes_root`, last in the 198-byte summary), the rule, and the test
  window's place (venue repository `docs/outcomes-vectors.json`; ask to copy
  it into `src/venue/fixtures`); `VenueSnapshot` gained `outcomesRoot`;
  `VenueTrade` and `VenueOrder` are marked unconfirmed until section 10 is
  read. `ARCHITECTURE.md` 3.2, `ROADMAP.md` (V1 done, Q8 partly answered, PR
  #33 rows), `HANDOVER.md` sections 2, 4, 5 and 7 (PR #33 row removed; V9
  genesis answered), `RELEASE-BACKLOG.md` (R1, B4, D4), the matching-engine
  whitepaper (ruling 84's fee split) and a dated note at the top of the
  2026-11-18 review listing its corrections.
- Searched outside `src/venue` for what PR #33 changes: no switch over the
  venue's `ClaimState` (only `disputeThrough` is imported); `Snapshots` is read
  only through the runtime's metadata, by name, so the longer summary changed
  no reader; no read of the fee account or treasury share (the venue's
  `removedReads.test.ts` scans all of `src`); nothing refused an account that
  is another's trading key (ruling 83); the old genesis `0xd05df810...` is in
  no tracked file. It is still in the local, read-only, git-ignored `.env`.

Verified against the diff (what the docs said about PR #33): `outcomes_root`,
the 198-byte summary, `exitGate`, the disputed hold and the 17 November genesis
are all in it. Corrections: it names the outcomes format but does not carry
`formats.md` section 10 or the test window (B4 and the review said "file
format"); `.env.example:327` was the 28 October genesis, as the review feared;
it does not give the pallet's start block (V9); it wired the dispute hold into
the venue service itself (V11). It also removed the fee account (ruling 84) and
changed registration (ruling 83), which no doc foresaw and nothing here used.

Results before review: `tsc` clean; 212 test files, 3622 tests pass with
`.env.example` sourced; `yarn guards` passes all ten (inline-copy warns 62,
unchanged); `vite build` succeeds.

Review fixes (independent review of sprint 10, "ship after fixes"):

1. `ExitNotOpen` is a missing, disputed or revoked base as well as a recovery
   record. `exitStatusOf(gate, record)` now takes the `ExitRecord`; only a
   governance (recovery) base says to collect in History
   (`EXIT_STATUS.recovered`); otherwise "You cannot take your coins out this
   way right now."
2. Only the first refusal was worded, so `[ExitTooSoon, DisputePending]` read
   "after a set wait" with `opensAt` null. While the venue is halted and
   `opensAt` is null, the bar no wait clears (`ExitNotOpen`, `DisputePending`)
   is worded; `worded` names it, and `refusal` stays the chain's first for
   details. Tests for `[ExitTooSoon, DisputePending]`, `[ExitTooSoon,
   ExitNotOpen]` and `[DisputeWindowOpen, DisputePending]`, with twins.
3. History's held test counts the sentence (row and panel: two) and asserts
   the waiting and mixed lines are absent, so the shared sentence no longer
   lets a wrong panel pass.
4. A revoked send: "A safety check stopped this send. You cannot collect it
   for now. This page will say what happens next." No outcome promised; V10
   asks the venue team what a revoked send means for the user.
5. `exitStatus()` no longer rejects with the chain's sentence: a failed read,
   or a runtime from before ruling 82 (config error naming `VENUE_PALLET`), is
   `{ state: "unavailable", reason: EXIT_STATUS.unreadable, kind }`. Tests:
   network, config, unknown; and the reader with the pallet present but no
   `ExitDelay` or `HaltedSince`.
6. The collect panel uses the held line only when every not-ready send is
   held; with some held and some only waiting it shows the usual line and
   `COLLECT.someHeld` ("Some of them are in a safety check."). The withdrawal
   table is typed `Record<StatusWord, ...>` from the service's
   `TransactionStatus`, so a new status word fails the build (checked with a
   probe file), and a test drives every `laneStatus` branch to a known kind.
7. Answered question 4: "wait until it ends" read as a promise. Held: "A
   safety check is under way. You cannot collect these coins for now. This
   page will say what happens next." Exit (`DisputePending`): "A safety check
   is under way. You cannot take your coins out until it ends." Tests assert
   no outcome words.

Results after the review fixes: `tsc` clean; 212 test files, 3647 tests pass with
`.env.example` sourced; `yarn guards` passes all ten (inline-copy warns 62);
`vite build` succeeds.

Not done, with reasons:

- No screen reads `exitStatus()`; that is sprint 19. Its words are a draft
  for the venue team to confirm (V10). Turning `opensAt` (a block) into a time
  is the screen's job.
- The outcomes test window and `formats.md` section 10 are not in this
  repository (Q8), so `VenueTrade` and `VenueOrder` stay unconfirmed.
- The pallet's start block on the reset testnet (V9) is not in PR #33.
- The local `.env` still carries the old genesis; it is read-only and
  git-ignored. Copy `VENUE_GENESIS_HASH` from `.env.example` before running
  against the reset testnet.
- History's tab labels, column heads and empty texts stay typed (sprint 7).
- The maintained UX learnings file is not on this machine, so the local copy
  was not diffed. Ask Ajeesh for the current file.

Self-review:

1. Which assumption did I make fastest? That every "DISPUTED" is a hold. Two
   are disputes on the send's own snapshot (a signer's, and a public one with
   no fast-lane room), which can end in a revocation, not only a wait. The
   first wording ("Your coins wait until it ends") hid that; the review's
   wording promises no outcome. Second: that `ExitNotOpen` always meant a
   recovery record; the review caught that it does not (fix 1). The
   recovered sentence still assumes the gateway lists the recovery
   snapshot's sends; V10 should confirm.
2. Did I do what the learnings warn against? The CSV now carries the plain
   sentence, not the raw status, so a support reader loses the lane and block.
   Chosen deliberately (never show a raw status); the venue's reason is not
   kept anywhere the user can reach.
3. What did I delete or skip? Nothing deleted. `ReadyToClaim` has no test of
   its own; it is covered through `History.test.tsx`.

## Sprint 3: indexer client and browser cache

Branch `sprint-03-indexer-client`, from `sprint-10-adopt-venue-pr33`. Story
B1, the foundation of objective O1. `src/venue/` and `.env` untouched. Nothing
user-visible changes: no screen imports `src/lib/indexer` yet, and the build
tree-shakes it out (below).

Done:

- `INDEXER_URL` declared in `envKeys.ts` (optional, empty by default) and read
  once by `src/config/indexer.ts` as `none`, `ready` or `invalid`. Empty is
  `none`, a tested state, never an error. An absolute http(s) URL or a path on
  the page's origin; credentials, queries and fragments are refused without
  echoing the value. `ipfsBuildProblems` requires an absolute https URL when a
  static build sets one. Documented, empty, in `.env.example` and
  `.env.ipfs.example`; a test asserts both are empty.
- `src/lib/indexer` (`ARCHITECTURE.md` section 4 has the module table):
  - `account.ts`: SS58 with prefix 42 or 88, or 32-byte hex, to lowercase
    `0x` hex; other prefixes, bad checksums and short keys refused. Tested
    against polkadot.js's own encoder.
  - `queries.ts`, `client.ts`, `rows.ts`: the five `INDEXER.md` section 3
    queries plus health, by plain `fetch` POST. Cursor paging (`first` 100,
    at most 500; at most 20 pages a refresh, resumable), 15 second timeout, an
    `AbortSignal`, and a transport that ignores its signal still ends on time.
    Every call resolves to a classified failure (network, timeout, aborted,
    http, graphql, malformed) with a separate detail, never a throw. Every row
    is checked: digits stay strings, `tsMs` a safe integer, hex keys, zoned
    dates, ids consistent with their fields, rows belong to the account asked
    for and arrive in order after the stored position. A bad page is refused
    whole and the cursor stays before it.
  - `cache.ts` and `idbStore.ts`: one list per chain, account and kind with
    rows, GraphQL cursor, position (trades: `seq`, `fill`), refresh time and
    completeness. Dedupe by id; orders newest per id. Storage behind a three
    method interface; IndexedDB when it opens, memory otherwise or after any
    failure, and every state says which. Clearing by account, chain or all.
  - `coverage.ts`: the structured coverage states for sprint 7's words.
  - `merge.ts` and `tradeId.ts`: `ARCHITECTURE.md` 3.4. The gateway mapping
    (`mapping.ts` `toUserTrade`) now builds its id with the same `tradeId`, so
    the formats match by construction; a test runs both on one trade.
- Health asks for SubQuery's `_metadata.genesisHash` as well, and coverage
  says `wrongChain` when it is not `VENUE_GENESIS_HASH`: one hex key is the
  same account on every chain, so another chain's indexer would otherwise show
  someone's history from the wrong network as theirs.
- Fixtures: one GraphQL reply per query in `src/lib/indexer/fixtures`,
  hand-written from `INDEXER.md`. `contract.test.ts` parses `INDEXER.md`'s
  schema and fails if a selection or a fixture row has a field the entity does
  not, or lacks one it has (proved by planting a missing field and an extra
  one). `INDEXER.md` section 5 records what the client holds the indexer to,
  that the fixtures are not recorded from a live indexer (Q3), and that the
  trade and order fields wait on `formats.md` section 10 (Q8).
- No copy added: coverage is structured, words come in sprint 7.

Results: `tsc` clean; 221 test files, 3840 tests pass with `.env.example`
sourced (190 new, 9 new files); `yarn guards` passes all ten (inline-copy warns
62, unchanged); `vite build` succeeds. Main chunk 2,807,363 bytes before (HEAD
built the same way) and 2,807,904 after (+541 bytes, gzip +0.24 kB): the shared
`tradeId` and the new setting. No chunk contains the indexer's queries.

Not done, with reasons:

- No React hook. A thin `useIndexedHistory` would have to choose where the
  genesis, the account and the refresh cadence come from, which is History's
  design (sprint 7) and live transfers' (sprint 11); built then, it is a few
  lines over `refreshList` and `coverageOf`.
- No live check: there is no testnet indexer (Q3). The fixtures are written
  from the contract; replace them with recorded replies when one runs.
- `fake-indexeddb` is not installed (not available offline). The adapter is
  tested with a hand fake of the calls it makes; the cache logic through the
  memory store. No test runs a real browser's IndexedDB.
- `VenueTrade` and `VenueOrder` fields stay unconfirmed (Q8).

Self-review:

1. Which assumption did I make fastest? That the query service writes
   `BigInt` as digit strings, `Date` with a zone, and has
   `_metadata.genesisHash`. All three are PostGraphile and SubQuery behaviour
   as I know it, not seen from our indexer. If any is wrong, every page is
   refused as malformed: History would say it cannot read the indexer, never
   show wrong rows, but nothing would load until the reader is changed. The
   first thing to do with a live indexer is record its replies over the
   fixtures. Second: that the gateway's `ts_ms` and the indexer's `tsMs` are
   one clock (the order log's time); the merge sorts by it, and `formats.md`
   section 10 has to confirm the file carries it. Third: a stored GraphQL
   cursor is assumed to stay valid; if a re-indexed or upgraded indexer
   refuses it, that list fails as graphql on every refresh until the cache is
   cleared. Sprint 7 should offer the reset, or clear a list whose cursor is
   refused.
2. Did I do what the learnings warn against? Coverage first reported
   `blocksBehind: 0` when only pages remained and the real gap was within
   tolerance: a made-up value. Fixed to the measured gap with a test. A failed
   refresh with no cache returns `rows: []` beside its `error`; the screen must
   check the error first (rule 3), and `coverageOf` returns `unreachableEmpty`
   for it, never an empty "up to date".
3. What did I delete or skip? Nothing deleted. Skipped: the hook, a real
   IndexedDB, a bound on cached rows (an active trader's list grows without
   limit), and two tabs refreshing one list at once (both write, the later
   wins; dedupe keeps it correct but one may refetch). Also found: in jsdom an
   SS58 checksum fails (its `TextEncoder`), as `src/venue`'s tests already
   knew; the tests that decode addresses run in node. A future component test
   that passes an SS58 address into `accountHex` under jsdom will see "checksum
   does not match" for that reason, not a bug in the code.

Review fixes (an independent review checked the queries against the SubQuery
and PostGraphile sources; verdict: ship after fixes):

1. `$fromMs` is now `BigFloat!`: SubQuery stores `BigInt` as Postgres
   `numeric`, which PostGraphile exposes as `BigFloat`, so the market-trades
   query would have failed validation on every call.
2. Dates without a zone are read as UTC: SubQuery stores `Date` as
   `timestamp` without time zone. The old rule refused every deposit and
   withdrawal page. The fixtures now carry zone-less times.
3. A null `_metadata.genesisHash` is its own state, `chainUnverified`, not the
   right chain.
4. `refreshList` takes the indexer's own health from the same refresh and
   stores nothing unless it names this chain (`wrongChain`,
   `chainUnverified`).
5. Replies are read with a byte cap (8 MB: declared length, stream, or text),
   and fetch sends `credentials: "omit"` and `redirect: "error"`.
6. A rebuilt indexer is detected: `_metadata.deployments` is kept beside each
   list, and a change reads the list again from the start. A stored cursor the
   indexer refuses (a GraphQL error) is read once from the start instead of
   blocking the list. `revoked` is proposed on `VenueTrade` and `VenueOrder`,
   read by the client, and the merge marks such rows not proven.
7. An empty `reason` is no reason; an unknown `outcome` is still refused (it is
   a contract question, never guessed).
8. Stored positions are validated field by field; the list format is version
   2 (a version 1 list is dropped and read again).
9. Orders page by `[SNAPSHOT_ID_ASC, ID_ASC]` with a snapshot position: a new
   row always belongs to a later snapshot, so text ordering of ids can no
   longer skip a row that shares the cursor's time.
10. `INDEXER_URL` as a path is resolved against a fixed base and must stay on
    it, with no backslash, query or fragment.
11. Clearing history after a storage failover clears the browser's store too.

Left from the review: the IndexedDB adapter's blocked, version-change and
quota paths are handled in code (`idbStore.ts`) but tested only through the
hand-written fake, not a real IndexedDB; and every contract assumption still
needs replies recorded from a live indexer (Q3), because fixtures written from
the same document cannot catch a wrong document.

Fixes from Vivek's review of PR #38 (2026-11-20, changes requested),
test-driven:

- Revoked snapshots now reach rows already cached. The indexer marks a revoked
  snapshot's rows in place, but the cache only read rows after its cursor, so a
  trade cached before its revoke kept `revoked: false` and `merge.ts` called it
  proven. Each refresh now reads every revoked snapshot id
  (`client.revokedSnapshots`, `venueSnapshots` filtered on `revoked`) and marks
  the cached trades and orders of those snapshots. A mark is never taken back.
  `ListState.revocationsChecked` says whether the read succeeded, and
  `mergeTrades` takes it: without it nothing is proven. Red first: four new
  tests failed (the revoke after the cursor passed the row, the unread case,
  and the client query twice). Probes: dropping the mark from the refresh fails
  two tests; proving rows without the read fails one; both restored.
- `INDEXER.md` now says orders arrive by `snapshotId` (the code pages them so)
  and lists `rejected` among the outcomes; it documents the revoked-snapshots
  query. `contract.test.ts` checks all three against the document.

---

## Between sprints: issue #52, 24-hour figures

Branch `fix-52-day-figures`. The venue's ticker carries the bid, the ask and the
last fill and no 24-hour figures, so on the testnet the trading bar, the markets
list and the Simple header showed a hyphen for every change and volume.
`dayFiguresState` (`src/lib/trading/tickerDisplay.ts`) is "shown" when any market
has a change or a volume (zero counts), "none" when tickers were read and none
carries one, and "unknown" when no ticker was read (still loading, or every read
failed: `useMarkets` now returns `tickersRead`). On "none" the bar and the list
leave the 24-hour cells out and say once "We cannot show the last day's price
change or volume yet." (`src/copy/dayFigures.ts`); on "unknown" they show
neither. The Simple header shows nothing for an unknown change. When the
gateway serves the figures they return on their own, and only a market without
them shows the hyphen.

- Red: `tickerDisplay.test.ts` 5 failed (`dayFiguresShown is not a function`);
  `Trade.pro.test.tsx` and `Markets.test.tsx` failed to load with no deck, then,
  with the deck, failed on the missing sentence (bar 1, list 1);
  `SimpleTrade.test.tsx` 1 failed (the hyphen was there).
- Probes, each caught: volume ignored (1), change ignored (1), every instead of
  some (4), zero volume treated as absent (1), bar always or never showing the
  cells (1 each), list always showing the columns (1), Simple showing the hyphen
  (1). Deciding the list's columns on the filtered rows SURVIVED; a search test
  was added and catches it (1).
- Review (Fable, ship after fixes): the sentence showed before any ticker was
  read and after a failed read, so it would flash on every load of a venue that
  serves figures, and the words could read as "flat and no trades". Red: 9 new
  tests failed (`dayFiguresState is not a function`, `tickersRead` undefined,
  the sentence shown while loading and after a failed read). Probes, each
  caught: nothing read taken as "none" (5), the list's note without its
  non-empty guard (1), the bar or the list ignoring `tickersRead` (2 each),
  `tickersRead` always 0 (1). A separate loading state was dropped: with
  nothing read it never changed the outcome, and its probe survived.
- Green: tsc clean; 230 files, 4,014 tests; guards; build.
- The data half (what the gateway should serve) is answered on the issue.

## Venue team PRs #39 to #44

Merged into `main` after review and a full local check of the combined tree
(tsc, every test, guards, build):

| PR | What | Merged | Our sprints it covers |
|---|---|---|---|
| #39 | End to end harness against the testnet (`e2e/`, not in CI) | c387834, 2026-11-20 | qualification (live evidence) |
| #40 | A fresh browser connects; v5 blocks decode; setup sends once | 13b8e94, 2026-11-20 | part of 4 |
| #43 | nginx `/v1/` and security headers | b73f6df, 2026-11-20 | the nginx half of D2 (13) |
| #41 | Last prices, tick and lot places, refusal words, stacked notices | c5dd83c, 2026-11-23 | part of C1 (14) |
| #44 | Time in force, maker only, expiry, outcome toasts | ac1ed7b, 2026-11-23 | most of C2 (15) |
| #42 | Withdrawals paid by the network, mixed totals, phone header | 8f6b7cd, 2026-11-23 | part of A6 (8) and A7 (9) |

Follow-ups left on the PRs: a reasonless venue `invalid` error can still show
its own sentence on the Advanced form (#41); "Nothing traded" shows as a
success toast (#44); the ready-to-collect panel says both that the network is
sending and that you confirm to collect (#42).

## Between sprints: the Advanced view's word list

Branch `advanced-word-list`, from `main` at `8f6b7cd`. Ajeesh's decision on
2026-11-23, after PR #44 had to call the option "Post only" because "maker" is
banned in every deck.

- `ADVANCED_WORDS` in `src/copy/check.ts`: maker, taker, maker fee, taker fee,
  limit order, market order, order book, depth, spread. All are still in
  `JARGON`, so the Simple view never shows them.
- `copy.test.ts` names the Advanced decks (`advancedTerms`, `orderOptions`);
  only they may use the list, each must use it, no other deck may import
  `ADVANCED_TERMS`, and the Simple view's code may not import either deck.
  "Post only" is now banned spaced as well as hyphenated.
- `src/copy/advancedTerms.ts` holds the Advanced view's own terms;
  `ADVANCED_TERMS.makerOnly` is "Maker only", as `UX.md` and `PRODUCT.md`
  planned. `TERMS.postOnly` is gone.
- Test-driven: the new tests failed first (the deck did not exist), then
  passed. Probes: dropping "maker" from the list fails four tests; a Simple
  deck importing the Advanced terms fails two; both restored.

## Between sprints: Post only again

Branch `fix/post-only`, from `main` at `1fa9223`. The Advanced form's option is
called "Post only" again, as PR #44 shipped it. #45 had renamed it "Maker only".

- `ADVANCED_TERMS.postOnly` is "Post only", in place of `makerOnly`. The options
  deck, the form's label and help text, the service's refusal and their tests
  use it, and the e2e helper finds the checkbox by that name.
- `ADVANCED_WORDS` allows "post only", so the Advanced decks may say it. It
  stays in `JARGON`, spaced and hyphenated, so no other deck may. The
  hyphenated spelling stays off the Advanced list, so the option has one
  spelling. "Maker only" leaves the Advanced word list in `UX.md` 6.1.
- `UX.md` 2.3, 2.4 and 6.1, `PRODUCT.md` 5.4, `ROADMAP.md` and
  `RELEASE-BACKLOG.md` C2 say Post only.
- Test-driven: against main's code 3 of the 1,068 tests in the copy, service
  and Advanced form files failed (the Advanced list refused "Post only",
  `ADVANCED_TERMS.postOnly` did not exist, the service's refusal key was
  missing), then all passed. Probes, each caught and restored: dropping "post
  only" from `ADVANCED_WORDS` fails 5 tests, calling the term "Maker only"
  fails 1, dropping "post only" from `JARGON` fails 4, another word on the
  form's checkbox fails 1, and another sentence for the service's refusal
  fails 1. The e2e spec was not run.

## Between sprints: strict TDD enforced, and the mainnet plan

Branch `strict-tdd-and-mainnet-plan`, from `main` at `50521a3`. Ajeesh asked
on 2026-11-25 for a strict test-driven process and a detailed plan to mainnet.

- `scripts/check-tdd.sh` (with `check-tdd.mjs`), in `yarn guards`: a changed
  module under `src/` needs real test lines added that reach it within two
  imports, or a `TDD-exempt: <file> - <reason>` commit trailer. It checks
  uncommitted work too. In CI it compares a pull request with its base, fails
  when it has no base, and skips a push to `main`.
- `scripts/check-pr-body.sh`, in CI on pull requests, with
  `.github/pull_request_template.md`: the description must record the red run
  and the mutation probes.
- `yarn test:scripts` runs both scripts' tests in CI.
- `HANDOVER.md` 7.1, `ENGINEERING-RULES.md` rule 15, `CLAUDE.md` and the AI
  assistant prompt say how it is enforced.
- `MAINNET-RELEASE-PLAN.md`, Epic E in `RELEASE-BACKLOG.md`, and sprints 21 to
  26, Q1 to Q4, beta and launch in the plan table above.
- Test-driven: `scripts/checkTdd.test.mjs` was written first; all 11 cases
  failed with no script, then passed. Two cases for imports followed through a
  page were then added: the one for a component reached through its page failed
  against the first version (which only accepted a direct import), and both
  pass with `check-tdd.mjs`. Probes, each caught and
  restored: accepting any changed test as reaching the module (3 failures),
  dropping the exemption's reason (1), and keeping the template's placeholder
  comment as content (1).
- Run over the merged pull requests with its final rules, `check-tdd` passes
  #39, #40, #42, #43 and #46, and flags #41 (`Trade.tsx` changed with no test
  reaching it, and a move out of `messages.ts` that would need a `TDD-exempt`
  line) and #44 (`src/lib/trade/draft.ts`, no test within two imports).
- Review fixes (Fable, request changes, all fixed test-first): a test counts
  only with added non-blank lines and not for `import type` or a rename; two
  hops instead of three (a blank line in one page test reached 46% of `src`);
  `.js` and `.jsx` checked and `.js` specifiers resolved; the `next/navigation`
  alias; uncommitted and untracked work checked; exemptions printed; a missing
  base fails in CI; CI re-runs on an edited description; the description check
  strips comments over several lines, rejects "n/a", keeps text between two
  comments, and reads CRLF and long bodies. Seven new tests failed first; seven
  probes (three hops, no added-line rule, no `.js` mapping, no CI failure,
  counting `import type`, no comment stripping, allowing "n/a") were each
  caught. 20 script tests pass.
- Every agent's instruction file (branch `agent-instructions`): the rule
  "No production code without a test that failed first." now opens
  `CLAUDE.md` (it was on line 105) and is in `AGENTS.md` (Codex, Cursor's
  agent, Jules and most others), `.github/copilot-instructions.md` and
  `.cursor/rules/tdd.mdc` (always applied), and `GEMINI.md`.
  `scripts/check-agent-docs.sh`, in `yarn guards`, fails when any of the five
  lacks the sentence or the "Red run" and "Mutation probes" sections, when a
  copy of the rule block differs from `CLAUDE.md`'s, when `CLAUDE.md` has it
  below line 40, or when the Cursor rule is not always applied. Its 17 first
  tests all failed first (no script, no `AGENTS.md`). Probes, each caught: no
  line-40 check (1), no `alwaysApply` check (1), "Mutation probes" not
  required (4), `AGENTS.md` not checked (3), failures exiting 0 (14). Review
  (Fable, ship after fixes) found Gemini CLI reads `GEMINI.md`, an exemption
  text wider than the rules, a Cursor check fooled by `alwaysApply: true`
  outside the front matter, and no test for "Red run": 9 new tests failed
  first, then passed. Probes, each caught: "Red run" not required (5), no
  block comparison (1), front matter not anchored to the top (1),
  `alwaysApply` anywhere in the file (1), no CRLF handling (1), `GEMINI.md`
  not checked (4). The layout-only exemption is now written into
  HANDOVER 7.1 and rule 15, as the review of #48 advised. GitHub will not block a merge on a red
  check until the organisation is on GitHub Team (rulesets are not enforced
  on a private repository before then): until then, do not merge a red pull
  request.
- Not done: mutation testing by tool. Stryker was tried and left out
  (`HANDOVER.md` 7.1): its sandbox could not load `.env.example`, and in place
  it left mutated files behind after a crash.
- First CI run (PR #49): `yarn test:scripts` failed 1 of 20 on GitHub only.
  The runner sets `CI=true`, the test inherited it, and a missing base then
  failed as designed instead of skipping. Red: `CI=true node --test
  scripts/checkTdd.test.mjs` failed that case. The test helper now starts
  each case from a local run (`CI` and `TDD_SKIP` cleared). Probes: without
  the `CI` reset, 1 failure under `CI=true`; without the `TDD_SKIP` reset, 10
  failures under `TDD_SKIP=x`.

## Sprint 4: one-screen setup

Branch `sprint-04-setup-one-screen`, from `strict-tdd-and-mainnet-plan`.
Stories A3 (one-screen setup) and D1 (device key handling), with decision K1's
default: D7's limits are the protection, the words say only what is true, and
the seed phrase is no longer shown. Venue PR #40's behaviour is kept: a fresh
browser asks the wallet to allow the site once, and setup sends each
extrinsic once.

### Done

- **One review screen.** After choosing a wallet account with no key to choose,
  setup opens on one screen (`DeviceSetup`, words in `copy/setupReview.ts`):
  "This device can trade the USDT markets listed today." (wording from the
  review fixes), each trade up to 1,000 USDT, all
  trades together up to 5,000 USDT in about 24 hours, about 90 days, "It can
  never send coins out. Only your wallet can do that.", and who pays: "We pay
  for this setup" when sponsored setup is configured and the wallet qualifies,
  else the wallet's network fee and held funds, estimated before the button
  shows. One button, **Confirm in wallet**; **Change limits** opens the old
  form (now choosing the coin, not one pair). The review is built from D7's
  defaults with no wallet request.
- **No "trading account" step on a first visit** (`lib/connect/setupEntry.ts`).
  The key chooser stays when a key here can trade, a key was set up in another
  browser, or the wallet's key list could not be read (an unread list is not an
  empty one). Its button opens the same review.
- **Scope (D7).** `buildDeviceScope` takes a list and `scopePlan` proposes every
  market whose quote coin is the coin of the market the user came from
  (`originMarket`, else the landing market). An empty list throws (empty means
  every market), as do a list over the cap, a repeated market and two quote
  coins in one scope. Unloaded markets, an unknown coin and too many markets
  each show their own sentence with no confirm button. `UX.md` 3.6 amended.
- **Cap and Q7.** `src/venue/codec.ts` encodes `ProxyScope.markets` as an
  unbounded `Vec`, so the codec gives no bound. `MAX_SCOPE_MARKETS = 32` until
  the venue answers Q7; a longer list is refused, never cut.
- **Done screen (review 3.2 S3).** No recovery phrase; the phrase is cleared
  from the flow's state once the key is stored. **Save a backup file** uses the
  existing encrypted export (`downloadKeyBackup` via `onExportTradeAccount`)
  with the file password typed twice. It says "If this browser's data is
  cleared, you set up this device again." and "Losing this key does not lose
  your funds. Your wallet still controls them." (no "safe").
- **Import (review 3.2 S6).** `ImportKey` checks the words first, works out the
  key's address locally, and shows its limits read from the chain
  (`Accounts`/`ProxyOwner` through `useDeviceAccess`, `lib/account/importedKey.ts`)
  before storing it. With no wallet chosen, a failed read, or a key not linked
  to the chosen wallet, it says the limits are not known and the user must
  tick "I know its limits are not known. Use it anyway."
- **Threat model (D1).** `ARCHITECTURE.md` section 8: stored in this browser
  with no password, usable by any script on the origin within D7's limits,
  never able to send funds out, CSP in sprint 13 as the backstop. Grep of
  `src/copy`, components, pages and `src/config`: the unlock copy was already
  true (sprint 2); the privacy page said "Your encrypted trading key" and now
  says it is kept with no password and what that allows (`config/legal.ts`; its
  old test pinned the false wording and was changed with it).
- **Return to the market.** The setup path ends in `finish()`, which uses
  `afterConnectPath`; tests cover a trade page with its query, another page,
  and the landing redirect.
- **Words.** Every new sentence is in `copy/setupReview.ts`, which is not on
  the jargon allow list (no chain, node, sponsor, sign, account, deposit), and
  passes `copyProblems`. Recovery decks untouched. Eight typed sentences left
  the connect flow, so `check-inline-copy`'s baseline is lowered from 62 to 54.
- **Count.** From the open connect sheet, a first-time setup is 3 actions
  (wallet, account, Confirm in wallet) and 1 setup request in the wallet, for
  both sponsored and direct (`ConnectWallet.test.tsx`, "takes three actions
  and one setup request"). On a fresh browser the wallet also asks once to
  allow the site (PR #40). Direct setup sends one `batchAll` where the runtime
  has it and two transactions where it does not (`deviceRegistration.ts`, the
  copy says "Your wallet may ask twice"). Counting the Connect button and
  "Start trading" too, it is 5 clicks; the review's count for this leg was 9 to
  11 actions and 2 to 3 prompts.

### Not done

- **Live evidence.** No run against the testnet with a real wallet: FC-03 and
  FC-04 stay Partial. Waits on a session with the reset testnet and a wallet.
- **Sponsored setup live** waits on V3 (venue team). It is tested against a
  mock only.
- **Q7** (venue team): the longest `ProxyScope.markets` list. Until answered,
  32 is our guess and a longer list is refused.
- **K1** (Ajeesh): a passphrase or a non-extractable key is not built; the
  default applies.
- **Renewal and raising a limit** remain later work (`UX.md` 3.6).
- **The rest of the connect flow's typed words** (three sentences: no wallet
  found, no accounts shared, import from another browser) move in sprints 5
  and 7. The limits form still uses `deviceSetup.ts`, whose jargon count (17)
  is unchanged.
- **UX learnings diff.** `~/Projects/Mitrio/UX-LEARNINGS-FROM-TESTNET.md` does
  not exist on this machine, so the in-repo copy was used; Ajeesh should
  supply the current file before a release.

### Red runs

Each test was written first and run with `.env.example` sourced; logs kept in
the session scratchpad.

1. `lib/account/deviceScope.test.ts`, the list scope and `quoteMarkets`:
   6 failed (`buildDeviceScope` read `input.market` of undefined;
   `quoteMarkets is not a function`). The invalid-input cases and the empty
   list passed for the wrong reason (the same TypeError), so a second red run
   followed with list support but no guards: 3 failed, the empty list with
   "expected [Function] to throw an error", the cap, and the repeated market or
   two coins.
2. `deviceScope.test.ts`, `scopePlan`: 4 failed, `scopePlan is not a function`.
3. `lib/connect/afterConnect.test.ts`, `originMarket`: 2 failed,
   `originMarket is not a function`.
4. `lib/connect/setupEntry.test.ts`: failed to resolve `./setupEntry`.
5. `lib/account/importedKey.test.ts`: failed to load `./importedKey`; then the
   stale-snapshot case (a read for another wallet) failed with "expected
   { state: 'known' } to deeply equal { state: 'checking' }" before the check
   was added.
6. `features/connect/DeviceSetup.test.tsx` (rewritten for the one screen):
   14 of 14 failed, `Unable to find role="region" and name "Set up this
   device"`.
7. `features/connect/ConnectWallet.test.tsx`: 26 of 29 failed (a first visit
   still went to the chooser, no backup offer, no import check); the 3 wallet
   choice tests passed as before.
8. `config/legal.test.ts`: failed, the privacy text matched
   `/encrypted trading key/`.

`core/hooks/useAddProxyAccount.test.tsx` was adapted, not written first: its
harness now passes `quote` and confirms on the one screen; its 13 integration
cases (finalized refusals, lost responses, saved receipts, locks) pass
unchanged otherwise.

### Mutation probes

Each break was applied, the named tests run, and the file restored
(`probe-*.log`).

- `deviceScope.ts`: dropping the empty-list refusal **survived** at first,
  because the one-quote check (`size !== 1`) also refused an empty list, and
  weakening that check survived for the mirror reason. Rewritten so each guard
  has one job (`size > 1` for mixed coins). Then caught: empty-list refusal
  removed (1 test), cap off by one (1), mixed coins allowed (1), repeated
  market allowed (1), quote filter flipped (2), no de-duplication (1),
  `scopePlan` without its no-markets, unknown-coin and cap states (1 each).
- `afterConnect.ts`: origin with no landing fallback (1), no URL decoding (1).
- `setupEntry.ts`: unknown list treated as known (1), "elsewhere" ignored (1),
  "usable" ignored (1), every key forcing the chooser (1).
- `importedKey.ts`: failed read ignored (1), no-wallet case removed (1),
  spelling instead of bytes (1), unlinked key treated as known (2).
- `DeviceSetup.tsx`: first market only (2), first market's coin instead of the
  origin's (1), guessing a coin when unknown (3), sponsorship without
  eligibility (1), no fee estimate (3), held funds hidden (1), the form's
  review with one market (1).
- `ConnectWallet.tsx`: phrase kept and shown on the done screen (1), always the
  chooser (16), never the chooser (3), first market's coin instead of the
  origin's (2), unknown key list treated as known (1), the funds sentence
  removed (1).
- `SaveBackup.tsx`: no password check (1), wrong password passed (1), missing
  key not stated (1).
- `ImportKey.tsx`: acceptance ignored (3), unknown limits allowed (3), button
  shown while checking (1), no length check (1), wallet not passed (1).
- `legal.ts`: "encrypted" put back (1).

### Green run

- `node node_modules/typescript/bin/tsc --noEmit`: clean.
- Full suite with `.env.example`: 231 files, 4,094 tests, all pass (226 s).
- `TDD_BASE=strict-tdd-and-mainnet-plan yarn guards`: all pass; check-tdd
  "every changed module (9) has added test lines reaching it";
  check-inline-copy 54 of 54.
- `yarn test:scripts`: 20 pass.
- `npx vite build` (with `.env.example` sourced; there is no `.env` here):
  built.

### Self-review (CLAUDE.md's three questions)

1. **Fastest assumption.** That the wallet account is selected by the time the
   review opens. `onSelectWallet` updates the provider, but the old
   `createTradingAccount` read `selectedWallet` from the same render and would
   have toasted "choose a funding account" on every first visit. It no longer
   reads it, and the setup step waits for the wallet (a status line) instead.
   Second: that "We pay for this setup. You do not pay a fee." is true for the
   sponsored path. It follows D8 and the venue's answer, but no sponsor is
   deployed (V3), so it is unverified live.
2. **The learnings.** "Never render an unknown as a value": an unread key list
   now keeps the chooser rather than claiming no key exists, an unknown coin
   or unloaded market list blocks the button, and an import with unreadable
   limits says so. Rule 12: every "not shown" assertion has a twin that shows
   it. Rule 14: tests import `SETUP_REVIEW`. Account bytes cannot be compared
   in jsdom, so the component test mocks `importedKeyLimits` and the real
   comparison is tested in the node environment.
3. **Deleted or skipped.** The clear-text phrase, its copy button and the
   "Deposit later" label. The old one-pair "Trading pair" select became a coin
   select. Skipped: clearing `tempMnemonic` in the provider (done in the review
   fixes below), and a live run.

### Review fixes

The independent review said ship after fixes. Each was done test-first.

1. **High: the chooser decision used the previous render's key list.** The
   provider filters `proxiesAccounts` by the selected wallet, and the decision
   ran straight after `await onSelectWallet(a)`, so on a first visit the list
   was empty and a wallet with keys was asked to set up a new one. Now the
   flow waits in a "deciding" step until the provider has selected the chosen
   account (`setupEntry` returns "wait" until `sameAddress(chosen, selected)`),
   then decides from that wallet's own list. The test mock's key list now
   depends on the selected wallet, and the selection lands after
   `onSelectWallet` returns.
2. **High: an unscoped key path.** `useAddProxyAccount` called
   `addProxy(proxy)` with no scope when no approval was given. It now refuses
   and sends nothing; the branch and its three tests are gone. A
   `deviceRegistration.test.ts` case now covers the batched direct path that
   those tests used to cover.
3. **Medium: import before a wallet, and unlimited keys.** "More ways to add a
   key" now asks for the wallet first ("Choose your wallet first. Then type the
   words.") and opens the words once an account is chosen. A key with no scope,
   or every market with no caps and no end, is a new `unlimited` state with its
   own sentence and the same required tick.
4. **Medium: the phrase in provider state.** `onSetTempMnemonic`,
   `tempMnemonic` and `onResetTempMnemonic` are removed from the hook and the
   provider (nothing read them). A ConnectWallet test scans every component's
   state in the rendered tree for the phrase after setup, with a twin that
   finds it while the review is open. `ARCHITECTURE.md` section 8 updated.
5. **Low.** `LEGAL_UPDATED` is 2026-11-25, pinned to a SHA-256 of both legal
   documents so a wording change fails until the date moves. "This device can
   trade the USDT markets listed today." plus "Markets added later are not part
   of this setup." The done screen finds the new key with `sameAddress` (new
   `lib/account/sameAddress.ts`: bytes, identical text, never a missing
   address). The form says "too many markets" instead of "use an amount above
   zero" for a coin over the cap.

Red runs:

- `venueFunds.test.tsx`: "refuses to set up a key without reviewed limits"
  failed with "promise resolved undefined instead of rejecting"; "never hands
  the recovery phrase to the provider" failed with "expected spy to not be
  called, but called 1 times".
- `setupEntry.test.ts`: the wait case failed, "expected 'review' to be
  'wait'"; `sameAddress.test.ts` failed to load the missing module.
- `ConnectWallet.test.tsx` with the selection-dependent provider, run against
  the old decision (the wait line removed): both new cases failed, the wallet
  with a key elsewhere got the review ("Unable to find ... Pick a key for this
  device") and the switch to a wallet with none got the chooser.
- `importedKey.test.ts`: both unlimited cases failed, "expected { state:
  'known', scope: null } to deeply equal { state: 'unlimited' }";
  `ConnectWallet.test.tsx`: nine import cases failed (the words opened before
  any wallet, no `importAfterWallet` text, no unlimited tick); `copy.test.ts`
  rejected the first wording for using "account".
- The phrase-in-state test failed at first against correct code: the helper
  read the container's first root fiber, a stale tree. Fixed to read the
  FiberRoot's current tree; it then passes, and fails with the reviewer's probe
  (`setMnemonic("")` removed).
- `legal.test.ts`: "expected '2026-09-21' to be '2026-11-25'".
- `DeviceSetup.test.tsx`: the later-markets line not found; the form's alert
  read "Use an amount above zero" instead of the too-many sentence.
  `ConnectWallet.test.tsx`: no backup button when the stored key's address was
  spelled differently.

Probes, each caught and restored: unscoped `addProxy` put back (1 test), the
`onSetTempMnemonic` call put back (1), batching dropped in
`deviceRegistration.ts` (1), the wait removed from `setupEntry` (1 in its own
test, 2 in ConnectWallet), the effect treating the chosen account as selected
(2; this **survived** while the mock selected synchronously, so the mock now
selects 20 ms later, as a provider state update can), `sameAddress` without
the byte comparison (1) or the missing-address rule (1), unlimited treated as
known (2), one cap ignored (1), no tick for unlimited (1), import opened before
the wallet (9), import skipped after the account (9), `setMnemonic("")`
removed (1), the legal words changed without the date (1), the form's
too-many check removed (1), the later-markets line removed (1), the done screen
comparing strings (1).

Green run after the fixes: `tsc` clean; full suite 232 files, 4,113 tests, all
pass (217 s); `yarn guards` pass (check-tdd: 12 changed modules reached;
check-inline-copy 54 of 54, after a code line that looked like a sentence was
split); `yarn test:scripts` 20 pass; `npx vite build` built.



## Sprint 5: Get a wallet (in progress)

Branch `sprint-05-get-a-wallet`, from `main` at `92b8ae1`. A4, FC-04,
GitHub issue #57. The merged backlog is issue #55.

Implemented:

- A three-step Get a wallet section replaces the install-and-reload dead end.
  W1 defaults: Talisman and SubWallet on desktop; Nova and SubWallet on phones.
  Official download links open separately, preserving the current page.
- "I have one now" reads injected wallets again, registers newly found supported
  wallets with the existing provider and updates the chooser without reload.
  An absent injection object is never replaced. No wallet prompt on discovery.
- A thrown wallet connection error now uses the same plain refusal state as a
  denied request. The wallet can be chosen again without exposing raw errors.
- Mobile guidance explains opening this site inside the wallet browser. It
  does not promise that browser-local drafts or keys transfer to a new origin.

Strict TDD evidence:

- Red: ConnectWallet.test.tsx, 4 new cases failed and 35 existing cases passed;
  missing install links/recheck/mobile guidance, plus an unhandled rejection.
- Green: 39 connect tests and 1,019 copy checks passed (1,058 total).
- Mutation probes: suppressing rediscovery failed the late-wallet test;
  suppressing the rejection message failed the retry test; replacing Nova's
  mobile label with Talisman failed the mobile guidance test. All restored.

Qualification still required (do not close A4 or FC-04):

- Actual desktop installation/injection, permission refusal, reconnect and
  device setup on the recommended wallets.
- Actual iOS/Android wallet-browser handoff, selected market/side/amount/units
  retained or explicitly reviewed in the new browser, and return behavior.
- Verified deep links for the deployed origin. Nova's official app-link guide
  requires DApp catalog registration. SubWallet's public integration guide does
  not establish a tested app-opening link for this deployment. No unverified
  link is advertised. These remain A4 acceptance work, not a scope deletion.

Sources checked for mobile qualification:

- https://docs.novawallet.io/nova-wallet-wiki/misc/developer-documentation/app-links/open-dapp
- https://docs.novawallet.io/nova-wallet-wiki/dapps/connect-to-dapps
- https://docs.subwallet.app/main/mobile-app-user-guide/connect-dapps-and-manage-website-access

Self-review: discovery is limited to the four onboarding integrations already
supported by the provider; installing another wallet cannot make an unsupported
provider ID selectable. The recheck is read-only and never requests access.
A phone's new browser cannot inherit this browser's draft, so this limitation
is stated rather than treated as a successful handoff. Existing connect/setup
regressions still run. The maintained UX learnings copy is absent on this
machine; the repository copy was used and could not be diffed.

Validation environment: Homebrew Node 22 cannot start because its simdjson
library is missing. Local checks use Node 26 with native Web Storage disabled
for jsdom (`NODE_OPTIONS=--no-experimental-webstorage`); Node 22 CI remains
required before this sprint can finish.

Final local validation: 234 test files, 4,149 tests passed with `.env.example`
sourced. Typecheck, guards and production build passed. Yarn is unavailable;
`npm run guards` and `npm run build` ran the identical package scripts. The
existing inline-copy warning remains (53 sentences, below the 54 ceiling).
Download configuration test failed first on the missing module; changing Nova's
URL to a wrong host was caught, then restored. Build retains its chunk-size warning.

Merge reconciliation, 2026-11-28 (PR #97): merged `main` at `322d05d`.
Kept the GitHub Project planning guidance and frozen backlog/table from main;
kept Sprint 5's implementation, tests and engineering evidence. No application
code or dependencies changed during the merge. Self-review confirmed the
Sprint 5 record survived intact and the frozen planning snapshot matches main.
No code changed (docs-only conflict resolution); no new mutation probe applies.
Validation: 234 files and 4,149 tests passed; typecheck, guards and production
build passed. Node 26 with native Web Storage disabled was used as above.
Vitest ran with `--no-cache` because the shared dependency cache is read-only.
The maintained UX learnings file remains unavailable; the repository copy was
used and could not be diffed. Existing inline-copy and bundle-size warnings
remain; Node 22 CI is still required.
