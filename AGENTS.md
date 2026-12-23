# Instructions for AI coding agents

This file is for any coding agent (Codex, Cursor, Copilot, Jules and others).
Claude Code reads `CLAUDE.md` and Gemini CLI reads `GEMINI.md`; `CLAUDE.md`
holds the full standing rules, so read it too before you start.

## Test-driven, strictly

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

Before opening each frontend iteration PR, review the final diff, address findings
test-first and record the review in the PR and sprint notes. The standing
iteration workflow is in `docs/HANDOVER.md` section 6.

Before saying anything is done, run and report the counts:

```
node node_modules/typescript/bin/tsc --noEmit
set -a && . ./.env.example && set +a && npx vitest run
yarn guards
yarn build
```

Other hard rules (details in `CLAUDE.md` and `docs/ENGINEERING-RULES.md`):

- Every sentence a user sees lives in `src/copy/`.
- No em dashes or en dashes anywhere, code and docs included. Plain hyphens.
- Never render an unknown as a value: no `0` for a missing number, no "No
  results" after a failed read, no endless spinner.
- Amounts are decimal strings or bigints, never JavaScript numbers.
- Do not edit `.env` or paste its contents. `src/venue/` belongs to the venue
  team: say so in the pull request if you change it.
- What to work on: the GitHub Project https://github.com/orgs/Mitrio-Exchange/projects/1
  (backlog and iterations). Link the pull request to its item. If you cannot
  open the project, ask for the item. Do not guess it. Engineering notes for
  finished work go in `docs/SPRINTS.md`; `docs/RELEASE-BACKLOG.md` is frozen.

## CTO coordination (read first each working day)

The hand-off between the CEO, the Group CTO and this workstream is the GitHub Project https://github.com/orgs/Mitrio-Exchange/projects/1 (CEO decision, 2026-12-11). Read the Project README (Project details) once, then each day read the "Prioritized backlog" view, highest priority first, and new comments on the items you hold. If you cannot open the Project, ask for the item.
Keep each item's Status true. A question or a blocker is a comment on its item; anything new is a new item with Priority, Rank and Release; a question for the CEO is an item titled "[Decision] ...". This repository is public, so nothing sensitive goes in an issue or a comment.
At the end of each working block post a Project status update. How this works, and what the files in `docs/cto/` are for: `docs/cto/README.md`.
Nothing is released, deployed, signed, posted or sent without the CEO. Until the testnet launch this workstream merges its own pull requests once the required checks pass (issue #263). No credentials anywhere.
