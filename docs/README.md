# Docs

Polkadex Orderbook front end. New here? Read [HANDOVER.md](HANDOVER.md). What to
work on is in the GitHub Project, https://github.com/orgs/Mitrio-Exchange/projects/1, which
holds the backlog and the iterations from 2026-11-28. Then the product, then the
part you are working on.

| Document | What it answers |
|---|---|
| [HANDOVER.md](HANDOVER.md) | The project summary for a new engineer: what exists, what is next, what we are waiting for |
| [GitHub Project](https://github.com/orgs/Mitrio-Exchange/projects/1) | The backlog and the iterations: what is next, and the status of every item |
| [SPRINTS.md](SPRINTS.md) | The engineering record of finished work: what each piece did and did not do, its red runs, probes and review findings. Its plan table is frozen as of 2026-11-28 |
| [MAINNET-RELEASE-PLAN.md](MAINNET-RELEASE-PLAN.md) | The road to mainnet: the release definition, the venue and infrastructure dependencies (X1 to X14), the release gates, and the milestones and sprints as planned on 2026-11-25 |
| [RELEASE-BACKLOG.md](RELEASE-BACKLOG.md) | Frozen 2026-11-28: the epics and stories as they stood that day, with acceptance criteria. Status lives in the project |
| [AI-ASSISTANT-PROMPT.md](AI-ASSISTANT-PROMPT.md) | The prompt to give an AI coding assistant working here |
| [reviews/2026-11-18-full-review.md](reviews/2026-11-18-full-review.md) | Independent review of the whole repository against the objectives, with defects by file and line |
| [PRODUCT.md](PRODUCT.md) | What we are building and for whom: the three objectives, the principles every screen is tested against, the Binance parity matrix, decisions for the CEO |
| [UX.md](UX.md) | How it looks, moves and talks: navigation, the Simple and Advanced views, every flow and state, motion, components, the plain-language word list |
| [UX-IMPLEMENTATION-03.md](UX-IMPLEMENTATION-03.md) | The next frontend increment after PR2: reviewed device permissions, uncertain results, compatibility, validation and remaining work |
| [UX-IMPLEMENTATION-04.md](UX-IMPLEMENTATION-04.md) | Durable trade recovery, shared tab locks, bounded history matching, and remaining receipt and IPFS work |
| [UX-IMPLEMENTATION-05.md](UX-IMPLEMENTATION-05.md) | Static IPFS build, portable routes, origin isolation, package checks and remaining qualification |
| [UX-IMPLEMENTATION-06.md](UX-IMPLEMENTATION-06.md) | Installed device permissions, runtime key slots, failed-read recovery, backend limits and the next management work |
| [UX-IMPLEMENTATION-07.md](UX-IMPLEMENTATION-07.md) | Recoverable key removal, exact finalized receipts, independent backup deletion and encrypted local exports |
| [UX-IMPLEMENTATION-08.md](UX-IMPLEMENTATION-08.md) | Removal fee review before the wallet, exact amounts, fresh quotes and backend token metadata checks |
| [UX-IMPLEMENTATION-09.md](UX-IMPLEMENTATION-09.md) | Resumable removal history search, saved progress, stop controls and independent archive-node reads |
| [UX-IMPLEMENTATION-10.md](UX-IMPLEMENTATION-10.md) | Public removal request files for another browser or IPFS origin, explicit import and fresh chain checks |
| [UX-IMPLEMENTATION-11.md](UX-IMPLEMENTATION-11.md) | Explicit node choice for removal status, network and venue checks, bounded connections and no replay |
| [UX-IMPLEMENTATION-12.md](UX-IMPLEMENTATION-12.md) | New-order readiness in Simple and Advanced, fresh public checks before signing, preserved drafts and backend gate compatibility |
| [UX-IMPLEMENTATION-13.md](UX-IMPLEMENTATION-13.md) | Drafts retained across trading views, a local view preference, wallet-change boundaries and protected review/unlock/submission |
| [UX-IMPLEMENTATION-14.md](UX-IMPLEMENTATION-14.md) | Checked trading funds on Simple results, bounded balance-only reads, wallet context and backend evidence |
| [UX-IMPLEMENTATION-15.md](UX-IMPLEMENTATION-15.md) | Coin and exact shortfall carried into Add funds, wallet-scoped suggestions, transfer precision and known capacity checks |
| [UX-IMPLEMENTATION-16.md](UX-IMPLEMENTATION-16.md) | Exact transfer balances and Max, fees for the entered amount, bounded fee checks and retry, with backend and IPFS boundaries |
| [UX-IMPLEMENTATION-17.md](UX-IMPLEMENTATION-17.md) | Transfer stages, exact deposit receipts, separately attributed node reports, uncertain sent results and truthful withdrawal requests |
| [UX-IMPLEMENTATION-18.md](UX-IMPLEMENTATION-18.md) | Saved deposit recovery after reload, tab coordination before signing, bounded finalized-history search and origin isolation |
| [UX-IMPLEMENTATION-19.md](UX-IMPLEMENTATION-19.md) | Public deposit files for another browser or IPFS origin, preview before import, fresh chain checks and untrusted display metadata |
| [UX-IMPLEMENTATION-20.md](UX-IMPLEMENTATION-20.md) | Explicit archive-node choice for deposit checks, isolated connections, bounded cancellation/cleanup and unchanged receipt trust limits |
| [UX-IMPLEMENTATION-21.md](UX-IMPLEMENTATION-21.md) | Recovery node privacy in optional error reporting, replay diagnostics, plain-language notices and backend evidence for the next withdrawal increment |
| [UX-IMPLEMENTATION-22.md](UX-IMPLEMENTATION-22.md) | Exact wallet remainder previews, separate fee-coin costs, unknown/read-failure states and corrected withdrawal request-to-ID mapping requirements |
| [UX-IMPLEMENTATION-23.md](UX-IMPLEMENTATION-23.md) | Local-coin Max that keeps minimum balances, named freeze restrictions, bounded reads and a fresh limit check before signing |
| [UX-IMPLEMENTATION-24.md](UX-IMPLEMENTATION-24.md) | Set my price: explicit Simple-to-Advanced draft review, exact budget conversion, backend price/quantity steps and unchanged signing boundaries |
| [UX-IMPLEMENTATION-25.md](UX-IMPLEMENTATION-25.md) | Chosen-price placement in Simple, frozen review, funds and unlock checks, waiting-aware replies and existing decentralized signing/recovery |
| [UX-IMPLEMENTATION-26.md](UX-IMPLEMENTATION-26.md) | Specific device trade-block explanations, key recovery routes, balance-read remedies and unlock actions bound to their wallet, key and prompt |
| [UX-IMPLEMENTATION-27.md](UX-IMPLEMENTATION-27.md) | Public recent-price chart in Simple, bounded coverage, readable trade details, stale/read-failure states and direct-node IPFS compatibility |
| [UX-IMPLEMENTATION-28.md](UX-IMPLEMENTATION-28.md) | Optional waiting-trade tracking in Simple, exact remaining/held funds, bounded consistent account reads, unlock and existing management routes |
| [UX-IMPLEMENTATION-29.md](UX-IMPLEMENTATION-29.md) | Confirmed setup refusals, public transaction recovery, fresh review, tab coordination and preserved uncertain outcomes |
| [UX-IMPLEMENTATION-30.md](UX-IMPLEMENTATION-30.md) | Real buy entry replacing simulated Swap success, exact market links, preserved trade consent and the completion baseline |
| [UX-IMPLEMENTATION-31.md](UX-IMPLEMENTATION-31.md) | Reviewed cancellation inside Simple, exact node receipts, bounded sends, preserved drafts and honest unknown outcomes |
| [UX-IMPLEMENTATION-32.md](UX-IMPLEMENTATION-32.md) | Saved stop requests across reload, same-origin duplicate prevention, bounded read-only checks and preserved uncertainty |
| [FEATURE-COMPLETION.md](FEATURE-COMPLETION.md) | Stable feature acceptance IDs, current gaps, backend dependencies, decentralization constraints and release qualification |
| [MATCHING-ENGINE-WHITEPAPER.md](MATCHING-ENGINE-WHITEPAPER.md) | Code-grounded matching engine whitepaper: rules, independent verification, settlement, trust assumptions and IPFS roles |
| [IPFS.md](IPFS.md) | Configure, build, verify and pin the frontend on independent nodes |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Where every piece of data comes from, and how trade history lives on chain and in a rebuildable indexer instead of a database of ours |
| [INDEXER.md](INDEXER.md) | The contract for the SubQuery indexer the app reads: entities, queries, how to stand up the testnet one |
| [ROADMAP.md](ROADMAP.md) | The order of work, what is done, asks to the venue team, open questions |
| [REBRANDING.md](REBRANDING.md) | How to change the name, chain, colours, logo and words, each in one place |
| [ENGINEERING-RULES.md](ENGINEERING-RULES.md) | Rules learned the hard way in the code, each with the defect that produced it |
| [UX-LEARNINGS-FROM-TESTNET.md](UX-LEARNINGS-FROM-TESTNET.md) | The testnet-era UX rules (a synced copy; the maintained one is `~/Projects/Mitrio/UX-LEARNINGS-FROM-TESTNET.md`) |

The venue's API layer is documented beside its code: `src/venue/README.md`.

`archive/mitrio/` holds the documents of the earlier Mitrio build as they were
written, including the UX v2 brief this plan builds on. They are history, not
instructions: where they disagree with the documents above, the documents above
win.
