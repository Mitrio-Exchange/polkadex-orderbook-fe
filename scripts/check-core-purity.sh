#!/usr/bin/env bash
#
# `process.env` must not appear in src/core.
#
# There is no `process` in a browser. Those reads only ever worked because Vite
# textually substituted them at build time, one hand-written `define` per key -
# so a new key silently resolved to `undefined` until someone remembered the
# config, and every value was frozen until a REBUILD rather than a restart.
#
# E10-S1 removed all 21. This exists so they cannot drift back one at a time,
# which is how they arrived in the first place.
#
set -uo pipefail
cd "$(dirname "$0")/.."

# Comments may discuss the history - the point is that no CODE reads it.
hits=$(grep -rn "process\.env\." src/core --include=*.ts --include=*.tsx 2>/dev/null \
       | grep -vE ":[0-9]+: *(\*|//)" || true)

if [ -n "$hits" ]; then
  echo "process.env INSIDE src/core:" >&2
  printf '%s\n' "$hits" | sed 's/^/  /' >&2
  cat >&2 <<'EOF'

Core reads configuration from the runtime store, not from a Node global that
does not exist in the browser. Use envValue / envFlag / envList from
src/core/config/runtime.ts, and declare the key in src/config/envKeys.ts.

Reading process.env here would work only until someone forgot the matching
Vite define, and would freeze the value at build time either way.
EOF
  exit 1
fi
echo "core purity: no process.env in src/core"
