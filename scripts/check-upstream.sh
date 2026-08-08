#!/usr/bin/env bash
#
# ADVISORY ONLY. Reports what changed in OFE since MM forked. Never fails a build.
#
# MM forked the data layer on 2026-08-07 (see FORK.md). src/core, src/format and
# src/lib/hyperbridge are now MM's own code, editable like any other file. The
# sync script and its drift guard are gone with the coupling they enforced.
#
# This exists only for the OVERLAP: OFE is still the live testnet lab until the
# testnet programme ends, so a backend-contract fix may still be DISCOVERED
# there first. During that window it is worth knowing what moved upstream, so
# the fix can be read and applied deliberately - not copied wholesale, which is
# how the debt would come back.
#
# It cannot fail CI, on purpose. A guard that blocks on upstream changes is the
# coupling we just removed.
#
# DELETE THIS SCRIPT when OFE is sunset. It is dated by design.
#
set -uo pipefail   # NOT -e: this script reports, it does not enforce
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

OFE="${MM_OFE_PATH:-../../Polkadex/Orderbook-Frontend}"
[ -d "$OFE/packages/core/src" ] || {
  echo "OFE checkout not found at $OFE - nothing to compare. That is fine."; exit 0; }

FORK_SHA="$(sed -n 's/^fork-point: //p' FORK.md 2>/dev/null | head -1)"
echo "MM forked at OFE ${FORK_SHA:-<unrecorded>}"
if [ -n "$FORK_SHA" ]; then
  echo
  echo "Commits in OFE's data layer since the fork:"
  (cd "$OFE" && git log --oneline "$FORK_SHA"..HEAD -- packages/core/src packages/format/src \
      apps/hestia/src/lib/hyperbridge 2>/dev/null) | sed 's/^/  /' \
    || echo "  (could not read OFE history)"
fi

echo
echo "Files that now differ (ours vs theirs). Differences are EXPECTED and grow:"
for pair in "packages/core/src:src/core" \
            "packages/format/src:src/format" \
            "apps/hestia/src/lib/hyperbridge:src/lib/hyperbridge"; do
  src="${pair%%:*}"; dst="${pair##*:}"
  # `|| true` on every grep. Without it, grep's exit-1-on-no-match propagates
  # and the script dies silently on the healthiest possible input - which is
  # exactly how the previous drift guard failed: red CI, empty message.
  n=$(rsync -a -c --dry-run -i --exclude='*.orig' --exclude='*.rej' \
        "$OFE/$src/" "$dst/" 2>/dev/null | grep -cE '^(>|<|c[dfLS])' || true)
  printf '  %-24s %s file(s) differ\n' "$dst" "${n:-0}"
done
echo
echo "Read anything relevant, apply it deliberately. Do not bulk-copy."
