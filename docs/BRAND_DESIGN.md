# Brand colours in the app: the design

One design for the six brand items (#389 to #394). The guidelines and the list of differences are in [BRAND.md](BRAND.md). No code changes before the open questions at the end are answered.

## The rule

A word is written in the text colour. A hue stands beside the word, as an edge, a wash, a dot, a mark or an underline, and says what kind of word it is. That keeps the palette as it is, keeps every word readable on both themes, and leaves one filled pink button on a screen.

Two groups are the exception, because the hue is the message there: prices and trade sides, and short failure text.

## Today and after

Mock over the shipping screens, at 360 px. Rows: today, the design with answer A to question 1, the design with answer B. The switch, the wallet picture and the violet parts are not in the mock.

![Dark theme: today, design A, design B](images/brand-design-dark.png)

![Light theme: today, design A, design B](images/brand-design-light.png)

## Contrast decides where a hue may be a word

Ratio against the page, the card and the raised surface. Words need 4.5, a mark or an edge needs 3.

| Colour | Dark: page, card, raised | Light: page, card, raised | White label on it | Dark label on it |
|---|---|---|---|---|
| Pink #E6007A | 4.46, 4.07, 3.52 | 4.14, 4.52, 3.89 | 4.52 | 4.46 |
| Violet #6745D2 | 3.22, 2.94, 2.55 | 5.73, 6.25, 5.38 | 6.25 | 3.22 |
| Green for figures #00E676 | 12.07, 11.02, 9.54 | 1.53, 1.67, 1.44 | 1.67 | 12.07 |
| Success #0CA564 | 6.31, 5.76, 4.99 | 2.92, 3.19, 2.75 | 3.19 | 6.31 |
| Amber #FFA500 | 10.20, 9.31, 8.06 | 1.81, 1.97, 1.70 | 1.97 | 10.20 |
| Blue #148FE8 | 5.87, 5.36, 4.64 | 3.14, 3.43, 2.95 | 3.43 | 5.87 |
| Red #FF4D4D | 6.16, 5.62, 4.87 | 3.00, 3.27, 2.82 | 3.27 | 6.16 |

What follows from it:

- Pink is a fill, a ring or an edge, never a small word. The active page in the phone menu is pink on the raised surface today, at 3.92 with the hover pink, which fails.
- On the dark theme, white on the green and the red buttons fails today (3.19 and 3.48), and a dark label passes. On the light theme the buttons are darker: white passes there (5.06 and 7.83) and stays.
- On the light theme no palette green or red can be a word. The two darker shades in use today, #087F4C and #A41313, are not in the palette but pass. See question 3.

## Tokens

| Token | Dark | Light | Carries |
|---|---|---|---|
| `--accent` | #E6007A | #E6007A | The one primary button, the bar under the active page, the logo dot |
| `--focus` | rgba(230, 0, 122, 0.2) glow, with a 2 px line in the text colour | the same | Focus. The glow alone is under 3 to 1, so the line stays |
| `--structure` | #6745D2 | #6745D2 | Steps, progress, the selected key, the amount slider |
| `--success` | #0CA564 | #087F4C | Done, connected |
| `--attention` | #FFA500 | #FFA500 | Waiting, paused, a caution, the spinner |
| `--info` | #148FE8 | #148FE8 | Help, timing, the practice label |
| `--failure` | #FF4D4D | #A41313 | Failed, blocked, invalid |
| `--up`, `--down` | #00E676, #FF4D4D | #087F4C, #A41313 | Prices, sides and changes only. "Red means up" still swaps them |
| `--accent-2` | goes away | goes away | Links and hover use the text colour |

The buy button is filled with #0CA564 on the dark theme, not with the brighter green of the figures. Disabled controls keep their opacity, because #77777D as a word fails.

Washes are 0.12 of the hue on both themes. Lines are 0.45. Neither reaches 3 to 1 against the surface, so an edge, a wash or a dot never carries the meaning alone: a word or an icon says it. The spinner keeps a track in the text colour on the light theme. The hover of a filled button is the same fill with the focus glow, not a new pink.

Violet lines on the dark card are 2.94, just under 3. A violet part never stands alone: the step also has its number, and the selected key also has its label.

## What changes, by item

| Item | Today | Design |
|---|---|---|
| #389 shared | Pink spinner, attention dot and guide steps; grey information dot; pink links and icons; pink circle as the wallet picture | Amber spinner and dot; violet steps; blue information dot; the loading dot amber too; links as in question 2; icons and the wallet picture in the muted grey; the unread count amber with a dark number |
| #389 shared | Disconnect in red | In the text colour: leaving is not a failure |
| #390 Simple | "Needs attention" mark is pink; green and red buttons with white labels | Amber mark; buttons as in question 1. The reason a trade cannot go on is red when the input is wrong, and has an amber edge when an amount is below a limit |
| #391 Markets and Advanced | "Not ready to trade" in pink; pink amount slider; pink rings; Stop turns red under the mouse | Text colour with an amber edge; violet slider with its thumb in the text colour; the focus ring; Stop stays in the text colour. Candles and their fallback colours follow `--up` and `--down` |
| #392 Funds and transfers | Network fee short in red; pink information icon | Amber edge: below a limit; blue icon |
| #393 Wallet and keys | Cautions, weak password and selected key in pink or red | Text colour with an amber edge for the cautions and the weak password; violet edge for the selected key |
| #394 Home, History, Help, Legal, Demo | Pink practice label and links | Practice label in the text colour on a blue wash; links as in question 2 |

These stay as they are: the shade behind a dialog, and the filled segment of a switch when no other pink button is beside it.

A switch beside a primary button gets a raised surface and a text-coloured label instead of the pink fill, so that one filled pink button is left.

## Open questions

1. **Buy and sell.** The guidelines say green is never a button and one pink button per view.
   - A (recommended): a written exception. The buy and sell buttons and their switch stay green and red, as prices do, and on the dark theme their label turns dark so that it can be read. The word Buy or Sell stays on the button, so colour is never the only sign. Every trader reads the pair, and the colour is a second check on the side just before an order is sent.
   - B: both buttons pink. It follows the guidelines to the letter. Only the word then tells a buy from a sell.
2. **Links.** The guidelines keep pink off words, and the hover pink is not in the palette.
   - A (recommended): the text colour with an underline. It passes on every surface.
   - B: a written exception that keeps #EA268E and #9F005F for links.
3. **Green and red words on the light theme.**
   - A (recommended): a written exception for #087F4C and #A41313 on the light theme only.
   - B: prices in the text colour with an arrow, and no green or red words on the light theme.

4. **The button that removes a key.** The guidelines give red to failure and loss, and do not name a removal.
   - A (recommended): it stays red, because the key cannot be brought back without its backup.
   - B: an outlined button in the text colour.

## Order of work

#389 first, because the tokens come from it. Then #390 to #394 in any order. All five touch screens on the money list, so they are MONEY: failing test first, separate review. `src/lib/priceColors.test.ts` and `src/lib/colorClasses.test.ts` already hold the two rules a repaint can break: who reads a price colour, and that words on a tint stay readable. Each item takes its settled rows out of BRAND.md.
