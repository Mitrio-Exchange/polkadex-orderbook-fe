# Working on Polkadex Orderbook (codename MM, formerly Mitra Markets and Mitrio)

## Testing and review match risk (before anything else)

Testing and review match risk. Before you start, find the highest level the
change touches. Judge by what the code does, not by its folder or size. If
unsure, go one level up.

1. **MONEY**: anything that builds, signs, submits or interprets a transaction;
   amounts, balances, fees, prices, limits; keys, wallets, sessions, login;
   bridge; order handling; data migrations; release, deploy, CI and security
   checks. No production code without a test that failed first. Commit the
   failing test before the code, cover failures and races, then break the code
   on purpose and see a test fail (a mutation probe). Record it in the pull
   request's "Red run", "Green run" and "Mutation probes" sections, with one
   TDD-red row for each source file. A Fable agent reviews it.
2. **NORMAL**: other features, data display, server reads, navigation, state.
   Test the main behaviour and the likely failures before implementation. One
   review by a Sonnet agent that did not write the code.
3. **LIGHT**: copy, styles, docs, images, and the markup or class names of a
   `.tsx` file. Check the result and look at any affected screen at
   desktop and phone width. A changed `.ts` file outside `src/copy`, or a changed
   condition or handler, makes it NORMAL.

- State the level and a one-line reason in every pull request, as
  `Level: NORMAL - <reason>`. The reviewer can raise it. A change to a file
  listed in `scripts/moneyPaths.mjs` is checked as MONEY whatever the line says.
- Keep all existing tests. Never delete, skip or weaken one to get a change
  through. CI fails at every level when a test goes, is skipped or asserts less.
  A real removal says so in a commit message: `Test-removed: <file> - <reason>`.
- One fix round for each pull request. A second only for a blocker or a high
  finding. Fix other findings in that round or put them in the backlog.
- One agent call is one deliverable, under 200,000 tokens. Split anything larger.
- Sonnet by default. Opus only for MONEY work. Fable for MONEY review,
  integration merges, releases, and UX or UI design.
- Use test-first development for every behaviour change at every level,
  including tooling and UI fixes. Commit failing tests first, observe red
  and green, run mutation probes, restore changes and record the evidence.
- Run all local unit and tooling tests, both typechecks, guards and build.
  Use only targeted local browser checks and visual reviews. Follow the
  runner instructions in e2e/README.md. On macOS use the standard
  ~/Library/Caches/ms-playwright cache. Never install or run browsers from
  temporary directories. Keep full browser regression on GitHub-hosted
  Actions. Verify all four suites and required checks on the exact PR head.
- Keep Jamf active. Preserve alert evidence privately and ask Security to
  review the specific rule through an authorised channel. No blanket
  exclusions. Do not put incident details in the repository.
- Give an agent a short brief with exact file paths. Search a long file, do not
  read it whole.
- Test evidence goes in the pull request only.

Full rules: `docs/HANDOVER.md` section 7.

The same block is in `AGENTS.md`, `GEMINI.md`, `.github/copilot-instructions.md`
and `.cursor/rules/tdd.mdc` for other agents. `scripts/check-agent-docs.sh`
fails when any copy differs from this one, so change it here and copy it.

## Before UI work, read this

**Before UI work, read the changed lines of the UX learnings and search them for
your topic.** Standing instruction from Ajeesh, 2026-12-24. Other work does not
need it.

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

Then READ what changed, search the whole document for the topic of your work,
and resync the local copy.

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

The pull request keeps the engineering record of each piece of work: its level,
test evidence and review findings. `docs/archive/SPRINTS.md`, the record of work before
2026-12-24, and `docs/RELEASE-BACKLOG.md` are frozen. If a project item does not state its acceptance criteria, look for
the matching story in `docs/RELEASE-BACKLOG.md`. If you cannot match it, ask.
`docs/HANDOVER.md` is the project summary.

## The plan of record

`docs/README.md` indexes it: `PRODUCT.md` (objectives, principles P1 to P12,
Binance parity), `UX.md` (flows, states, the plain-language word list),
`ARCHITECTURE.md` (no central database: live from the gateway, history from the
chain through the indexer), `ROADMAP.md`. Everything under `docs/archive/` is
history.

Four rules that apply to every change:

- **Words come from `src/copy/`.** No sentence typed in a component. Simple-view
  sentences are at most 15 words and pass the copy checks.
- **Names and colours come from one place each** (`docs/REBRANDING.md`).
- **Screens follow `docs/UX-RULES.md`**, the rules shared by every Polkadex product.
  `PRODUCT.md`, `UX.md` and `BRAND.md` win where they differ.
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

- Tested as its level asks, as in the first section of this file, with the
  evidence in the pull request.

- `node node_modules/typescript/bin/tsc --noEmit`
- `set -a && . ./.env.example && set +a && npx vitest run` (the tests read the
  `VENUE_*` settings at import time)
- `yarn guards` and `yarn build`
- No em dashes or en dashes anywhere. Plain hyphens.
- For MONEY and NORMAL work, test every feature touched, new or existing. Extract logic into import-free
  modules so it can be tested without a renderer.
