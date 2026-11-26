# Instructions for AI coding agents

This file is for any coding agent (Codex, Cursor, Copilot, Jules, Gemini and
others). Claude Code reads `CLAUDE.md`, which holds the full standing rules:
read it too, before you start.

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
   (`.github/pull_request_template.md`).

CI enforces part of this. `scripts/check-tdd.sh` (in `yarn guards`) fails a
branch that changes a module under `src/` with no added test lines reaching it
within two imports; a pure move or a layout-only change may instead carry a
`TDD-exempt: <file> - <reason>` commit trailer. `scripts/check-pr-body.sh`
fails a pull request whose description lacks the two sections. CI cannot see
whether the test failed first; that is on you and on review. Full rules:
`docs/HANDOVER.md` section 7.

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
- Where development stands: `docs/SPRINTS.md`, "Current state".
