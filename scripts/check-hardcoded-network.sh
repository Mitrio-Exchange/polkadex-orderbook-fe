#!/usr/bin/env bash
#
# No network endpoint may be hardcoded outside src/config/.
#
# WHY (rule 6): MM is built against the Polkadex testnet and launches on
# mainnet, and the mainnet runtime upgrade is outside our control. The cutover
# has to be a config change, not surgery. Every hostname that leaks into a
# helper or a component is one more place someone has to find on cutover day,
# and the ones that get missed are the ones nobody remembers writing.
#
# ALLOWED, and each for a stated reason:
#   src/config/**, src/core/config/**   the whole point - endpoints live here.
#                   Both count: one is MM's env layer, the other is the forked
#                   core's own config module. Role, not path prefix.
#   *.test.ts       fixtures like https://a.example are not deployments
#   localhost, 127.0.0.1, *.example, *.invalid, example.com
#   schema/spec URLs (w3.org, json-schema.org) - identifiers, not endpoints
#
set -uo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

ALLOWLIST_FILE="scripts/network-allowlist.txt"

# Every literal http(s)/ws(s) URL in app source, minus the exemptions above.
hits=$(grep -rnoE "(https?|wss?)://[a-zA-Z0-9._-]+" src \
        --include=*.ts --include=*.tsx 2>/dev/null \
      | grep -vE "^src/(core/)?config/" \
      | grep -v "\.test\.ts" \
      | grep -vE "://(localhost|127\.0\.0\.1)" \
      | grep -vE "://[a-zA-Z0-9._-]*\.(example|invalid)($|/)" \
      | grep -vE "://(example\.com|www\.w3\.org|json-schema\.org|schema\.org)" \
      || true)

# A file-based allowlist rather than more grep clauses: each exemption then
# carries a comment explaining WHY, and adding one is a reviewable diff instead
# of an edit to a regex nobody wants to touch.
if [ -f "$ALLOWLIST_FILE" ]; then
  while IFS= read -r line; do
    case "$line" in ''|'#'*) continue ;; esac
    hits=$(printf '%s\n' "$hits" | grep -vF "$line" || true)
  done < "$ALLOWLIST_FILE"
fi

hits=$(printf '%s\n' "$hits" | sed '/^$/d')

if [ -n "$hits" ]; then
  echo "HARDCODED NETWORK ENDPOINT OUTSIDE src/config/:" >&2
  printf '%s\n' "$hits" | sed 's/^/  /' >&2
  cat >&2 <<EOF

Rule 6: endpoints, chain ids and contract addresses live in the env layer and
the bridge registry, never in a helper or a component. Mainnet cutover must be
configuration, not surgery.

Move the value into src/config/ and read it from there. If it genuinely belongs
where it is, add the exact substring to $ALLOWLIST_FILE with a comment saying
why - an exemption that has to justify itself is one somebody will revisit.
EOF
  exit 1
fi

echo "network guard: no hardcoded endpoints outside src/config/"
