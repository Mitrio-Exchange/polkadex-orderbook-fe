#!/usr/bin/env bash
#
# Re-vendor the shared data layer from the OFE checkout.
#
# WHY THIS SCRIPT EXISTS
# MM vendors @orderbook/core (src/core) and @orderbook/format (src/format)
# rather than depending on the OFE workspace. The first vendored copy silently
# went stale: it still carried the retired AWS AppSync transport and predated
# the 2026-08 error-handling fixes, so every order-shaped feature was broken
# against the real backend while looking finished. Vendoring is only safe when
# the copy is a MECHANICAL, REPEATABLE product of this script - never hand-edit
# src/core or src/format; fix OFE core instead and re-run this.
#
# What is copied:
#   OFE packages/core/src    -> src/core       (--delete: removals propagate)
#   OFE packages/format/src  -> src/format
#   OFE apps/hestia/src/lib/hyperbridge/rpcTransport.{ts,test.ts}
#                            -> src/lib/hyperbridge/
#
# Allowed divergences are ONLY the patch files in scripts/core-patches/*.patch,
# applied after the copy. Everything else is drift; check-core-drift.sh fails
# CI on it.
#
# Usage:
#   scripts/sync-core.sh              # sync from ../Orderbook-Frontend
#   scripts/sync-core.sh --from PATH  # explicit OFE checkout
#   scripts/sync-core.sh --check      # verify only (what check-core-drift.sh runs)
#
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

# Default assumes the 2026-08-07 brand-segregated layout:
#   ~/Projects/Mitra/mitra-markets-fe   (here)
#   ~/Projects/Polkadex/Orderbook-Frontend  (OFE)
# The repos are no longer siblings - they live under different brand folders -
# so this is a cross-brand relative path, not "../". Override with --from.
OFE="${MM_OFE_PATH:-../../Polkadex/Orderbook-Frontend}"
CHECK=0
while [ $# -gt 0 ]; do
  case "$1" in
    --from)  OFE="$2"; shift 2 ;;
    --check) CHECK=1; shift ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

[ -d "$OFE/packages/core/src" ] || {
  echo "ERROR: OFE checkout not found at $OFE (need packages/core/src)." >&2
  echo "Pass --from <path-to-Orderbook-Frontend>." >&2; exit 1; }

sync_one() { # src dst
  if [ "$CHECK" -eq 1 ]; then
    # -c compares CONTENT, not size+mtime.
    #
    # Without it this check was useless: a folder rename and a Drive sync had
    # reset every mtime in the vendored tree, so the guard reported all ~180
    # files as drifted on a tree whose only real divergence was two stale
    # files. A guard that always fires is a guard everyone learns to skip, and
    # it hid exactly the thing it existed to catch - two retired Amplify
    # modules that OFE had deleted and MM still carried.
    #
    # The itemization filter keeps only lines that mean something:
    #   >f / <f     content actually differs (transfer needed)
    #   *deleting   present here, gone upstream  <- the case that was missed
    #   cd / cL     a directory or link would be created
    # Lines beginning with '.' are "no change needed" and are dropped.
    rsync -a -c --delete --dry-run -i \
      --exclude='*.orig' --exclude='*.rej' "$1/" "$2/" \
      | grep -E '^(>|<|\*deleting|c[dfLS])' || true
  else
    mkdir -p "$2"
    rsync -a -c --delete --exclude='*.orig' --exclude='*.rej' "$1/" "$2/"
  fi
}

# The trailing newlines are load-bearing: `$(...)` strips them, so without an
# explicit separator the last line of the core report ran into the first line of
# the format report and produced an unreadable hybrid filename.
DRIFT=""
DRIFT+="$(sync_one "$OFE/packages/core/src" "src/core")"$'\n'
DRIFT+="$(sync_one "$OFE/packages/format/src" "src/format")"$'\n'

# The hyperbridge lib is app-level in OFE (hestia/src/lib/hyperbridge) but it is
# shared policy, not app UI: RPC failover order, the ISMP quote ABI, the fee
# maths, the token/HFT address plumbing. MM had its own hand-written copies of
# ethereumToSubstrate.ts and useHyperbridgeFees.ts that predated the core sync,
# and they carried 12 of MM's 21 typecheck errors - viem/wagmi ABI shape
# mismatches that OFE had already solved. Copying beats re-solving.
#
# Synced as a whole directory (with --delete) for the same reason src/core is:
# a partial copy is how the two drift back apart.
if [ "$CHECK" -eq 0 ]; then
  mkdir -p src/lib/hyperbridge
  rsync -a -c --delete --exclude='*.orig' --exclude='*.rej' \
    "$OFE/apps/hestia/src/lib/hyperbridge/" "src/lib/hyperbridge/"
else
  DRIFT+="$(rsync -a -c --delete --dry-run -i --exclude='*.orig' --exclude='*.rej' \
    "$OFE/apps/hestia/src/lib/hyperbridge/" "src/lib/hyperbridge/" \
    | grep -E '^(>|<|\*deleting|c[dfLS])')"$'\n'
fi

# Patches: the ONLY sanctioned divergences. Today the set is EMPTY on purpose -
# next/navigation and process.env are handled by vite.config.ts aliases/defines
# OUTSIDE the vendored tree, so the copy stays byte-identical to OFE. If a
# patch ever becomes necessary, add scripts/core-patches/NNN-name.patch and it
# will be applied (and drift-checked) here.
if [ "$CHECK" -eq 0 ] && ls scripts/core-patches/*.patch >/dev/null 2>&1; then
  for p in scripts/core-patches/*.patch; do
    echo "applying $(basename "$p")"
    patch -p1 --forward < "$p"
  done
fi

if [ "$CHECK" -eq 1 ]; then
  if [ -n "$(printf '%s' "$DRIFT" | tr -d '[:space:]')" ]; then
    echo "CORE DRIFT DETECTED - src/core|src/format|rpcTransport differ from OFE:" >&2
    printf '%s\n' "$DRIFT" | sed 's/^/  /' >&2
    echo "Never hand-edit the vendored tree. Fix OFE core and re-run scripts/sync-core.sh." >&2
    exit 1
  fi
  echo "core in sync with $OFE"
else
  echo "synced from $OFE"
  echo "  src/core:   $(find src/core -name '*.ts' -o -name '*.tsx' | wc -l | tr -d ' ') files"
  echo "  src/format: $(find src/format -type f | wc -l | tr -d ' ') files"
  echo "Now run: yarn typecheck && yarn test"
fi
