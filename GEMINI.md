# Gemini CLI instructions

Read `AGENTS.md` and `CLAUDE.md` at the repository root before any change.
What to work on is in the GitHub Project https://github.com/orgs/Mitrio-Exchange/projects/1.
The rule that matters most:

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

Before changing anything a user sees, read `docs/UX-RULES.md`, the rules shared by
every Polkadex product. `docs/PRODUCT.md`, `docs/UX.md` and `docs/BRAND.md` win
where they differ.

Before saying anything is done, run and report the counts:

```
node node_modules/typescript/bin/tsc --noEmit
set -a && . ./.env.example && set +a && npx vitest run
yarn guards
yarn build
```
