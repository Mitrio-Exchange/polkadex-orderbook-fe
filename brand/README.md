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
npx --yes @resvg/resvg-js-cli --fit-width 180  brand/icon-source.svg public/apple-touch-icon.png
npx --yes @resvg/resvg-js-cli --fit-width 1200 brand/og.svg          public/og.png
```

or open each in any editor and export at those sizes.

The flags matter: this CLI takes `--fit-width` before positional
`<input> <output>`, and it derives the height from the viewBox. The `-w/-h`
form written here previously was from a different tool, printed usage instead
of rendering, and the failure was invisible because the old PNG stayed on disk
with its old timestamp. **Check the mtime after exporting**, not just that a
file is present.

One more trap, learned the same way: a double hyphen is illegal inside an XML
comment, so a comment in an SVG that quotes one of these commands makes the
file unparseable. resvg rejects it outright; some editors do not.

## Why these are not generated at build time

They could be, with a rasteriser as a build dependency. That was not done
because the assets change roughly once per rebrand - three times in this
product's life - and a native-binary dependency in the build is a real cost
paid on every CI run to save a manual step taken once a year.

The reference in `index.html` is the forcing function: if the PNG is missing,
the share card is empty and someone notices immediately.

## The mark

The mark is the original Polkadex mark, and `Logo.tsx` carries the original
Polkadex Orderbook lockup (the four chevrons with the pink core, and the
lowercase "orderbook" wordmark with a pink full stop), copied from
Orderbook-Frontend's `Logo.Orderbook` rather than redrawn. **These files bake
in the same paths.** If the mark changes, redraw them from the `PolkadexMark`
function.

`scripts/check-brand-assets.sh` checks that they agree: it reads every
`d="..."` of the active mark out of `Logo.tsx` and requires each derived file to
contain all of them, and it requires the current name in the share card and the
current accent in every image. It compares path data as text, so it catches a
stale mark or an edited coordinate; it does not catch extra elements added
around a correct mark, so keep the derived files minimal.
