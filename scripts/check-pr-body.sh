#!/usr/bin/env bash
# check-pr-body: a pull request states its level and records what that level asks for
# (docs/HANDOVER.md section 7): MONEY the red run, the green run and the mutation probes, with its red
# commits; NORMAL the green run; LIGHT the level and its reason. The files decide too: see
# scripts/changeLevel.mjs. CI passes the body as PR_BODY (never interpolated into the shell) and re-runs when the
# description is edited. Each required section must exist outside HTML comments and say
# something real: not the template's placeholder, not "n/a", "none", "tbd" or "-". A MONEY pull request
# that changes documents only may write "No code changed (docs only)." in the red and mutation sections.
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
here=$(dirname "$0")
# CI supplies the event SHAs. Without arguments this script lints just the text.
[ "$#" -eq 0 ] || [ "$#" -eq 2 ] || { echo "Usage: check-pr-body.sh [base head]" >&2; exit 1; }
level=$(PR_BODY="$clean" node "$here/changeLevel.mjs" "$@") || problems="  no readable 'Level:' line with its reason
"
case "$level" in
  LIGHT) sections=() ;;
  NORMAL) sections=("Green run") ;;
  *) level=MONEY; sections=("Red run" "Green run" "Mutation probes") ;;
esac
docs_marker="No code changed (docs only)."
if [ "$level" = MONEY ] && [ "$(section "Red run")" = "$docs_marker" ] && [ "$(section "Mutation probes")" = "$docs_marker" ]; then
  kind=docs-only
  sections=("Red run" "Mutation probes")
fi
for name in ${sections[@]+"${sections[@]}"}; do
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
  echo "check-pr-body: FAIL - the pull request description does not record what a $level change needs:" >&2
  printf '%s' "$problems" >&2
  echo "Fill in .github/pull_request_template.md. What each level needs is in docs/HANDOVER.md section 7." >&2
  exit 1
fi
if [ "$#" -eq 2 ] && [ "$level" = MONEY ]; then
  PR_BODY="$clean" node "$here/check-sprint-evidence.mjs" "$1" "$2" "$kind" || exit 1
fi
echo "check-pr-body: OK - level $level, and the description records what it needs"
exit 0
