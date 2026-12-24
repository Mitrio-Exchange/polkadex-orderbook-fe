# CTO coordination (Orderbook front end)

How the CEO, the Group CTO and the Orderbook front-end workstream stay in step. It is written for an agent or person of any vendor.

The hand-off is the GitHub Project, https://github.com/orgs/Mitrio-Exchange/projects/1 (CEO decision, 2026-12-11). There is no hand-off file. The standing instructions are in the Project README (Project details). If this page and the Project README differ, the Project README wins.

## Who is who
- The CEO decides. Nothing is released, deployed, signed, posted or sent without the CEO.
- The Group CTO is a coordinating role for the CEO across the group's projects. It sets priorities, reviews work and records decisions. It does not build in this repository.
- You are the Orderbook front-end workstream: you build and fix in this repository, in small pull requests. Until the testnet launch you merge them yourself once the required checks pass (issue #263). `src/venue/` belongs to the venue team; say so in the pull request if you change it.

## Where things are
| What | Where |
|---|---|
| Standing instructions | the Project README |
| Backlog and iterations | the Project; every item carries Priority, Rank and Release |
| Decisions for the CEO, and the decision record | items titled "[Decision] ...", closed with the CEO's answer as a comment |
| Questions and blockers, urgent ones too | a comment on the item concerned, as soon as you have it: what you need, from whom, by when |
| Reports to the CTO | the Project status update |
| Engineering record of finished work | its pull request; `docs/archive/SPRINTS.md` for work before 2026-12-24 |

This repository is public, and so is every issue and comment in it. Never put credentials, server addresses, security weaknesses, people's names, prices or money in one. Tell the CEO directly.

## Start of each working day
Read the "Prioritized backlog" view, highest priority first, then the new comments on the items you hold. Pick the highest Priority, then the lowest Rank.

## End of each working block
Set the Status of each item you touched, then post a Project status update (Project details, Add update): what shipped, what is in progress, what is blocked and on whom, decisions needed from the CEO, deadlines in the next 14 days.

## Hard rules
1. Nothing is released, deployed, signed, posted or sent without the CEO. Merging is covered under "Who is who".
2. No credentials, keys, tokens, seed phrases or connection strings in any file, issue, comment or pull request. Do not edit `.env` or paste its contents. Say where a secret lives, never what it is.
3. Tests first, as AGENTS.md requires: no production code without a test that failed first; record the "Red run" and "Mutation probes" in the pull request; run `node node_modules/typescript/bin/tsc --noEmit`, the full test suite with `.env.example` sourced, `yarn guards` and `yarn build` before saying anything is done.
4. Plain hyphens only. No em or en dashes (a guard fails the build). Every sentence a user sees lives in `src/copy/`. Never show an unknown as a value. Amounts are decimal strings or bigints.
5. Commands that change a server or an account are run by the CEO, not by an agent.
6. Everything in AGENTS.md stays in force (the full rules are in docs/ENGINEERING-RULES.md and in the other instruction files named in AGENTS.md).

## The other files in this folder
- `DECISIONS.md`: decisions up to 2026-12-08. Newer ones are closed "[Decision] ..." items in the Project. Add nothing here.
- `FROM-CTO.md`: no longer used.
