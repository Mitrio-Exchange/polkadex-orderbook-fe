#!/usr/bin/env bash
# check-pr-body: a pull request records its red run and its mutation probes (docs/HANDOVER.md
# section 7), along with the green run. CI passes the body as PR_BODY (never interpolated into the shell) and re-runs when the
# description is edited. Each required section must exist outside HTML comments and say
# something real: not the template's placeholder, not "n/a", "none", "tbd" or "-". A pull request
# that changes no code may write "No code changed" in both.
# Bash 3.2 and BSD awk compatible (scripts/check-bash32.sh).
set -uo pipefail

# The body without carriage returns and without HTML comments, single- or multi-line.
clean=$(printf '%s\n' "${PR_BODY:-}" | tr -d '\r' | awk '
  {
    line = $0; out = ""
    while (length(line) > 0) {
      if (incomment) {
        e = index(line, "-->")
        if (e == 0) { line = ""; break }
        line = substr(line, e + 3); incomment = 0
      } else {
        s = index(line, "<!--")
        if (s == 0) { out = out line; line = "" }
        else { out = out substr(line, 1, s - 1); line = substr(line, s + 4); incomment = 1 }
      }
    }
    sub(/[[:space:]]+$/, "", out); print out
  }')

# The text under a "## <name>" heading, up to the next "## " heading, blank lines dropped.
section() {
  awk -v want="## $1" '
    /^## / { inside = ($0 == want); next }
    inside && $0 ~ /[^[:space:]]/ { print }
  ' <<EOF
$clean
EOF
}

has_heading() {
  awk -v want="## $1" '$0 == want { found = 1 } END { exit found ? 0 : 1 }' <<EOF
$clean
EOF
}

placeholder_only() {
  awk '
    { t = tolower($0); gsub(/^[[:space:]*_-]+|[[:space:].*_]+$/, "", t) }
    t != "" && t != "n/a" && t != "na" && t != "none" && t != "tbd" && t != "-" { real = 1 }
    END { exit real ? 1 : 0 }
  ' <<EOF
$1
EOF
}

problems=""
kind=behavior
sections=("Red run" "Green run" "Mutation probes")
docs_marker="No code changed (docs only)."
if [ "$(section "Red run")" = "$docs_marker" ] && [ "$(section "Mutation probes")" = "$docs_marker" ]; then
  kind=docs-only
  sections=("Red run" "Mutation probes")
fi
for name in "${sections[@]}"; do
  if ! has_heading "$name"; then
    problems="$problems  missing the '## $name' section
"
    continue
  fi
  text=$(section "$name")
  if [ -z "$text" ] || placeholder_only "$text"; then
    problems="$problems  '## $name' is empty, still the template's placeholder, or only says n/a
"
  fi
done

if [ -n "$problems" ]; then
  echo "check-pr-body: FAIL - the pull request description does not record the test-driven evidence:" >&2
  printf '%s' "$problems" >&2
  echo "Fill in .github/pull_request_template.md: the failing run before the change, and each deliberate break with the tests that caught it." >&2
  exit 1
fi
# CI supplies the event SHAs. Without arguments this script lints just the text.
if [ "$#" -ne 0 ]; then
  [ "$#" -eq 2 ] || { echo "Usage: check-pr-body.sh [base head]" >&2; exit 1; }
  node "$(dirname "$0")/check-sprint-evidence.mjs" "$1" "$2" "$kind" || exit 1
fi
echo "check-pr-body: OK - required TDD sections recorded"
exit 0
