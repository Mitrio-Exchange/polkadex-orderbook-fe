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
# The geometry is hand-copied into the derived files, so a comment saying so is
# not a guard. Extract the active mark's paths from Logo.tsx, the single source,
# and require every derived asset to contain all of them.
#
# Compared as the path data strings rather than rendered pixels, which is the
# cheap 95%: it catches a stale mark, a half-applied rebrand and a hand-tweaked
# coordinate. It does NOT catch a file that has the right paths plus extra
# elements, so keep the derived files minimal.
MARK=$(grep -oE 'export const ACTIVE_MARK: MarkName = "[^"]+"' src/components/layout/Logo.tsx \
  | sed 's/.*"\(.*\)"/\1/')

# The component function the MARKS table maps the active key to.
mark_fn=$(
  awk -v want="$MARK" '
    /^const MARKS/        { in_map = 1 }
    in_map && $0 ~ "\"?" want "\"?[[:space:]]*:" {
      line = $0; sub(/.*:[[:space:]]*/, "", line); sub(/,.*/, "", line);
      gsub(/[[:space:]]/, "", line); fn = line; in_map = 0
    }
    END { print fn }
  ' src/components/layout/Logo.tsx
)

if [ -z "$MARK" ] || [ -z "$mark_fn" ]; then
  echo "check-brand-assets: FAIL - could not resolve ACTIVE_MARK from Logo.tsx" >&2
  echo "  ACTIVE_MARK='$MARK' component='$mark_fn'" >&2
  echo "  This guard reads the mark rather than restating it; if Logo.tsx's shape" >&2
  echo "  changed, fix the parser here rather than hardcoding the geometry." >&2
  exit 1
fi

# Every d="..." inside the active mark's function, in source order.
geometry=$(
  awk -v fn="$mark_fn" '
    $0 ~ "^function " fn "\\(" { inside = 1 }
    inside && /<path d="/ {
      line = $0
      sub(/.*<path d="/, "", line)
      sub(/".*/, "", line)
      print line
    }
    inside && /^}/ { inside = 0 }
  ' src/components/layout/Logo.tsx
)

if [ -z "$geometry" ]; then
  echo "check-brand-assets: FAIL - mark '$MARK' ($mark_fn) has no <path d=...> geometry" >&2
  exit 1
fi

derived=(public/favicon.svg brand/icon-source.svg brand/og.svg)

for f in "${derived[@]}"; do
  while IFS= read -r d; do
    [ -z "$d" ] && continue
    if ! grep -qF "d=\"$d\"" "$f"; then
      echo "check-brand-assets: FAIL - $f is missing a path of the active mark '$MARK'" >&2
      echo "    expected: d=\"${d:0:60}...\"" >&2
      fail=1
    fi
  done <<< "$geometry"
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
RETIRED=("Mitrio" "mitrio.exchange" "Aksum Network" "AKSUM" "DexiFi" "Mitra Markets" "mitra.exchange" "Polkadex Nova")

for f in public/favicon.svg brand/icon-source.svg brand/og.svg; do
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
