#!/usr/bin/env bash
# The image assets must carry the CURRENT brand.
#
# WHY THIS EXISTS
# check-brand.sh stops the brand name leaking into components. It cannot help
# with the opposite failure: an image file that still carries a RETIRED brand.
# Artwork legitimately contains the name and the accent colour, so it is
# excluded from that guard - and exclusion is how it rots.
#
# The favicon shipped a purple gradient square containing a "P" through two
# renames. Every browser tab, every bookmark, every home-screen icon showed a
# brand that had not existed for months. Nothing failed, because nothing looks
# at path data and hex codes.
#
# So this asserts the reverse of the other guard: these files MUST contain the
# current name and the current accent.
set -euo pipefail

cd "$(dirname "$0")/.."

# Read both from their single sources rather than restating them here, or this
# guard becomes the third place a rename has to edit.
NAME=$(grep -oE 'const BRAND_NAME = "[^"]+"' src/config/brand.ts | sed 's/.*"\(.*\)"/\1/')
ACCENT=$(grep -oE '^\s*--accent: #[0-9a-fA-F]{6}' src/index.css | head -1 | grep -oE '#[0-9a-fA-F]{6}')

if [ -z "$NAME" ] || [ -z "$ACCENT" ]; then
  echo "check-brand-assets: FAIL - could not read the name or accent from source" >&2
  echo "  name='$NAME' accent='$ACCENT'" >&2
  echo "  This guard reads them rather than restating them; if the format changed, fix it here." >&2
  exit 1
fi

fail=0

# The share card renders the name as text, so it must be the current one.
if ! grep -qF "$NAME" brand/og.svg; then
  echo "check-brand-assets: FAIL - brand/og.svg does not contain '$NAME'" >&2
  fail=1
fi

# THE MARK ITSELF, not just its colour.
#
# The checks below assert the artwork carries the current NAME and ACCENT. Both
# passed the whole time the marketing site was shipping a completely different
# logo: a ring with an orderbook ladder in it, in the right accent, beside the
# right wordmark. Right colour, right name, wrong mark. Two products, one brand,
# two logos, and every guard green.
#
# The geometry is hand-copied into five files across two repos, and each of the
# two repos carried a comment saying so and admitting nothing checked it. A
# comment is not a guard. So: extract the active mark's rects from Logo.tsx, the
# single source, and require every derived asset to contain all of them.
#
# Compared as normalised text rather than rendered pixels, which is the cheap
# 95%: it catches a stale mark, a half-applied rebrand and a hand-tweaked
# coordinate. It does NOT catch a file that has the right rects plus extra
# elements, so keep the derived files minimal.
MARK=$(grep -oE 'export const ACTIVE_MARK: MarkName = "[^"]+"' src/components/layout/Logo.tsx \
  | sed 's/.*"\(.*\)"/\1/')

# The rects of the ACTIVE mark, in source order, whitespace-normalised and
# stripped of the self-closing slash so JSX and plain SVG compare equal.
mark_rects=$(
  awk -v want="$MARK" '
    # Map the ACTIVE_MARK key to its component function name via the MARKS table.
    /^const MARKS/        { in_map = 1 }
    in_map && $0 ~ "\"?" want "\"?[[:space:]]*:" {
      line = $0; sub(/.*:[[:space:]]*/, "", line); sub(/,.*/, "", line);
      gsub(/[[:space:]]/, "", line); fn = line; in_map = 0
    }
    END { print fn }
  ' src/components/layout/Logo.tsx
)

if [ -z "$MARK" ] || [ -z "$mark_rects" ]; then
  echo "check-brand-assets: FAIL - could not resolve ACTIVE_MARK from Logo.tsx" >&2
  echo "  ACTIVE_MARK='$MARK' component='$mark_rects'" >&2
  echo "  This guard reads the mark rather than restating it; if Logo.tsx's shape" >&2
  echo "  changed, fix the parser here rather than hardcoding the geometry." >&2
  exit 1
fi

rects=$(
  awk -v fn="$mark_rects" '
    $0 ~ "^function " fn "\\(" { inside = 1 }
    inside && /<rect/ {
      line = $0
      gsub(/[[:space:]]+/, " ", line)
      gsub(/ ?\/>/, ">", line)
      sub(/^ /, "", line)
      print line
    }
    inside && /^}/ { inside = 0 }
  ' src/components/layout/Logo.tsx
)

