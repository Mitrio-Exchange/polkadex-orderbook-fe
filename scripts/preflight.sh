#!/usr/bin/env bash
#
# Everything that must be true before a build. One command, so there is no
# "which checks did you run?" conversation.
#
# ORDER IS DELIBERATE: cheapest and most specific first. A credential in a
# tracked file should stop you in under a second, not after a four-minute
# typecheck. The guards that cannot be skipped come before the ones that can.
#
set -uo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

failed=()
run() { # label command...
  local label="$1"; shift
  printf '\n== %s ==\n' "$label"
  if "$@"; then
    return 0
  else
    failed+=("$label")
    return 0   # keep going: one report of everything beats one at a time
  fi
}

# Not skippable. A failed build costs minutes; a leaked key costs a rotation.
# FIRST. If the guards themselves cannot run on this shell, every result
# below is meaningless - and the way that failed was guards reporting FAILURE
# on a clean tree, which is the confusing direction.
run "bash32"   bash scripts/check-bash32.sh
run "secrets"  bash scripts/check-secrets.sh
run "network"  bash scripts/check-hardcoded-network.sh
run "core"     bash scripts/check-core-purity.sh
run "brand"    bash scripts/check-brand.sh
run "dashes"   bash scripts/check-dashes.sh
run "bundle"   bash scripts/check-bundle-scope.sh
run "assets"   bash scripts/check-brand-assets.sh
run "docpaths" bash scripts/check-doc-paths.sh

# Advisory: a missing peer is a real breakage waiting for the right import, but
# it does not necessarily break THIS build, so it reports rather than blocks.
printf '\n== peer dependencies (advisory) ==\n'
bash scripts/check-peer-deps.sh || true

# Advisory during the OFE overlap. Never fails - see FORK.md.
printf '\n== upstream (advisory) ==\n'
bash scripts/check-upstream.sh || true

run "typecheck" node node_modules/typescript/bin/tsc --noEmit
run "tests"     node node_modules/vitest/vitest.mjs run
run "ipfs package tests" node --test scripts/ipfsArtifact.test.mjs

# LAST, because it is the slowest - and it has to exist. From 2026-09-14 to
# 2026-09-29 every production build failed while everything above passed,
# because nothing above runs the production pipeline. This builds into a temp
# dir and then checks the artifact: no brand placeholder left, and no value
# from .env whose key the allowlist does not declare. See the script header.
run "build"     node scripts/check-build.mjs

printf '\n'
if [ ${#failed[@]} -eq 0 ]; then
  echo "preflight: all checks passed"
  exit 0
fi

# Expanding an EMPTY array under `set -u` is an "unbound variable" error on
# bash <= 4.3 - macOS still ships 3.2 - so the `+` form is not optional here.
# That bug once crashed a script on its healthiest possible input.
echo "preflight FAILED: ${failed[@]+${failed[@]}}" >&2
exit 1
