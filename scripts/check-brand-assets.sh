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

# Every image carries the accent. A stale one is the favicon failure exactly.
for f in public/favicon.svg brand/icon-source.svg brand/og.svg; do
  if ! grep -qiF "$ACCENT" "$f"; then
    echo "check-brand-assets: FAIL - $f does not use the current accent $ACCENT" >&2
    fail=1
  fi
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
