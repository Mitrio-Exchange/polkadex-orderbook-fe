# Polkadex brand in this app

The Polkadex brand guidelines, copied unchanged from issue #271, then where this app stands against them. The guidelines apply to every user-facing change. If this copy and the media kit differ, the media kit wins.

## Polkadex brand guidelines (latest, 2026-12-12)

Source of truth for colour values: the public media kit, https://polkadex.ee/mediaKit (CEO, 2026-12-12). The interactive explorer reference is https://explorer.polkadex.ee/brand.

### Palette (media kit values)

| Name | Value | Notes |
|---|---|---|
| Primary (pink) | #E6007A | Glow and focus ring: rgba(230, 0, 122, 0.2) |
| Violet | #6745D2 | |
| Green (figures) | #00E676 | Positive figures and growth |
| Success (states) | #0CA564 | The explorer keeps its own state green, #14F195 |
| Warning (amber) | #FFA500 | |
| Info (blue) | #148FE8 | |
| Failure (red) | #FF4D4D | The media kit has no error colour; this is the agreed value |
| Disabled | #77777D | |

### Six colour roles (every Polkadex app)

Six hues, each with one meaning. Use each one wherever its meaning is present and nowhere else.

| Hue | Means | Typical use | Never |
|---|---|---|---|
| Pink | Act: the one primary action, brand emphasis | Primary button fill, active navigation, focus ring | A second filled button; error; card fill |
| Violet | Structure: steps, "you are here", sections, secondary actions | Step markers, 2 px edges, tile tint, progress fill, chart series | Raw violet as text; any state meaning |
| Green | Good: done on chain, connected, in sync | State chip, done marker, positive figures | Any button or link; decoration |
| Amber | Attention: waiting, pending, below a limit, a caution | Chip, panel edge and wash, spinner | Failures; buttons |
| Blue | Guidance: how-to, timing notes, help, info | Info panel, info chip, guide icon | Actions; raw blue as text on its tint |
| Red | Failure or loss: failed, blocked, invalid input | Alert panel, invalid field border | Calm exits; cautions |

