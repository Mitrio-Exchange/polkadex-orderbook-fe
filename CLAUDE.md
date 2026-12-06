# Working on Polkadex Orderbook (codename MM, formerly Mitra Markets and Mitrio)

## Test-driven, strictly (every change, before anything else)

No production code without a test that failed first. For every behaviour or
defect:

1. **Red.** Write the test first. Run it and see it fail for the right reason
   (a missing function or a wrong value, not a typo in the test).
2. **Green.** Write the smallest code that makes it pass.
3. **Mutation probe.** Break the code on purpose (drop a guard, flip a
   condition), confirm a test fails, then restore it. A break no test catches
   means a missing test: write it, red first.
4. **Record it.** Put the failing output in the pull request's "Red run"
   section and each probe, with the test that caught it, in "Mutation probes"
   (`.github/pull_request_template.md`), and in the sprint's section of
   `docs/SPRINTS.md`.

CI enforces part of this. `scripts/check-tdd.sh` (in `yarn guards`) fails a
branch that changes a module under `src/` with no added test lines reaching it
within two imports. Two kinds of change may be exempt instead: a rename or a
module moved with its test, and a layout-only change (CSS classes, no logic)
that an e2e spec measures, whose failing run is then the red run. Each needs a
line `TDD-exempt: <file> - <reason>` in a commit message of the branch, one
per file, with a reason of ten characters or more; the reviewer judges each.
Keep the failing test in a commit before its implementation. For every changed
behavior, record the test, observed failure, passing run and caught mutation
in the sprint notes. Include the red commit, test path and implementation path
as a TDD-red row. CI checks the commit order and the PR's Red run, Green run
and Mutation probes sections. At sprint close, reconcile every changed behavior
against that evidence. Leave any item with missing evidence open.
Full rules: `docs/HANDOVER.md` section 7.

The same block is in `AGENTS.md`, `GEMINI.md`, `.github/copilot-instructions.md`
and `.cursor/rules/tdd.mdc` for other agents. `scripts/check-agent-docs.sh`
fails when any copy differs from this one, so change it here and copy it.

## Then read this, every time

**Read the UX learnings before EVERY task, looking for new entries.** Standing
instruction from Ajeesh, 2026-08-14, restated the same day: it is not a one-time
read.

The document is maintained by the OFE task and grows. The version first handed
over had 581 lines; three days later it had 919, with fifteen new rules -
including one (5.9, two navigations that disagree) that MM was actively
violating, in code I had edited an hour earlier.

**The maintained copy is `~/Projects/Mitrio/UX-LEARNINGS-FROM-TESTNET.md`.**
`docs/UX-LEARNINGS-FROM-TESTNET.md` here is a synced copy and goes stale.

Diff the **whole file**, not the headings:

```
diff docs/UX-LEARNINGS-FROM-TESTNET.md ../UX-LEARNINGS-FROM-TESTNET.md
```

Then READ what changed, and resync the local copy.

**On any other machine** (that path exists only on Ajeesh's computer): use
the in-repo copy, say in your report that you could not diff it, and ask
Ajeesh for the current file before a release.

**Do not shortcut this to a heading diff.** I did, for several tasks, and it was
weaker than it looked: it finds new sections but is blind to a revised one - and
entry 7.3 has already been rewritten once because its first version was "a guess
dressed as a finding". A correction to an existing rule is the most valuable
change the document can contain and the one a heading diff cannot see.

It also silently went stale: I read 7.4 from the source without syncing, so the
local copy sat 99 lines behind and the check would have reported it as new all
over again.

It is not background reading. Every item in it is a real defect from the Polkadex
testnet period, stated as a rule plus the case that produced it, and MM inherits
the same architecture and the same data layer. Several of its rules have already
been rediscovered here the expensive way.

`docs/archive/mitrio/BACKLOG.md` section E15 records the audit of that document
against the Mitrio build: what it satisfied, what did not apply, and what was
outstanding. Read the source document too - the audit is a summary and summaries
lose the cases.

Related: `docs/ENGINEERING-RULES.md` holds the rules learned in this codebase.

## Where development stands

**The backlog and the iterations live in the GitHub Project** (from
2026-11-28):
https://github.com/orgs/Mitrio-Exchange/projects/1. It says what is next and
holds each item's status. Take work from it, link each pull request to its
item, and move the item as the work moves. If you cannot open the project, ask
for the item. Do not guess it.

`docs/SPRINTS.md` keeps the engineering record of each piece of work: its red
runs, mutation probes and review findings, added when the work ends.
`docs/RELEASE-BACKLOG.md` and the plan table in `SPRINTS.md` are frozen as of
2026-11-28. If a project item does not state its acceptance criteria, look for
the matching story in `docs/RELEASE-BACKLOG.md`. If you cannot match it, ask.
`docs/HANDOVER.md` is the project summary.

## The plan of record

`docs/README.md` indexes it: `PRODUCT.md` (objectives, principles P1 to P12,
Binance parity), `UX.md` (flows, states, the plain-language word list),
`ARCHITECTURE.md` (no central database: live from the gateway, history from the
chain through the indexer), `ROADMAP.md`. Everything under `docs/archive/` is
history.

Three rules from it that apply to every change:

- **Words come from `src/copy/`.** No sentence typed in a component. Simple-view
  sentences are at most 15 words and pass the copy checks.
- **Names and colours come from one place each** (`docs/REBRANDING.md`).
- **History never comes from a server of ours.** Live data from the gateway,
  history from the indexer, labelled when it is only the recent window.

## The rule underneath most of them

Never render an unknown as a value. A spinner for a list that will never load,
`0` for a price nobody measured, "No results" for a failed read, an account
listed as available when its key is in another browser, a toast reading
"undefined" - all the same error, and it is the most common way this codebase has
misled people.

## Review your own work after completion

Standing instruction from Ajeesh, 2026-08-15. Not a summary of what was done - a
search for what is wrong with it.

The three questions that have actually found things here:

1. **Which assumption did I make fastest?** That is where the error is. Reviewing
   the bridge work this way found that I had passed a RELAYER FEE where a
   function expected SOURCE-CHAIN GAS - two different costs with two different
   payers, and `feeBreakdown.ts` already said so in a file I wrote myself.
2. **Did I do the thing the learnings warn against?** I hardcoded
   `FEE_ESTIMATE_PDEX = 0.02` in a form, which is the same number and the same
   mistake entry 5.11 exists to describe.
3. **What did I delete or skip?** Deleting `Deposit.gate.test.tsx` was correct -
   it tested a form that had moved - but it left Deposit with no test at all,
   and three screens built this session have none either.

Write the findings down even when they are not fixed in the same pass. A known
shortcut with its failure mode recorded is a different thing from an unexamined
one.

## Before claiming anything is done

- Test-driven, as in the first section of this file: the red run and the
  probes are recorded in the sprint notes and the pull request.

- `node node_modules/typescript/bin/tsc --noEmit`
- `set -a && . ./.env.example && set +a && npx vitest run` (the tests read the
  `VENUE_*` settings at import time)
- `yarn guards` and `yarn build`
- No em dashes or en dashes anywhere. Plain hyphens.
- Test every feature touched, new or existing. Extract logic into import-free
  modules so it can be tested without a renderer.
