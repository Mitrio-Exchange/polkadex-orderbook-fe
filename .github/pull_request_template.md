<!--
Testing and review match risk (docs/HANDOVER.md section 7). Every pull request needs the Level line.
  MONEY   every section below. A change to a file in scripts/moneyPaths.mjs is always MONEY.
  NORMAL  record test-first evidence for every behaviour change.
  LIGHT   record test-first evidence for changed behaviour and identify screens reviewed.
A test that goes, at any level: "Test-removed: <file> - <reason>" in a commit message, and say it here.
scripts/check-pr-body.sh and scripts/check-tdd.sh read this. A comment or a placeholder does not count.
-->

Level: <!-- MONEY, NORMAL or LIGHT, then " - " and one line that says why -->

## Stories

<!-- The project item this closes (link), and the FEATURE-COMPLETION IDs it advances, e.g. FC-03. -->

## What changed

<!-- What the user can now do or see, then the main code changes. -->

## Red run

<!-- The tests you wrote first, and how they failed before the change: the command and the
     observed failure for each behavior. Then one row for each source file (HANDOVER section 7.1):
- TDD-red: <red commit SHA> | <test path> | <source path>
-->

## Green run

<!-- Both typechecks, local unit and tooling tests, guards, build and targeted browser checks.
     Before merge, verify the full hosted Layout workflow and all other required checks on this head.
     LIGHT: also the screens you looked at, at desktop and phone width.
     Any screen or text a user sees: checked against section 9 of docs/UX-RULES.md. -->

## Mutation probes

<!-- Each deliberate break of the new code, and the tests that failed because of it. Restore each one. -->

## Review

<!-- Who reviewed it (not the author), what they found, what was fixed and what went to the backlog. -->

## Not done

<!-- What this leaves, on whom it waits, and the self-review: the fastest assumption, the learnings
     it could break, what it deleted or skipped. -->
