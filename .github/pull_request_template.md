<!--
Strict test-driven development (docs/HANDOVER.md section 7). CI fails this pull request when
"Red run", "Green run" or "Mutation probes" is missing or still this placeholder (scripts/check-pr-body.sh), and
when a changed module has no changed test (scripts/check-tdd.sh). A pull request that changes only
documentation writes "No code changed (docs only)." in the red and mutation sections.
-->

## Stories

<!-- The project item this closes (link), and the FEATURE-COMPLETION IDs it advances, e.g. FC-03. -->

## What changed

<!-- What the user can now do or see, then the main code changes. -->

## Red run

<!-- The tests you wrote first, and how they failed before the change: the command and the observed failure for each behavior. Record the TDD-red rows in docs/SPRINTS.md (HANDOVER section 7.1). -->

## Green run

<!-- tsc, the full suite with .env.example sourced (files and tests passed), yarn guards, yarn build. -->

## Mutation probes

<!-- Each deliberate break of the new code, and the tests that failed because of it. Restore each one. -->

## Pre-submission review

<!-- Record the user flows and final diff reviewed, findings fixed and how those fixes were verified. -->

## Not done

<!-- What this leaves, on whom it waits, and the self-review: the fastest assumption, the learnings
     it could break, what it deleted or skipped. -->
