# Polkadex Orderbook: product

What we are building, for whom, and the rules every screen is judged by. Written
2026-10-29 from the CEO's objectives of the same day. The UX detail is in
`UX.md`, the data design in `ARCHITECTURE.md`, the order of work in `ROADMAP.md`.

The product name, the chain name and every user-facing word below live in one
place each (`REBRANDING.md`). Where this document says "Polkadex Orderbook" or
"PDEX", the code says `BRAND.name` and `CHAIN.nativeSymbol`.

---

## 1. The three objectives

**O1. No central database for trade history.** Trades are settled and recorded
on the Polkadex chain (decision D1). Anything the app shows about the past (trades, orders,
deposits, withdrawals) is read from the chain through an indexer, which is a
cache that anyone can rebuild from the chain, never a source of truth we must
keep alive. The browser keeps its own copy of what it has already read. No
server of ours holds a record that exists nowhere else.

**O2. As easy as Binance, in words a fifth grader can read.** A person who has
never used a crypto product, and who is ten years old, can buy, sell, add funds
and send funds to their wallet without help. Every button, sentence, screen
change and flow is judged against Binance's easiest path for the same task, and
must be at least as easy. DEXes have been hard because they show the machinery.
We hide the machinery.

**O3. An advanced view for seasoned traders.** One toggle away, remembered:
a full terminal with chart, order book, recent trades, a fast order form and
every order type the venue supports, built so a professional can trade quickly
with the keyboard and without confirmations they have switched off.

A fourth rule runs under all three: **everything can be rebranded with little
effort.** Names, colours, logo, chain name, token symbol and the plain-language
words for each concept are each set in one file.

---

## 2. Who it is for

| Person | What they want | Where they live in the app |
|---|---|---|
| **New buyer** (the design target) | Buy some PDEX or BTC with the USDT they have, see what they own, take it out again | Simple view, Home, Funds |
| **Casual trader** | Buy low and sell high a few times a week, set a price and walk away | Simple view with "Set my price", History |
| **Seasoned trader** | Fast limit orders, depth, cancel all, keyboard | Advanced view |
| **Market maker** | API trading | The venue's API directly, not this app |

Design for the first row and let the third row switch views. Never design the
first row's screen by removing things from the third row's screen.

**Two things make the first row harder here than on Binance, and no screen can
hide them** (structural, scored "worse" in section 5): the buyer needs a wallet
app, and the buyer's USDT must be on the Polkadex chain or arrive from another
network. The plan meets both head on: a "Get a wallet" sheet when no wallet is
found, and "Add from another network" moved forward to Phase B.

---

## 3. Principles

Each principle has a test a reviewer can run on a screen or a recorded session.
P1 to P9 come from the Mitrio UX v2 brief (archived) and still hold; P10 to P12
are new with these objectives.

**P1. One balance.** One number per asset: what you hold on the exchange. Money
in your wallet shows as a second line with an "Add" button. Money in open orders
is a sub-line, not a second account.
*Test:* no screen outside Settings > This device shows the words trading
account, funding account, proxy, main account or session.

**P2. Your wallet asks only when money moves.** A wallet confirmation is asked
for when funds come in, when funds go out, when a new device is set up, or when
a device's limits change. Placing an order, cancelling, signing in and receiving
a withdrawal never open the wallet.
*Test:* connect, add funds, 5 orders, 2 cancels, 1 withdrawal, wait for it to
arrive: the wallet opens 2 times (3 on a first visit, if setup is not batched
with the first deposit).

