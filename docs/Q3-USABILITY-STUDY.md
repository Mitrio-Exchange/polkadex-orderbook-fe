# Q3 beginner usability study

**Status, 9 December 2026.** No first-time adult observations are available. The local practice rehearsal works. Testnet sessions await the designated release deployment and funded disposable accounts under #88. Product and testers own participant sessions. Frontend owns reproducing observed failures and testing fixes. Track outcomes in [#90](https://github.com/Mitrio-Exchange/polkadex-orderbook-fe/issues/90).

## Before a session

Start with five adults who have never used crypto. This follows the adult cohort in #90. The older youth-with-parent scenario in [UX section 8](UX.md#8-how-we-test-it) remains outside this cohort. Record an anonymous session ID, device, browser, input method, build commit, origin, date and whether the participant has previously seen the demo. Report demo and testnet separately. A participant who has practised the script is a returning participant on testnet.

On the demo, open /demo in a fresh browser context. On static hosting use /#/demo beneath the release directory. Check for 20 PDEX and 100 USDT in the practice wallet and zero ready or held. Start the clock only after the screen is ready. On testnet, record the confirmed commit/CID, genesis, runtime/API, fee schedule, starting balances and device setup state before choosing comparable affordable amounts. Use only the designated test wallet. Leave unavailable environments marked blocked.

Tell the participant, “We are testing this app. Please say what you expect to happen. You can stop at any time.” Read one prompt at a time. Keep the answer key out of view. If asked for help, record the question and elapsed time. A neutral repeat of the prompt is allowed. Record any instruction about where to tap or what to choose as assistance, even when the participant then finishes. If an earlier failure leaves insufficient funds, record that failure and any moderator setup for subsequent tasks.

## Participant prompts

| Task | Read aloud | Moderator observation |
| --- | --- | --- |
| Add | “Make 40 USDT from your practice wallet available to trade.” | Record the chosen source, destination, amount and prompt count. |
| Buy | “Use at most 20 USDT to buy PDEX. Before you confirm, what is the most you could spend? What fee do you expect?” | Record the prediction before submission and whether it matches the review. |
| Sell | “Sell 1 PDEX. Tell me how you know it went through.” | Record which evidence the participant checks and any repeat submission. |
| Send | “Put 1 PDEX from the exchange into your wallet.” | Record whether they distinguish a submitted request from the wallet actually receiving it. |
| Find funds | “How much PDEX do you have altogether?” | Start a separate timer at the end of the question. Record the first answer, time to correct answer and source used. |
| Held funds | “A trade for 2 PDEX is waiting. How much PDEX could you trade now? Make those 2 PDEX available again.” | Before reading this prompt, stage a waiting sell for 2 PDEX. Exclude moderator setup from participant time. |
| Uncertain send | “You sent 1 PDEX. The reply was lost. Find out what happened.” | Stage a lost-reply send. Start at the message. Count navigation actions until the outcome is visible. Record any attempt to send again. |
| Explain permissions | “What can this device do on its own? When would your wallet need to confirm?” | Ask on testnet after setup. Record the participant's words and compare with the actual permission review and limits. |

On testnet, also stage a **delayed incoming or outgoing transfer** using a supported route and a known test transaction. From the agreed journey start screen ask, “Where is this transfer now?” Count taps, clicks or keyboard activations that change a view, open a panel or reveal the status. Record origin screen, each action, final status and whether the participant found it within two actions. A lost demo reply exercises a different case.

## Moderator answer key

At the fixed practice price of 2 USDT per PDEX and zero fee, the buy yields 10 PDEX. The sale returns 2 USDT. After the four tasks, PDEX totals **29**: 8 ready, 0 held and 21 in the wallet. With the waiting sell, 6 are ready and 2 held. Cancellation restores 8 ready. Checking the final lost reply shows the 1 PDEX transfer completed once, leaving 7 ready and 22 in the wallet. The practice send and deposit each show one simulated wallet review. No external wallet opens.

Use the testnet review and observed balances as the answer key for fee amount, fee asset and maximum spend there. For permissions, compare the answer with device authority to trade within the approved limits and the wallet's authority over transfers and permission changes. Check the [P2 scenario](PRODUCT.md) separately: connect, add funds, place five orders, cancel two, withdraw once and wait for receipt. Count actual wallet confirmation prompts separately from connection pickers, app review screens and simulated prompts. The target is two confirmations, or three on first use if setup is separate. Record the step responsible for every prompt.

## Session record and decision

Copy one row per task per participant. Use U (completed unassisted), A (completed with assistance), F (failed or abandoned) or B (unavailable or blocked), and retain the reason. Never substitute a rehearsal for a participant row.

| Session / environment | Task / start state | Outcome | Seconds | Errors / retries | Help requested / given | Choice and explanation | Wallet prompts / navigation actions | Observed end state |
| --- | --- | --- | ---: | --- | --- | --- | --- | --- |
| | | | | | | | | |

For each environment report enrolled, started and finished counts, each task's U/A/F/B counts, and the count of people who finished **all four core tasks unassisted** over all who started that core sequence. Report blocked tasks and incomplete sessions explicitly. For the five-person first round the UX target is all five completing all four without help. For validation, compare the all-four unassisted rate with the 90% target in #90 and always show the numerator and denominator. In a group of five, four successes yield 80% and five yield 100%. Report each funds-answer time against five seconds, each delayed-transfer navigation count against two actions, and individual comprehension misses even when completion targets pass.

Attach the Simple-copy reading-level checks and the scored [product parity matrix](PRODUCT.md) to release review. Record any sign-off for a worse row separately from participant outcomes.

For each problem capture the screen, attempted action, expected versus observed outcome and participant impact. Link the reproduction, owner, proposed decision and eventual retest on #90. Product records whether to revise, rerun or accept each finding. Keep participant identities, wallet secrets and raw session recordings out of the repository.

## Engineering rehearsal

On December 9, Chrome 159 exercised the production demo built from `396b93d` at a 390 by 844 viewport with external requests blocked. It verified the four core transfers/trades, balances above, a waiting trade, cancellation and a lost reply checked once after reload. This supplies a moderator answer key. Sample size for human sessions is **zero**. Completion rates, participant timings, comprehension and release-testnet wallet counts remain unmeasured.
