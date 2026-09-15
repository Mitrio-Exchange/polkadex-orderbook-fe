# Brand

Third name for this product. DexiFi, then Mitrio, now the current one.
Every value below is either in `src/config/brand.ts` or `src/index.css`; nothing
here is decoration you can safely ignore, and nothing here should be retyped into
a component.

## The rename cost one file plus tokens

That is the whole argument for the indirection. `scripts/check-brand.sh` then
proved nothing had leaked - and caught three literals in comments I had just
written, plus one in a test file explaining why not to write literals.

## Colour

Own system, decided 2026-09-14. Kylix is a partner, not a parent brand, so
nothing here is constrained by it.

A first pass in gold was rejected on taste. Steel replaced it, and is stronger on
every measurement that matters.

### The accent is steel, and it was measured

| | hue separation |
|---|---|
| from up-green `#2ebd85` | 43 degrees |
| from down-red `#f6465d` | 153 degrees |
| from the indigo it replaces | 34 degrees |

Two candidates were rejected on numbers rather than taste.

**Cyan `#22d3ee`** is brighter and sits only **31 degrees** from up-green. In an
interface where green means "up", that is the tightest gap available, and it
narrows further for a colourblind trader.

**Violet `#a78bfa`** sits **21 degrees** from the old indigo, so it would have
read as a revision of the brand being replaced rather than a replacement for it.

Green and red were never candidates. They are P&L.

### The foundation is cool, on purpose

The surfaces carry a slight blue cast rather than being neutral near-black. A
warm-neutral base under a cool accent makes the accent read as an intrusion;
matching the temperature makes it read as one system.

### Tokens

Dark is the default. Ratios are against the surface each colour sits on.

| token | dark | ratio | light | ratio |
|---|---|---|---|---|
| `--bg` | `#0b0f14` | | `#f2f5f8` | |
| `--surface` | `#111821` | | `#ffffff` | |
| `--surface-2` | `#18212c` | | `#e9eef3` | |
| `--border` | `#243040` | decorative | `#d7dfe7` | decorative |
| `--text` | `#e6edf3` | 15.11 AAA | `#0f172a` | 17.85 AAA |
| `--muted` | `#8b98a5` | 6.06 AA | `#556370` | 6.17 AA |
| `--accent` | `#7dd3fc` | 10.71 AAA | `#075985` | 7.56 AAA |
| `--accent-2` | `#bae6fd` | 13.45 AAA | `#0c4a6e` | 9.46 AAA |
| `--up` | `#2ebd85` | 7.42 AAA | `#127a50` | 5.35 AA |
| `--down` | `#f6465d` | 5.06 AA | `#c41e38` | 5.85 AA |
| `--on-accent` | `#0b0f14` | 11.53 AAA | `#ffffff` | 7.56 AAA |

Three of those need saying out loud.

**The light theme is not the dark theme's colours.** A steel that reads on
near-black is 1.67 on white. The light accent is a much darker blue of the same
family.

**`--on-accent` exists because the answer flips.** A dark label on the dark-theme
accent is 11.53; on the light-theme accent it is 2.54 and unreadable, where white
is 7.56. That is invisible to whoever picks the colour and obvious to whoever uses
the button, so it is a token rather than a per-button decision.

**The light P&L pair was failing before this work.** The old stylesheet used the
dark `#2ebd85` / `#f6465d` in both themes; on white they measure 2.40 and 3.53,
both under the 4.5 floor. Every price change on the light theme was failing
contrast and nobody had reported it. Same hues, darkened until they pass.

**And the red-up flip undid the fix.** `[data-updown="redup"]` was a single block
carrying the dark values, so a light-theme user who flipped the convention got
the failing pair back through a setting almost nobody turns on. It is now written
once per theme. A flip that silently undoes a theme is worse than no flip,
because the user believes they changed only the order of two colours.

## The mark

Four candidates ship in `src/components/layout/Logo.tsx`. Switching is changing
`ACTIVE_MARK`; none of them is redrawn work.

- **depth-m** (active) - five bars, high at the edges and low in the middle. The
  silhouette is an M and it is also an order book: depth falls toward the spread
  and rises on both sides. The only candidate that is both a letterform for the
  name and a true picture of the product.
- **match** - two chevrons converging on one line. A trade is two sides agreeing
  a price; the vertical offset says bid and ask rather than symmetry.
- **aperture** - an open ring around a core. The gap is the point: the ring never
  closes around the user's funds.
- **book** - resting orders at four price levels. The most literal, and the most
  obviously a trading venue rather than a bank.

Every mark uses `currentColor` driven by `--accent`, so none carries a hardcoded
brand colour.

## The wordmark is not split

`brand.ts` warns against a two-tone split inside a single word, which the old
`Dexi|Fi` lockup did. That at least broke at a morpheme. The current name has
none, so a split would exist only to make two colours happen. The mark carries
the accent; the wordmark stays in `--text`.

## What is not brand

The settlement chain is a fact about where this exchange settles, not a brand.
It lives in `CHAIN`, deliberately apart, so a rebrand cannot rewrite a chain name
and a chain rename cannot rewrite the product name. A test asserts they stay
separable.

`CHAIN` carries three fields, and the last two are not interchangeable:

| field | meaning |
|---|---|
| `name` | the chain, as shown: **Aksum Network** |
| `nativeSymbol` | the token, **as shown**: `AKSUM` |
| `nativeAssetId` | the token, **as transmitted**: `PDEX` |

Polkadex is being renamed to Aksum Network and the front end is going first. The
runtime and the off-chain engine still identify the native token by the old id,
and market names are still `PDEXUSDT`. So the app displays one string and sends
another, via `src/lib/chain/displaySymbol.ts`, which maps **one way only** and
exports no inverse - if there is nothing to call, nothing can send a display
string to the chain.

When the runtime catches up, set `nativeAssetId` equal to `nativeSymbol`. A test
fails that day to say the mapping is now an identity and should be deleted.