**P3. Say when, not why.** Waiting is shown as time and result ("Arriving in
about 7 minutes"). The reason is one tap away, in plain words.
*Test:* no in-progress state shows a block number, snapshot, lane or nonce.

**P4. Spend first.** In Simple, Buy asks how much you want to spend. Sell asks
how much you want to sell. The app works out the quantity and protects the price.
*Test:* typing 100 USDT never spends more than 100 USDT. The fee comes out of
what you receive (the venue charges each side in the asset it receives), and the
review says so.

**P5. Honest numbers.** Every figure is a value, "not known yet", or "none".
Never a zero, dash or blank standing in for "we could not read it".
*Test:* stop the gateway; nothing renders as 0.

**P6. Nothing stuck in silence.** Every action that leaves the screen has a
status item in History and, while it runs, a tracker on the screen that started
it. Every failure says what to do next.
*Test:* refresh the page at any step of any flow; the item is still there with a
current status.

**P7. A way out that does not need us.** If the venue is closed on chain, you can
take out your last recorded balance from the network (the venue's exit proofs,
already in `src/venue/exit.ts`).
*Test:* on a halted testnet, a user reaches "funds in my wallet" with our
gateway switched off.

**P8. Calm by default, more on request.** Simple is the default. Advanced is one
toggle away and remembered. Nothing advanced is in Simple's path, and nothing is
hidden from someone who goes looking.
*Test:* Simple's trade screen shows at most one chart, one amount field, one main
button and one link to Advanced above the fold at 1280x720 and 390x844.

**P9. Never promise what the system does not guarantee.** No "your funds are
safe", "instant", "free" or "guaranteed" unless the venue makes it true in that
state, with the pointer recorded in the copy deck.
*Test:* the banned-phrase guard passes.

**P10. Grade 5 reading level.** Every sentence the Simple view shows is at most
15 words, uses short words (coin tickers and numbers aside), avoids the words on
the plain-language list (`UX.md` section 6), and reads at grade 5 or below.
Readability formulas are noisy on ten-word sentences full of tickers, so the
check caps words and syllables rather than trusting one score. Advanced may use
standard trading words (limit, order book, maker), each with a plain tooltip.
*Test:* the copy checks in the test suite pass for every Simple string.

**P11. Binance parity or better.** For every task in the parity matrix (section
5), our path takes no more steps, no more decisions and no more screens than
Binance's easiest path. Where a step is structural (a wallet confirmation that a
custodial exchange does not need), we say so and keep it to the minimum.
*Test:* the matrix is scored before each release; any "worse" row needs the
CEO's sign-off.

**P12. One source per word, colour and name.** No product name, chain name, token
symbol, colour or plain-language term is typed in a component. Components read
`brand.ts`, the tokens in `index.css`, and the copy deck.
*Test:* the brand, artwork and copy guards pass.

---

## 4. What "a fifth grader can trade" means, concretely

The standard is the reader, not the topic. A fifth grader can understand "You
pay 100 USDT. You get about 12.3 PDEX." They cannot understand "Market order,
filled at the best available price, slippage 1%."

1. **Short words and short sentences.** At most 15 words. One idea per sentence.
2. **Say what happens, not what it is called.** "Buy now at the best price" not
   "Market order". "Buy when the price drops to 0.30" not "Limit order".
3. **Numbers the reader can check.** Every estimate names both sides: "You pay
   100 USDT. You get about 12.3 PDEX."
4. **One choice per screen.** A screen asks one question. The amount screen asks
   for an amount. The review screen asks "Buy?". Nothing else competes.
5. **Big obvious buttons that say the action.** "Buy PDEX", never "Submit",
   "Confirm" or "OK".
6. **Show the result.** Every action ends on a result screen that says what
   happened in one sentence and shows the new balance.
7. **Undo or a way back on every screen.** Back always returns to where you were.
8. **No surprises in money.** The amount on the button is the most that can be
   spent. Fees are shown before the button, not after.

---

## 5. Binance parity matrix

"Binance" means binance.com and the Binance app, Lite and Pro modes, as of
October 2026. "Ours" is the target, with the phase from `ROADMAP.md`. Rows where
the difference is structural say what replaces it.

### 5.1 Discover

| Task | Binance (easiest path) | Ours (target) | Phase |
|---|---|---|---|
| Start | Download the app, sign up with email | Install a wallet app and create an account in it. **Worse, structural.** A "Get a wallet" sheet names two wallets and walks through it | B |
| See prices without an account | Markets list, no login | Same: Home and Markets need no wallet | A |
| Find a coin | Search box, favourites star, sort by price, change, volume | Same, plus "Top gainers" and "Top losers" chips | B |
| Coin page | Price, change, chart with ranges, Buy and Sell | Same, Simple view of the market | A |
| Price alert | Bell icon, price or % move, pushed to the phone | Browser notifications, which only fire while a tab is open. **Worse** until a push service exists | C |

### 5.2 Buy and sell (Simple)

| Task | Binance Lite / Convert | Ours (target) | Phase |
|---|---|---|---|
| Buy with a stablecoin | Enter amount, preview, confirm (three screens) | Amount, review, result (three screens, same as Convert) | A |
| Quick amounts | 25 / 50 / 75 / 100% | Same chips, plus "Max" | A |
| Price shown before buying | Preview with a quote | Live "You get about", price guard line, fee line | A |
| Receipt | Order completed screen | Result screen: what you got, what you paid, new balance | A |
| Buy at my price | Convert Limit | "Set my price" option in Simple | B |
| Convert any coin to any coin | Convert, never fills in part | Routed through the USDT market (two orders shown as one). Can fill in part when the price moves; the result says so. **Slightly worse** | C |
| Buy with a card | Card, P2P, third parties | Not offered by the venue; a partner on-ramp is a CEO decision | D |

