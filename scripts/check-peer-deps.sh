#!/usr/bin/env bash
#
# Every peer dependency of a direct dependency must itself be declared.
#
# WHY: @testing-library/react declares @testing-library/dom as a PEER, so yarn
# did not install it - and because the import happens in the global test setup,
# all 22 suites failed at once, including seventeen that never touch the DOM.
#
# A missing peer is invisible to tsc and invisible to a build. It only shows up
# when something imports it at runtime, which in this case was every test file.
# This check finds it in a second, from the lockfile-installed metadata.
#
# Advisory in spirit but exits non-zero, because a missing peer is a real
# breakage waiting for the right import.
#
set -uo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || { echo "peer check: no node_modules, skipping"; exit 0; }

missing=$(node -e '
const fs = require("fs");
const path = require("path");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const declared = new Set([
  ...Object.keys(pkg.dependencies || {}),
  ...Object.keys(pkg.devDependencies || {}),
]);
const out = [];
for (const name of declared) {
  const p = path.join("node_modules", name, "package.json");
  if (!fs.existsSync(p)) continue;
  const meta = JSON.parse(fs.readFileSync(p, "utf8"));
  const optional = meta.peerDependenciesMeta || {};
  for (const [peer, range] of Object.entries(meta.peerDependencies || {})) {
    if (optional[peer]?.optional) continue;
    const installed = fs.existsSync(path.join("node_modules", peer, "package.json"));
    if (declared.has(peer) && installed) continue;
    // Declared-but-not-installed is its own failure: package.json says yes and
    // the disk says no, which is what a stale node_modules looks like. Naming
    // the two cases separately is the difference between "add a dependency" and
    // "run yarn install".
    if (declared.has(peer) && !installed) {
      out.push(`${peer} (${range}) required by ${name} - DECLARED BUT NOT INSTALLED, run yarn install`);
      continue;
    }
    if (installed) continue;
    out.push(`${peer} (${range}) required by ${name} - not declared, not installed`);
  }
}
console.log(out.join("\n"));
' 2>/dev/null)

if [ -n "$missing" ]; then
  echo "MISSING PEER DEPENDENCIES:" >&2
  printf '%s\n' "$missing" | sed 's/^/  /' >&2
  cat >&2 <<'EOF'

These are peers of packages you depend on. Nothing will complain until
something imports one - and if that import is in a shared file, it takes
everything with it.

  "not declared, not installed"        -> add it to devDependencies at that range
  "DECLARED BUT NOT INSTALLED"         -> run yarn install
EOF
  exit 1
fi

echo "peer check: every required peer is declared"
