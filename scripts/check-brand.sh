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
PATTERN='DexiFi|dexifi|Mitra Markets|mitra\.exchange'

# Paths that legitimately carry the name:
#   brand.ts        - the single source
#   index.html      - static shell; Vite cannot read TS at transform time, so
#                     the title here is generic and set at runtime (see main.tsx)
#   package.json    - npm identity, not user-facing copy
#   wrangler.jsonc  - deploy target name, not user-facing copy
#   docs/, design/  - prose about the product, which is meant to say the name
EXCLUDES=(
  ":(exclude)$BRAND_FILE"
  ":(exclude)package.json"
  ":(exclude)wrangler.jsonc"
  ":(exclude)docs/*"
  ":(exclude)design/*"
  ":(exclude)scripts/check-brand.sh"
  ":(exclude)yarn.lock"
)

# Tracked files only: an untracked scratch file is not shipped, and flagging it
# would train people to pass --no-verify, which is how guards die.
if ! hits=$(git grep -nIE "$PATTERN" -- src index.html "${EXCLUDES[@]}" 2>/dev/null); then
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
