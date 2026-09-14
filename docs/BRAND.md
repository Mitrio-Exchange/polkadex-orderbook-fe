# Brand

Third name for this product. DexiFi, then Mitra Markets, now the current one.
Every value below is either in `src/config/brand.ts` or `src/index.css`; nothing
here is decoration you can safely ignore, and nothing here should be retyped into
a component.

## The rename cost one file plus tokens

That is the whole argument for the indirection. `scripts/check-brand.sh` then
proved nothing had leaked - and caught three literals in comments I had just
written, plus one in a test file explaining why not to write literals.

## Colour

A clean break from the Kylix family, decided 2026-09-14. Mitra Markets shared
Kylix's foundation and lifted its indigo from Kylix's accent range; that
relationship is over, so the foundation is new too.

### The accent is gold, and it was measured

| | hue separation |
|---|---|
| from up-green `#2ebd85` | 117 degrees |
| from down-red `#f6465d` | 47 degrees |
| from Kylix mint | 133 degrees |
| from the indigo it replaces | 166 degrees |

Violet was the only other serious candidate and lost on numbers, not taste. It
sits **25 degrees** from the old indigo, so it would have read as a revision of
the brand being replaced rather than a break from it, and it fails contrast on
our own surfaces (4.38 against `--surface`, below the 4.5 body-text floor).

Green and red were never candidates. They are P&L.

The name helps: *Mitra* is the deity of covenant and of the sun. Contract and
gold, for an exchange. That is a reason rather than a rationalisation - the
colour was chosen on contrast and hue separation first.

### Tokens

Dark is the default. Ratios are against the surface each colour sits on.

| token | dark | ratio | light | ratio |
|---|---|---|---|---|
| `--bg` | `#0a0a0b` | | `#f5f5f7` | |
| `--surface` | `#131316` | | `#ffffff` | |
| `--surface-2` | `#1b1b20` | | `#eeeef1` | |
| `--border` | `#2a2a31` | decorative | `#e0e0e6` | decorative |
| `--text` | `#ededf0` | 15.87 AAA | `#15161a` | 18.08 AAA |
| `--muted` | `#8a8a95` | 5.43 AA | `#6a6b75` | 5.29 AA |
| `--accent` | `#e0a32e` | 8.34 AAA | `#8a5a00` | 5.93 AA |
| `--accent-2` | `#f0b429` | 9.95 AAA | `#a16207` | 4.92 AA |
| `--up` | `#2ebd85` | 7.71 AAA | `#127a50` | 5.35 AA |
| `--down` | `#f6465d` | 5.26 AA | `#c41e38` | 5.85 AA |
| `--on-accent` | `#0a0a0b` | 8.90 AAA | `#ffffff` | 5.93 AA |

Three of those need saying out loud.

**The light theme is not the dark theme's colours.** A gold that reads on
near-black is 1.83 on white. The light accent is the same hue, darkened until it
passes.

**`--on-accent` exists because the answer flips.** Black on the dark gold is
8.90; white on it is 2.22 and unreadable. On the light theme it is the other way
round. That is invisible to whoever picks the colour and obvious to whoever uses
the button, so it is a token rather than a per-button decision.

**The light P&L pair was failing before this work.** The old stylesheet used the
dark `#2ebd85` / `#f6465d` in both themes; on white they measure 2.40 and 3.53,
both under the 4.5 floor. Every price change on the light theme was failing
contrast and nobody had reported it. Same hues, darkened until they pass.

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

`Polkadex` and `PDEX` are facts about where this exchange settles. They live in
`CHAIN`, deliberately apart, so a rebrand cannot rewrite a chain name and a chain
migration cannot rewrite the product name. A test asserts they stay separate.
