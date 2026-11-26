#!/usr/bin/env bash
# check-agent-docs: CLAUDE.md, AGENTS.md, .github/copilot-instructions.md and .cursor/rules/tdd.mdc
# all state the test-first rule. The logic is in scripts/check-agent-docs.mjs.
set -uo pipefail
exec node "$(dirname "$0")/check-agent-docs.mjs"
