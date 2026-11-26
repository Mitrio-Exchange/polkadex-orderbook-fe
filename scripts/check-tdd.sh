#!/usr/bin/env bash
# check-tdd: every source module a branch changes has a changed test reaching it.
# The logic is in scripts/check-tdd.mjs (it follows imports, which a shell cannot do well);
# this wrapper keeps the guard list in package.json all shell. See that file for the rules.
set -uo pipefail
exec node "$(dirname "$0")/check-tdd.mjs"
