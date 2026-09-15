#!/usr/bin/env bash
# Every `design/...` and `deploy/...` path written in the docs must exist.
#
# WHY THIS EXISTS
# A brand sweep rewrote `design/Mitra Markets Brand Guide.dc.html` to
# `design/Mitrio Brand Guide.dc.html` in ARCHITECTURE-HL and ARCHITECTURE-LL.
# The rename was right for a brand name and wrong for a filename: the export on
# disk never moved, and nothing in a markdown file resolves a path, so both
# documents pointed at a file that does not exist and every check still passed.
# It was found by hand, weeks later, and only because someone went looking.
#
# The failure mode is the point. A dead link in prose is invisible - it costs
# nothing until the one person who needs that artefact goes to open it, which is
# exactly when they are least able to guess what it used to be called. See
# docs/README.md, "Naming in these documents".
#
# WHY ONLY design/ AND deploy/
# Those two directories hold concrete artefacts that already exist: design-tool
# exports and the nginx example. Paths under src/ are deliberately excluded,
# because the architecture documents describe modules that are planned and not
# yet built, and a guard that fails on an honest plan trains people to ignore it.
set -euo pipefail

cd "$(dirname "$0")/.."

# PORTABILITY: read loop, NOT mapfile.
#
# macOS ships bash 3.2.57 and `mapfile` arrived in bash 4.0. On a Mac this
# script did not "find nothing" - `mapfile` was not a command, the array was
# never set, and `${#arr[@]}` under `set -u` then died with "unbound variable",
# so the guard reported FAILURE on a clean tree. Three guards did this and the
# CI/sandbox never caught it, because Linux bash is 5.x.
docs=()
while IFS= read -r __line; do
  [ -n "$__line" ] && docs+=("$__line")
done < <(
  {
    git ls-files 'docs/*.md' '*.md' 2>/dev/null
    git ls-files --others --exclude-standard 'docs/*.md' '*.md' 2>/dev/null
  } \
    | grep -v '^docs/UX-LEARNINGS-FROM-TESTNET\.md$' \
    | grep -v '^docs/FUNDS-UX-PROPOSAL\.md$' \
    | sort -u \
    || true
)

if [ ${#docs[@]} -eq 0 ]; then
  echo "check-doc-paths: no docs to scan"
  exit 0
fi

# Backticks are the delimiter, which is what makes paths containing spaces
# ("Mitra Markets Brand Guide.dc.html") extractable at all. A second pass picks
# up unbackticked mentions, which cannot contain a space without becoming
# ambiguous with the prose around them.
candidates=$(
  {
    grep -ohE '`[^`]+`' ${docs[@]+"${docs[@]}"} 2>/dev/null \
      | tr -d '`' \
      | grep -E '^(design|deploy)/' || true
    grep -ohE '(^|[[:space:](])(design|deploy)/[A-Za-z0-9._/-]+' ${docs[@]+"${docs[@]}"} 2>/dev/null \
      | sed -E 's/^[[:space:](]+//' || true
  } \
    | sed -E 's/[.,;:)]+$//' \
    | sort -u
)

missing=""
while IFS= read -r p; do
  [ -z "$p" ] && continue
  [ -e "$p" ] || missing+="  $p"$'\n'
done <<< "$candidates"

if [ -n "$missing" ]; then
  echo "check-doc-paths: FAIL - documented paths that do not exist:"
  printf '%s' "$missing"
  echo "  Was this a brand rename applied to a filename? Artefacts under design/"
  echo "  keep their handover names. See docs/README.md."
  exit 1
fi

echo "check-doc-paths: OK - every documented design/ and deploy/ path resolves"
