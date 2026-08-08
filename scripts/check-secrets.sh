#!/usr/bin/env bash
#
# Refuse to build over a credential-shaped string.
#
# TRACKED and UNTRACKED are reported SEPARATELY, because the remedy differs and
# only one of them ends in "rotate the key". OFE's first version conflated them
# and told the operator to treat a never-committed key as leaked. A guard that
# cries "rotate" when nothing escaped trains people to wave the real one
# through, which is precisely the failure it exists to prevent.
#
#   TRACKED   -> in git history, possibly pushed: ROTATE at the provider.
#   UNTRACKED -> one `git add -A` from disaster, but nothing has escaped:
#                move it, delete it or ignore it. No rotation.
#
# Patterns are split mid-literal so this script does not match itself.
#
set -uo pipefail   # not -e: every grep here can legitimately find nothing
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

command -v git >/dev/null 2>&1 || { echo "no git; skipping"; exit 0; }
git rev-parse --git-dir >/dev/null 2>&1 || { echo "not a repo; skipping"; exit 0; }

# Shape-matched, not name-matched. Blanking by NAME substring once wiped sixteen
# public bridge contract addresses and a token ticker out of .env.example,
# because "TOKEN" appeared in DEFAULT_TRANSFER_TOKEN. Shapes do not over-match
# that way.
PAT="AIza""Sy[0-9A-Za-z_-]{33}"
PAT="$PAT|sntry""s_[A-Za-z0-9]{16}"
PAT="$PAT|sntry""u_[A-Za-z0-9]{16}"
PAT="$PAT|xox[baprs]-[0-9A-Za-z-]{10,}"
PAT="$PAT|-----BEGIN [A-Z ]*PRIVATE KEY-----"

# `|| true` on every grep: with pipefail, a no-match exit 1 would kill the
# script silently. That is exactly how the old core drift guard failed - red
# CI, empty message, on a clean tree.
tracked=$(git ls-files -z 2>/dev/null \
  | xargs -0 grep -lEI "$PAT" 2>/dev/null || true)
untracked=$(git ls-files -z --others --exclude-standard 2>/dev/null \
  | xargs -0 grep -lEI "$PAT" 2>/dev/null || true)

status=0

if [ -n "$tracked" ]; then
  echo "CREDENTIAL-SHAPED STRING IN GIT-TRACKED FILES:" >&2
  printf '%s\n' "$tracked" | sed 's/^/  /' >&2
  cat >&2 <<'EOF'

These files are IN GIT. The value is visible to anyone with repo access, and if
the commit was pushed it is leaked for good.

  1. ROTATE the credential at the provider. Deleting the line is not enough.
  2. Keep tracked defaults keyless; keyed URLs belong only in the deploy host's
     untracked env file.
EOF
  status=1
fi

if [ -n "$untracked" ]; then
  echo "CREDENTIAL-SHAPED STRING IN UNTRACKED FILES:" >&2
  printf '%s\n' "$untracked" | sed 's/^/  /' >&2
  cat >&2 <<'EOF'

Nothing has leaked - these are NOT in git and NOT ignored, so no rotation is
needed. But they are one `git add -A` from being committed, which is the point
at which it would be.

Delete the stray copy, move it outside the repo, or add it to .gitignore.
(.env itself is already ignored; copies under other names are not - a
timestamped .env.bak was one `git add -A` from history in this very repo.)
EOF
  status=1
fi

[ "$status" -eq 0 ] && echo "secrets guard: clean (tracked and untracked)"
exit "$status"
