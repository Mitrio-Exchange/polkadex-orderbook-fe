#!/usr/bin/env bash
#
# Fail if a product-brand literal appears anywhere outside src/config/brand.ts.
#
# The rename is coming - the name has been DexiFi, then Mitra Markets, and is
# explicitly still provisional. This guard is what makes the next rename a
# one-file edit instead of an archaeology exercise. It is cheap to run and it
# only ever gets cheaper to obey.
#
# It does NOT police "Polkadex". That is the settlement chain, a fact rather
# than a brand, and it has a legitimate home in src/config/brand.ts's CHAIN
# block plus the infrastructure hostnames. Conflating the two is how a rebrand
# ends up renaming a blockchain.
#
# Exit codes: 0 clean, 1 violations found.

set -euo pipefail
cd "$(dirname "$0")/.."

BRAND_FILE="src/config/brand.ts"

# Brand names, current and historical. Add the next one here on the day it is
# chosen, BEFORE it is typed anywhere else.
# Every name this product has had, current one FIRST.
#
# The current name matters most - the guard exists to stop a component
# hardcoding the name we ship TODAY, which is the literal a developer is most
# likely to type without thinking. The retired names stay so a leftover from
# either earlier rebrand is still caught.
#
# Add the new name here as part of any future rename. A guard that does not know
# the current brand passes happily while the thing it guards leaks.
#
# Both patterns are matched CASE-INSENSITIVELY, and the current name with a
# space, a hyphen or no gap ("polkadex-orderbook" is how it appears in a file
# name or a package id). The current name was case-sensitive and space-only, so
# a slug of it typed into src would have passed. "Polkadex" alone is not
# matched: that is the chain (see above). Retired names have no legitimate use
# in src at any case; this was one case-sensitive list, so the CSV export's
# retired-name file prefix sat in src unnoticed (review 2026-11-18, story A1).
# "Mitra Markets" also matches with a hyphen or no gap; plain "mitra" does not,
# because mitra-venue is the engine's repo.
CURRENT='polkadex[ -]?orderbook|orderbook\.polkadex\.ee'
RETIRED='Mitrio|DexiFi|Mitra[ -]?Markets|mitra\.exchange'

# Paths that legitimately carry the name:
#   brand.ts        - the single source
#   index.html      - static shell; Vite cannot read TS at transform time, so
#                     the title here is generic and set at runtime (see main.tsx)
#   package.json    - npm identity, not user-facing copy
#   docs/, design/  - prose about the product, which is meant to say the name
#
# wrangler.jsonc was excluded here as a deploy-target name. AD-14 deleted the
# file; the exemption is gone with it. An exemption for a path nobody recognises
# is how a real leak gets waved through, so exclusions die with what they excuse.
EXCLUDES=(
  ":(exclude)$BRAND_FILE"
  ":(exclude)package.json"
  ":(exclude)docs/*"
  ":(exclude)design/*"
  ":(exclude)scripts/check-brand.sh"
  ":(exclude)yarn.lock"
)

# TRACKED FILES **PLUS NEW, NON-IGNORED ONES**.
#
# This used to be tracked-only, reasoned as "an untracked scratch file is not
# shipped". That is true of a scratch file and false of the case that matters: a
# developer adds src/components/Foo.tsx containing the brand literal, runs
# preflight, is told it is clean, and commits. The guard was a commit behind on
# precisely the files most likely to carry a fresh literal - new ones.
#
# Found by planting a literal in a new file and watching the guard pass.
#
# `--exclude-standard` keeps gitignored paths out, so node_modules, dist and
# local env files are still skipped. A new file under src/ that git would happily
# add is a file about to ship.
untracked=()
while IFS= read -r f; do
  case "$f" in src/*|index.html) untracked+=("$f") ;; esac
done < <(git ls-files --others --exclude-standard 2>/dev/null)

# One search per pattern, tracked then new files. $1 is the pattern, $2 is
# empty or -i. Kept as a function so the two patterns cannot be searched
# differently by accident; bash 3.2 compatible (scripts/check-bash32.sh).
search() {
  local pattern="$1" case_flag="$2" tracked untracked_out=""
  tracked=$(git grep -nIE $case_flag "$pattern" -- src index.html "${EXCLUDES[@]}" 2>/dev/null || true)
  if [ ${#untracked[@]} -gt 0 ]; then
    untracked_out=$(grep -nIE $case_flag "$pattern" ${untracked[@]+"${untracked[@]}"} 2>/dev/null || true)
  fi
  printf '%s\n%s\n' "$tracked" "$untracked_out"
}

hits=$( { search "$CURRENT" "-i"; search "$RETIRED" "-i"; } | sed '/^$/d' | sort -u)

if [ -z "$hits" ]; then
  echo "brand guard: clean - no brand literals outside $BRAND_FILE"
  exit 0
fi

echo "BRAND LITERAL OUTSIDE $BRAND_FILE:" >&2
printf '%s\n' "$hits" | sed 's/^/  /' >&2
cat >&2 <<EOF

The product name is provisional. Import it instead:

  import { BRAND } from "@/config/brand";
  ...{BRAND.name}...

If this really is a place the literal belongs, add the path to EXCLUDES in
scripts/check-brand.sh with a comment saying why.
EOF
exit 1
