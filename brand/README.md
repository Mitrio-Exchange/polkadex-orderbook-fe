# Brand source files

SVG masters for the two raster assets the site references and this environment
cannot produce. **Both are referenced by `index.html` and the generated
manifest, so they must exist in `public/` before launch** or iOS shows a
screenshot for the home-screen icon and link previews show nothing.

| source | produces | why raster |
|---|---|---|
| `icon-source.svg` | `public/apple-touch-icon.png` at 180x180 | iOS ignores SVG icons entirely |
| `og.svg` | `public/og.png` at 1200x630 | most platforms will not render an SVG `og:image` |

Either way works:

```
npx --yes @resvg/resvg-js-cli brand/icon-source.svg -w 180 -h 180 public/apple-touch-icon.png
npx --yes @resvg/resvg-js-cli brand/og.svg          -w 1200 -h 630 public/og.png
```

or open each in any editor and export at those sizes.

## Why these are not generated at build time

They could be, with a rasteriser as a build dependency. That was not done
because the assets change roughly once per rebrand - three times in this
product's life - and a native-binary dependency in the build is a real cost
paid on every CI run to save a manual step taken once a year.

The reference in `index.html` is the forcing function: if the PNG is missing,
the share card is empty and someone notices immediately.

## The mark

`ACTIVE_MARK` in `src/components/layout/Logo.tsx` selects which of four
candidates the app renders. **These files bake in the current one.** If the
active mark changes, redraw both from the new `<g>` block - nothing checks that
they agree, which is precisely how the old favicon survived two rebrands
carrying a wordmark and a palette from a brand that no longer existed.
