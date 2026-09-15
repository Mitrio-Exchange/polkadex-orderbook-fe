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

`ACTIVE_MARK` in `src/components/layout/Logo.tsx` selects which of four
candidates the app renders. **These files bake in the current one.** If the
active mark changes, redraw both from the new `<g>` block.

`scripts/check-brand-assets.sh` now checks that they agree. It reads the active
mark's rects out of `Logo.tsx` and requires every derived file to contain all of
them, across both this repo and the marketing site. That check exists because
the sentence here used to end "nothing checks that they agree", which was true,
and the consequences were: the old favicon survived two rebrands carrying a
wordmark and a palette from a brand that no longer existed, and later the
marketing site shipped an entirely different logo from the app for weeks - right
accent, right wordmark, wrong mark, every guard green.

Keep the derived SVGs minimal and keep their `viewBox` at `0 0 32 32`, so the
rects stay byte-identical and scale by width/height alone. The check compares
normalised text, so it catches a stale mark or an edited coordinate; it does not
catch extra elements added around a correct mark.