- One primary (pink) call to action per view. Greens are for positive states, never for primary actions. Keep each colour for its meaning; do not repaint a positive action red.
- In every app, violet and disabled grey are never text, and blue is text only on a plain surface.
- Explorer only: on its dark surfaces, text in a hue uses a lighter text token, not the raw value: pink #FF5CAD (18 px and up, or glyphs), violet #A48FE4, blue #4FABEE. Polkapool uses no tinted text tokens.
- Tints for chips and tiles are alphas of the six values only (explorer values: violet 0.18, green 0.12, amber 0.12, blue 0.16, red 0.12; lines 0.35 to 0.55; panel washes 0.06 to 0.08). No new hue. Charts use the six hues as series colours.
- Gradient: the pink-to-violet gradient (linear-gradient(47.94deg, #E6007A 0%, #6745D2 98.88%)) stays on the website and the explorer. Polkapool and the Orderbook use no brand gradient (CEO, 2026-12-12): flat pink for the primary action, the other hues by role.

### Logo

- Use the logo pack from the media kit. Light-background variant on light surfaces, dark-background variant on dark surfaces.
- Clear space equal to the height of the mark on all four sides. Minimum size 32 px on screen.
- Do not recolour, skew, stretch, add a shadow, animate it without need, or place it over imagery without enough contrast.

### Voice

- Direct: lead with the verb. "Connect your wallet", not "Authentication is available via wallet connection".
- Honest: name limitations plainly.
- Concrete: show the number, not the adjective.

### Do not

- Add colours outside this palette. Extend by adjusting alpha on existing values.
- Use the primary pink as a body-text colour.
- Recolour the logo for a one-off use.

## Token map

The variables in `src/index.css` that carry each role today. "None" means no token exists for the role; the last column says what the app uses instead.

| Role | Token today (dark; light) | Matches the palette | What the app does today |
|---|---|---|---|
| Pink | `--accent` #E6007A in both; `--accent-2` #EA268E; #9F005F for hover and link text; `--on-accent` #FFFFFF for labels on the fill | `--accent` yes, `--accent-2` no | Primary buttons, active navigation, and also links, icons and cautions |
| Violet | none | - | Tour steps use `--accent` |
| Green | `--success` and `--up`, both #0CA564; #087F4C | dark value yes, as Success; light value no; Green (figures) #00E676 has no token | `--success` for good states; `--up` for rising prices, buys and the buy button |
| Amber | none | - | Cautions use `--accent-2` or `--failure`; the spinner uses `--accent` |
| Blue | none | - | Information uses `--accent-2` or `--muted` |
| Red | `--failure` and `--down`, both #EB5757; #A41313 | no (#FF4D4D) | `--failure` for failures and removals; `--down` for falling prices, sells and the sell button |
| Disabled | none | - | Opacity 0.4 to 0.6 |

The red-up setting (`data-updown="redup"`) swaps `--up` and `--down`, so it changes prices, sides, and the buy and sell buttons. Failure text, success marks, notice dots and the removal button read `--success` and `--failure`, which nothing swaps (#388). `src/lib/priceColors.test.ts` lists every place that may read a price colour.

The neutral tokens (`--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--muted`) are the levels of the original Polkadex app. The guidelines name no neutral colours, so they are not listed as differences.

`src/index.css` lines 1 to 31 record why the hover pink and the darker light-theme values were chosen: contrast on each surface. Any change has to keep that contrast.

## Open differences

The design that answers them is in [BRAND_DESIGN.md](BRAND_DESIGN.md).

As read on 2026-12-23 at 20e3e1bd. Token names follow #388. Nothing here is fixed or decided. Line numbers drift; search for the class when they do. "Unclear" marks a use the guidelines do not settle.

**Gradient:** the app uses no gradient today, in `src/`, `tailwind.config.ts` or `index.html`.

**Not listed because they agree:** the primary button fill, the logo's pink dot, the pink border on focus and hover, the done mark after connecting a wallet, and error text in `--failure` (its role is right; its value is in the first table).

### Colour values

The colour literals in `src/` are in two files. Neutral values are left out.

| File | Line | Value and use | What the guidelines say |
|---|---|---|---|
| `src/index.css` | 102, 146 | #EB5757, `--down` (dark) and `--up` when red means up | Failure is #FF4D4D |
| `src/index.css` | 101, 147 | #0CA564, `--up` (dark) and `--down` when red means up | Right as Success; positive figures are #00E676 |
| `src/index.css` | 106 | #EA268E, `--accent-2` (dark), hover and link text | Not a palette value |
| `src/index.css` | 123, 151 | #087F4C, `--up` (light) and `--down` when red means up | Not a palette value |
| `src/index.css` | 124, 150 | #A41313, `--down` (light) and `--up` when red means up | Not a palette value |
| `src/index.css` | 127 | #9F005F, `--accent-2` (light), hover and link text | Not a palette value |
| `src/lib/chart/theme.ts` | 24 | #EB5757, chart fallback for `--down` | Failure is #FF4D4D |
| `src/lib/chart/theme.ts` | 23 | #0CA564, chart fallback for `--up` | Right as Success; positive figures are #00E676 |

### Shared tokens and components

| File | Line | Current colour and use | What the guidelines say |
|---|---|---|---|
| `src/index.css` | 194 | Spinner: `--accent` | Waiting is amber, and the guidelines name the spinner |
| `src/components/common/ConnectionBanner.tsx` | 43 | Lost connection banner: `--failure` tint 0.15, line 0.30 | Role is right. Tint and line strengths differ (0.12; 0.35 to 0.55) |
| `src/components/common/HelpLink.tsx` | 25 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/common/NotificationsPanel.tsx` | 207 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/layout/Maintenance.tsx` | 38 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/common/NotificationsPanel.tsx` | 78 | Unread count: filled `--accent` | Pink is for the primary action and brand emphasis: unclear |
| `src/components/common/NotificationsPanel.tsx` | 161 | Notice dot, attention: `--accent` | Attention is amber |
| `src/components/common/NotificationsPanel.tsx` | 162, 163 | Notice dots, loading and information: grey | Waiting is amber, information is blue |
| `src/components/layout/Header.tsx` | 91 | Wallet avatar: filled `--accent` circle | Pink is not decoration |
| `src/components/layout/Header.tsx` | 147 | Disconnect in the wallet menu: `--failure` text | Red is never for calm exits |
| `src/components/layout/AppShell.tsx` | 36 | Active navigation: `--accent-2` text | Role is right. The hover pink is not a palette value |
| `src/components/layout/AppShell.tsx` | 49 | Shade behind a dialog: black at 0.6 | The guidelines name no neutral colours: unclear |
| `src/ui/Sheet.tsx` | 32 | Shade behind a dialog: black at 0.6 | The guidelines name no neutral colours: unclear |
| `src/ui/index.tsx` | 105 | Shade behind a dialog: black at 0.6 | The guidelines name no neutral colours: unclear |
| `src/components/onboarding/TourCard.tsx` | 100 | Tour progress: done steps in `--accent` | Steps and progress are violet |
| `src/ui/index.tsx` | 38 | Primary button: `--accent`, hover `--accent-2` | Fill is right. The hover pink is not a palette value |
| `src/ui/index.tsx` | 42 | Danger button: white on `--failure` | Red is for failure or loss. Unclear whether a destructive action counts |
| `src/ui/index.tsx` | 43, 44 | Buy button: white on `--up`; Sell button: white on `--down` | Green is never a button |
| `src/ui/index.tsx` | 238 | Selected segment of a switch: filled `--accent` | Pink is active navigation, but a filled segment sits beside a filled primary button: unclear |
| `src/lib/trading/tickerDisplay.ts` | 161 | Price movement or trade side: `--up` and `--down` text | Positive figures are #00E676 and `--up` is the success value; red is for failure or loss, so its use for a sell or a falling price is unclear |

### Simple trade

| File | Line | Current colour and use | What the guidelines say |
|---|---|---|---|
| `src/features/simpleTrade/CancelRecovery.tsx` | 135 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/DeviceTradeHelp.tsx` | 7 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/FollowedOrderPanel.tsx` | 68 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/OrderReferenceFile.tsx` | 88 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/ResultBalances.tsx` | 29 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/SetPriceTrade.tsx` | 92, 151 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/SimpleTrade.tsx` | 507 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/WaitingTrades.tsx` | 34, 57, 59, 114, 116, 122, 125, 134, 137, 138 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/WalletDraftFile.tsx` | 59 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/simpleTrade/SimpleTrade.tsx` | 250 | Price movement or trade side: `--up` and `--down` text | Positive figures are #00E676 and `--up` is the success value; red is for failure or loss, so its use for a sell or a falling price is unclear |
| `src/features/simpleTrade/SimpleTrade.tsx` | 287 | Buy and sell switch: filled green and red | Green is never a button; red is for failure or loss |
| `src/features/simpleTrade/SimpleTrade.tsx` | 316 | Focus or active ring: `--accent-2` | The focus ring is rgba(230, 0, 122, 0.2) |
| `src/features/simpleTrade/SimpleTrade.tsx` | 350 | Reason the trade cannot go on: `--failure` text | Invalid input is red; below a limit is amber: unclear |
| `src/features/simpleTrade/SimpleTrade.tsx` | 380, 484 | Buy and sell buttons: green and red | Green is never a button; red is for failure or loss; one pink primary action per view |
| `src/features/simpleTrade/SimpleTrade.tsx` | 530 | Result mark, needs attention: pink tint | Attention is amber |
| `src/features/simpleTrade/SimpleTrade.tsx` | 530 | Result mark, good and bad: `--success` and `--failure` tints at 0.15 | Role is right. The tint strength differs (0.12) |

### Markets and Advanced

| File | Line | Current colour and use | What the guidelines say |
|---|---|---|---|
| `src/lib/chart/theme.ts` | 23, 24 | Candles: `--up` and `--down` | Charts use the six hues as series colours; a falling candle in red is unclear |
| `src/components/trading/OrderSizingControls.tsx` | 62, 68 | Focus or active ring: `--accent-2` | The focus ring is rgba(230, 0, 122, 0.2) |
| `src/components/trading/OrderbookSide.tsx` | 69 | Focus or active ring: `--accent-2` | The focus ring is rgba(230, 0, 122, 0.2) |
| `src/pages/Swap.tsx` | 43 | Focus or active ring: `--accent-2` | The focus ring is rgba(230, 0, 122, 0.2) |
| `src/pages/Trade.tsx` | 369, 436, 553 | Focus or active ring: `--accent-2` | The focus ring is rgba(230, 0, 122, 0.2) |
| `src/components/trading/OrderSizingControls.tsx` | 68 | Amount slider: `--accent` | Pink is for the one primary action; progress fill is violet: unclear |
| `src/components/trading/OrderbookSide.tsx` | 46 | Price movement or trade side: `--up` and `--down` text | Positive figures are #00E676 and `--up` is the success value; red is for failure or loss, so its use for a sell or a falling price is unclear |
| `src/pages/Markets.tsx` | 197, 199 | Price movement or trade side: `--up` and `--down` text | Positive figures are #00E676 and `--up` is the success value; red is for failure or loss, so its use for a sell or a falling price is unclear |
| `src/pages/Trade.tsx` | 481, 897 | Price movement or trade side: `--up` and `--down` text | Positive figures are #00E676 and `--up` is the success value; red is for failure or loss, so its use for a sell or a falling price is unclear |
| `src/components/trading/MarketFinder.tsx` | 26, 37 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/trading/OrderReadinessStatus.tsx` | 8 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/trading/OrderRecovery.tsx` | 94 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Markets.tsx` | 114, 172, 183 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Swap.tsx` | 54, 55 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Trade.tsx` | 206 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/trading/OrderReadinessStatus.tsx` | 7 | Not ready to trade: `--accent-2` text | Attention is amber; the hover pink is not a palette value |
| `src/components/trading/CancelOrderButton.tsx` | 74 | Stop link, hover: `--failure` | Red is for failure or loss: unclear for a stop |
| `src/pages/Trade.tsx` | 748 | Buy and sell buttons: green and red | Green is never a button; red is for failure or loss; one pink primary action per view |
| `src/pages/Markets.tsx` | 175 | Icon: `--accent-2` | Pink is not decoration; the hover pink is not a palette value |

### Funds and transfers

| File | Line | Current colour and use | What the guidelines say |
|---|---|---|---|
| `src/components/wallet/DepositRecovery.tsx` | 31, 82 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/wallet/RestoredFundingTracker.tsx` | 24 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/wallet/TransferForm.tsx` | 472, 485, 508, 521 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/wallet/TransferRecordLink.tsx` | 8 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/wallet/TransferResult.tsx` | 92, 95 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Bridge.tsx` | 322 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Deposit.tsx` | 98 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/ExitRecovery.tsx` | 166 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Faucet.tsx` | 376, 387, 392 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/NetworkRecord.tsx` | 69 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Wallet.tsx` | 30, 35, 119, 127 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/components/wallet/TransferForm.tsx` | 504 | Information icon: `--accent-2` | Guidance is blue |
| `src/components/bridge/BridgeFees.tsx` | 102 | Network fee short: `--failure` text | Below a limit is amber |
| `src/pages/Deposit.tsx` | 48, 59, 72 | Icon: `--accent-2` | Pink is not decoration; the hover pink is not a palette value |

### Wallet connection and device keys

| File | Line | Current colour and use | What the guidelines say |
|---|---|---|---|
| `src/components/account/DevicePermissions.tsx` | 23, 31 | Caution text (no limits set, access expired): `--accent-2` | A caution is amber; the hover pink is not a palette value |
| `src/features/connect/ConnectWallet.tsx` | 289, 337, 461 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/connect/DeviceSetup.tsx` | 156 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/connect/WalletMarketLink.tsx` | 19 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/features/connect/ConnectWallet.tsx` | 323, 445 | Icon: `--accent-2` | Pink is not decoration; the hover pink is not a palette value |
| `src/pages/TradingAccounts.tsx` | 230 | Icon: `--accent-2` | Pink is not decoration; the hover pink is not a palette value |
| `src/features/connect/ConnectWallet.tsx` | 388 | Wallet avatar: filled `--accent` circle | Pink is not decoration |
| `src/pages/TradingAccounts.tsx` | 239 | Selected key label: pink outline and text | "You are here" is violet (never as text) |
| `src/pages/TradingAccounts.tsx` | 378 | Weak password notice: `--failure` text | A caution is amber; invalid input is red: unclear |
| `src/pages/TradingAccounts.tsx` | 670 | Confirm removal: danger button | Red is for failure or loss. Unclear whether a destructive action counts |

### Home, History, Help, Legal and Demo

| File | Line | Current colour and use | What the guidelines say |
|---|---|---|---|
| `src/pages/Help.tsx` | 59, 66, 74, 84, 88 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/History.tsx` | 178 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Home.tsx` | 21 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Legal.tsx` | 93, 99, 103 | Pink text on a link or text button (`--accent-2`) | The hover pink is not a palette value, and pink is for the one primary action, not for text |
| `src/pages/Demo.tsx` | 113 | Practice label: pink tint and text | Information is blue; pink is not a state |
| `src/pages/History.tsx` | 325, 411, 526 | Price movement or trade side: `--up` and `--down` text | Positive figures are #00E676 and `--up` is the success value; red is for failure or loss, so its use for a sell or a falling price is unclear |
