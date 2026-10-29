#!/usr/bin/env bash
# Standing rule: no em dashes and no en dashes, anywhere in the repo.
#
# WHY A GUARD AND NOT JUST A SWEEP
# The repo was swept clean once (112 of them, inherited from the design
# prototype and from my own writing). A sweep fixes today; every paste from a
# word processor, a design doc or a chat transcript brings them back, and they
# are invisible in review because they look almost exactly like a hyphen.
#
# Plain ASCII hyphens also survive a monospace column, a grep, a CSV export and
# a terminal with a narrow font, which the typographic dashes do not.
set -euo pipefail

cd "$(dirname "$0")/.."

# Tracked files only: node_modules and build output are not ours to police.
#
# design/ IS EXCLUDED ON PURPOSE. Every one of the 240-odd dashes in there sits
# inside a design-tool export - .dc.html files and the CLAUDE.md notes shipped
# alongside them. Those are a record of what was handed over, not prose we
# wrote, and editing them would quietly diverge the archive from the artefact it
# is meant to preserve. The rule governs what we author.
# design/ and the synced handover documents are EXCLUDED, for the same reason.
#
# design/ holds design-tool exports. docs/UX-LEARNINGS-FROM-TESTNET.md is a
# synced copy of a document maintained elsewhere, and docs/archive/ holds the
# Mitrio-era documents as they were written; the point of both is that a diff
# against the source is empty.
# Rewriting their punctuation here would make that diff permanently noisy and
# hide the real changes - which is the one thing the sync exists to surface.
#
# The rule governs what we author. It does not govern what we mirror.
# Tracked files PLUS new, non-ignored ones.
#
# This was tracked-only and therefore blind to a brand-new file - verified by
# planting a dash in one and watching it pass. The same hole existed in
# check-brand.sh and was found the same way. A file git would happily add is a
# file about to ship, so it gets checked now rather than one commit later.
#
# SECOND HOLE, SAME SHAPE, FOUND 2026-09-14. The globs were
# 'src/* docs/* scripts/* *.md *.html' - an ALLOWLIST OF PATHS. Root-level files
# carrying prose were therefore never scanned at all: vite.config.ts held four em
# dashes in its comments and this script reported OK. The first hole was about
# WHICH FILES GIT KNOWS. This one was about WHICH PATHS WE THOUGHT TO NAME, and
# that is the worse of the two, because a path allowlist goes quietly stale every
# time the repo grows a directory and nothing tells you.
#
# So the selection is now an EXCLUDE LIST, not an include list. Everything git
# knows about is scanned unless there is a stated reason not to, which means a
# new directory is covered on the day it appears rather than the day someone
# remembers this file. `grep -I` drops binary files (the screenshots, the fonts,
# the PNGs) without needing an extension list, so that is not a second allowlist
# smuggled back in. Build output is already absent: dist/ is gitignored, and
# --exclude-standard honours that.
# PORTABILITY: read loop, NOT mapfile.
#
# macOS ships bash 3.2.57 and `mapfile` arrived in bash 4.0. On a Mac this
# script did not "find nothing" - `mapfile` was not a command, the array was
# never set, and `${#arr[@]}` under `set -u` then died with "unbound variable",
# so the guard reported FAILURE on a clean tree. Three guards did this and the
# CI/sandbox never caught it, because Linux bash is 5.x.
files=()
while IFS= read -r __line; do
  [ -n "$__line" ] && files+=("$__line")
done < <(
  {
    git ls-files 2>/dev/null
    git ls-files --others --exclude-standard 2>/dev/null
  } \
    | grep -v '^design/' \
    | grep -v '^docs/UX-LEARNINGS-FROM-TESTNET\.md$' \
    | grep -v '^docs/archive/' \
    | grep -v '^yarn\.lock$' \
    | sort -u \
    || true
)

if [ ${#files[@]} -eq 0 ]; then
  echo "check-dashes: no tracked files to scan"
  exit 0
fi

# THE PATTERN IS BUILT FROM BYTES, NOT TYPED.
#
# The first version of this script spelled the two characters out in its own
# grep expression - and then failed on itself the moment it was committed and
# started appearing in `git ls-files`. Which is correct behaviour: a file
# containing an em dash contains an em dash, and a guard that exempts itself is
# a guard with a hole in it.
#
# So the pattern is assembled from UTF-8 bytes instead. U+2014 EM DASH is
# E2 80 94; U+2013 EN DASH is E2 80 93. Neither character appears literally
# anywhere in this file, so it passes its own check honestly.
pattern=$(printf '\xe2\x80\x94|\xe2\x80\x93')

hits=$(grep -I -nE "$pattern" ${files[@]+"${files[@]}"} 2>/dev/null || true)

if [ -n "$hits" ]; then
  echo "check-dashes: FAIL - em or en dashes found. Use a plain hyphen."
  echo "$hits" | sed 's/^/  /'
  exit 1
fi

echo "check-dashes: OK - no em or en dashes"
