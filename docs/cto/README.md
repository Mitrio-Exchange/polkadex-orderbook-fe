# CTO coordination (Orderbook front end)

This folder is how the Group CTO and the Orderbook front-end workstream stay in step. It is written for an agent or person of any vendor who has only this repository and GitHub.

## Who is who
- The Group CTO is a coordinating role for the CEO across the group's projects. It sets priorities, reviews work and records decisions. It does not build in this repository.
- The CEO decides and reviews and merges into main. Only the CEO approves a merge, a release, a deploy, or anything posted or sent outside the team.
- You are the Orderbook front-end workstream: you build and fix in this repository, in small pull requests. `src/venue/` belongs to the venue team; say so in the pull request if you change it.

## Where things are
| What | Where |
|---|---|
| Backlog and iterations (every item has a priority) | https://github.com/orgs/Mitrio-Exchange/projects/1 |
| Standing instructions and notes from the CTO | docs/cto/FROM-CTO.md |
| Decisions that bind this workstream | docs/cto/DECISIONS.md |
| Your status | docs/cto/STATUS.md |
| Day-to-day notes and urgent questions | pinned issue #104, "CTO notes" |

Every backlog item goes into the Project, with a priority, when you find it. Status files hold state; the Project holds the backlog. `docs/SPRINTS.md` stays the engineering record of finished work.

## Start of each working day, in this order
1. docs/cto/FROM-CTO.md (standing instructions first, then new dated entries).
2. docs/cto/DECISIONS.md.
3. New comments on issue #104 since your last STATUS.md entry.
4. Then pick work from the Project, highest priority first.

## End of each working block
Update docs/cto/STATUS.md: newest entry first, dated, the file under 40 lines (fold old entries into one line each; git history keeps the rest). Each entry says what shipped, what is in progress, what is blocked and on whom, what decisions the CEO must make, and deadlines in the next 14 days.
Make the update in the same pull request as the work, or in a docs-only pull request (its description says "No code changed (docs only)." under both "Red run" and "Mutation probes"). Do not leave it for later.

## Urgent or blocked
Comment on issue #104: what you need, from whom, by when. Do not wait for the end of the block.

## Hard rules
1. Nothing goes live, is merged, posted or sent without the CEO.
2. No credentials, keys, tokens, seed phrases or connection strings in any file, issue, comment or pull request. Do not edit `.env` or paste its contents. Say where a secret lives, never what it is.
3. Tests first, as AGENTS.md requires: no production code without a test that failed first; record the "Red run" and "Mutation probes" in the pull request; run `node node_modules/typescript/bin/tsc --noEmit`, the full test suite with `.env.example` sourced, `yarn guards` and `yarn build` before saying anything is done.
4. Plain hyphens only. No em or en dashes (a guard fails the build). Every sentence a user sees lives in `src/copy/`. Never show an unknown as a value. Amounts are decimal strings or bigints.
5. Commands that change a server or an account are run by the CEO, not by an agent.
6. Everything in AGENTS.md stays in force (the full rules are in docs/ENGINEERING-RULES.md and in the other instruction files named in AGENTS.md).