### 5.3 Funds

| Task | Binance | Ours (target) | Phase |
|---|---|---|---|
| See what I own | Assets page, total value | Funds page, one balance per asset, total in USD | B |
| Get USDT onto the exchange | Deposit from anywhere, or buy with a card | The USDT must be on the Polkadex chain in your wallet, or come from another network. **Worse, structural** | B |
| Add funds | Deposit: pick coin, copy address or scan QR | "Add funds": pick coin, amount, confirm in wallet. No addresses to copy (the funds come from your own wallet) | B |
| Add from another network | Deposit, pick network | "Add from another network" (Hyperbridge), credited on arrival | B |
| Withdraw | Withdraw: address, network, amount, 2FA | "Send to wallet": amount, confirm in wallet, goes to your own wallet only | B |
| Track a transfer | History with status | Tracker with time left, plus History | B |
| Export history | CSV export | CSV of trades and transfers from the indexer | B |

### 5.4 Advanced (Pro)

| Task | Binance Pro (spot) | Ours (target) | Phase |
|---|---|---|---|
| Layout | Chart, book, trades, form, orders tabs | Same | C |
| Order types | Limit, market, stop-limit, OCO | Limit, market, time in force, maker only, expiry. Stop-limit and OCO need venue support (ask V4) | C |
| See fees before trading | Fee rate on the form | Maker and taker rates from the market, and the fee in the review | C |
| Size by percent | Slider 0 to 100% | Slider and 25 / 50 / 75 / 100 chips | C |
| Book precision | Group by 0.01 / 0.1 / 1 | Same, from the market's tick | C |
| Click the book to fill price | Yes | Yes | C |
| Buy and sell forms side by side | Yes | Yes on wide screens, tabs on narrow | C |
| Open orders, order history, trade history, funds | Tabs under the chart | Same, with cancel all for this market or every market | C |
| Keyboard | Limited | B, S, Esc, Enter, and arrow keys in the book | C |
| Skip confirmations | Setting | "Place orders without review" setting, off by default | C |

### 5.5 Account and help

| Task | Binance | Ours (target) | Phase |
|---|---|---|---|
| Sign up | Email, KYC | Connect a wallet. No email, no KYC (structural) | A |
| Security | 2FA, device list | This device: limits, remove a device (one wallet confirmation) | B |
| Theme, colours | Dark, light, red-up option | Same | done |
| Language | Many | English first; every string in the copy deck so others can follow | B |
| Help | Help centre, chat | In-app help written in the same plain words; chat is a CEO decision | B |

---

## 6. Decisions for the CEO

| # | Decision | Recommendation |
|---|---|---|
| D1 | How trades reach the chain | **Decided 2026-10-29.** Each snapshot publishes its trades and order outcomes in the public archive, and the validators sign a fingerprint of that file with the snapshot, as they do the balances. The indexer reads the file and checks it against the chain; no replay. Trades inside blocks were rejected: a full block every 12 seconds at the target rate. `ARCHITECTURE.md` section 3 |
| D2 | Words for deposit and withdraw | "Add funds" and "Send to wallet" (set in the copy deck, easy to change) |
| D3 | Bottom tabs on mobile | Home, Markets, Trade, Funds, with History inside Funds |
| D4 | Default price guard for Simple | 1%, changeable in Advanced settings |
| D5 | Card on-ramp | Not in scope until a partner is chosen |
| D6 | Fiat value display | Show "about $" values from the datafeed's reference prices, labelled as estimates |
| D7 | Limits on each device's trading key | Keep them (the venue answered how they work): each device trades only USDT markets, up to 1,000 USDT an order and 5,000 USDT a rolling day, for 90 days, renewed with the next deposit. A stolen device can trade within those limits but can never send funds out. `UX.md` section 3.6 |
| D8 | Who pays first-time setup | The treasury, through sponsored registration (the venue's answer A2). Gate: a minimum balance in the wallet, set by governance; the sponsor endpoint has a per-IP limit and a daily cap and holds only a small float, so the worst case of farming pauses free sign-up. Fallback: the user pays in one confirmation, which needs some PDEX in the wallet. `UX.md` section 3.1 |