if [ -z "$rects" ]; then
  echo "check-brand-assets: FAIL - mark '$MARK' ($mark_rects) has no <rect> geometry" >&2
  echo "  Marks drawn with <path> or <circle> are not yet supported by this check." >&2
  exit 1
fi

# Derived artwork, in BOTH repos. The site path is relative and optional: MM
# must not fail because a sibling checkout is missing, but when it is there it
# gets checked, because a divergence there is exactly the bug this exists for.
#
# The site used to live at ../../Aksum/aksum.network/sites/mitrio, inside the
# four-site monorepo. It is now its own repo beside this one. That is why the
# path is a SIBLING and no longer a reach into another project: both halves of
# the brand now sit under the same parent, which is the arrangement this check
# was awkwardly working around before.
derived=(public/favicon.svg brand/icon-source.svg brand/og.svg)
SITE="../mitrio-exchange-site"
# The TESTNET site shares the mark and deliberately does NOT share the accent:
# amber #fbbf24 instead of steel, so a test venue is never mistaken for the live
# one. It therefore belongs in the GEOMETRY check below and must stay out of the
# accent check further down - asserting the steel there would force the two
# venues to look identical, which is the thing the amber exists to prevent.
TESTNET="../varuna-exchange-site"
for f in "$SITE/public/favicon.svg" "$SITE/public/mark.svg" "$SITE/public/og.svg" \
         "$SITE/src/components/ui.jsx" \
         "$TESTNET/public/favicon.svg" "$TESTNET/public/mark.svg" \
         "$TESTNET/public/og.svg" "$TESTNET/src/components/ui.jsx"; do
  [ -f "$f" ] && derived+=("$f")
done

for f in "${derived[@]}"; do
  norm=$(sed -E 's/[[:space:]]+/ /g; s/ ?\/>/>/g' "$f")
  while IFS= read -r r; do
    [ -z "$r" ] && continue
    if ! printf '%s' "$norm" | grep -qF "$r"; then
      echo "check-brand-assets: FAIL - $f is missing a rect of the active mark '$MARK'" >&2
      echo "    expected: $r" >&2
      fail=1
    fi
  done <<< "$rects"
done

# Every image carries the accent. A stale one is the favicon failure exactly.
for f in public/favicon.svg brand/icon-source.svg brand/og.svg; do
  if ! grep -qiF "$ACCENT" "$f"; then
    echo "check-brand-assets: FAIL - $f does not use the current accent $ACCENT" >&2
    fail=1
  fi
done

# NO RETIRED NAME MAY APPEAR IN ARTWORK.
#
# Asserting the CURRENT name is present is only half the test, and the weaker
# half. brand/og.svg passed every check while its strapline read "Settles on
# Polkadex" months after the chain was renamed - because the card also says
# "Mitrio" and uses the right accent, so the positive checks were all satisfied.
# The share card is the single most public artefact here: it is what renders in
# every link preview, and it was the last thing anyone would think to open.
#
# Retired names are listed rather than derived, because by definition nothing in
# the codebase still declares them. A rename ADDS its old name to this list; that
# is the one manual step, and it is the cheapest possible one.
#
# CHAIN names count. The chain rename is display-only in code (wire values keep
# the old identifiers on purpose, see docs/README.md), but artwork has no wire
# values in it - a chain name in a picture is always display copy.
RETIRED=("DexiFi" "Polkadex" "Mitra Markets" "mitra.exchange" "Polkadex Nova")

for f in public/favicon.svg brand/icon-source.svg brand/og.svg \
         "$SITE/public/favicon.svg" "$SITE/public/mark.svg" "$SITE/public/og.svg" \
         "$TESTNET/public/favicon.svg" "$TESTNET/public/mark.svg" "$TESTNET/public/og.svg"; do
  [ -f "$f" ] || continue
  for old in "${RETIRED[@]}"; do
    if grep -qF "$old" "$f"; then
      echo "check-brand-assets: FAIL - $f still contains the retired name '$old'" >&2
      fail=1
    fi
  done
done

if [ "$fail" -ne 0 ]; then
  cat >&2 <<EOF

  These files are artwork, so they are excluded from check-brand.sh and nothing
  else inspects them. Redraw them from the active mark in
  src/components/layout/Logo.tsx and see brand/README.md.

  The two PNGs are built from these sources and must be re-exported too.
EOF
  exit 1
fi

echo "check-brand-assets: OK - artwork carries '$NAME' and $ACCENT"
