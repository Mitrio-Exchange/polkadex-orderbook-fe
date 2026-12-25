# Polkadex / Mitra Markets — UX Restructuring Project Context

Design mockups (HTML Design Components) for the Polkadex order-book DEX UX restructuring.
Deliverables in this project:
- `Polkadex Orderbook.dc.html` — consumer app, Polkadex pink brand (`#e6007a`)
- `Mitra Markets App.dc.html` — consumer app, Mitra Markets electric-blue rebrand (`#2D6BFF`)
- `Mitra Markets Trade.dc.html` — pro trading terminal, Mitra Markets blue

The reference codebases are mounted under `mainnet/` (read-only): `Polkadex-Orderbook-Frontend`
(the `hestia` Next.js app + `@orderbook/core` data layer + `@polkadex/ux` kit), `orderbook`
(Rust backend), `polkadex-node` (Substrate node). Read the real source for data shapes and
flows — don't invent them.

## Ease-of-use UX principles (carry these into every screen)
- **One account, one balance.** Hide the funding-account vs. trading-account split. On connect,
  the trading (proxy) key is auto-created; show a single tradable balance. The funding→trading
  hop is automatic and invisible.
- **Plain language.** Activity reads "Bought 200 PDEX", grouped by day — not raw order records.
- **No dead links.** Nav points only at real routes; audit for `href="/"` / placeholder links.
- **Simple + Pro.** One data layer, two views: a Simple buy/sell (amount-only, market order)
  in front of the full Pro terminal — same `useCreateOrder`.
- Bias to minimalism; no filler stats/sections. Functional trading colors (`--up`/`--down`
  green/red, green-up/red-up toggle) are a convention — never recolor them with the brand accent.

## Architecture: NO Thea, NO XCM, NO parachains
Polkadex is now a **Hyperbridge-connected solochain**, not a Polkadot parachain.
- Node runtime (`polkadex-node`) uses **ISMP + `pallet-hyperbridge` + `ismp-grandpa`**;
  `pallet-xcm` / `cumulus parachain-system` / `ismp_parachain` are commented out. Polkadot relay
  is reached via a GRANDPA consensus client; Ethereum via Hyperbridge.
- `@polkadex/thea`, the Thea relayer (`orderbook/aggregators/thea`), and the `/thea` route are
  **retired**. `TheaHistory` is a "Coming Soon" stub awaiting `HyperbridgeHistory`.
- **Never** put XCM, Thea, "parachain", Asset Hub, or parachain-native tokens
  (ASTR/Moonbeam, GLMR, IBTC/Interlay, KSM, ACA/Acala, BNC/Bifrost, PHA, vDOT, UNQ) in the UI.

## Bridging = Hyperbridge only
All token movement is via **Hyperbridge** (`apps/hestia/src/components/bridge/`,
`lib/hyperbridge/`, `config/bridge.ts`).
- **Hyperbridge spans BOTH ecosystems — not EVM-only.** Via hyperfungible tokens (HFT), tokens
  move across all Hyperbridge-supported chains: the EVM side (Ethereum + L2s) AND the Polkadot
  ecosystem. The UI must NOT assume EVM-only. (This is Hyperbridge/ISMP messaging — NOT XCM.)
- **Allow any Hyperbridge-supported chain as a source.** The current testnet `config/bridge.ts`
  wires a single route (Sepolia ↔ Polkadex) with HFT addresses, but that's just what's configured
  today, not a limit on the model. Direction flips with a swap button (deposit = X→Polkadex,
  withdraw = Polkadex→X). Show a source-chain selector, not a hardcoded "Ethereum".
- **Bridgeable tokens:** the HFT set — WETH (display as **ETH** to users), USDC, USDT, WBTC, LINK,
  UNI, AAVE, wstETH, **plus DOT** and other Polkadot-ecosystem assets. DOT is valid (bridged via
  Hyperbridge, NOT XCM) — keep it in pairs/holdings.
- **Two wallet roles, don't conflate them:**
  - Funding source = a wallet on the chosen source chain: an EVM wallet (MetaMask / Coinbase /
    WalletConnect via Web3Modal+wagmi) for EVM sources, or a Polkadot.js-family extension for
    Polkadot-ecosystem sources.
  - Your **Polkadex account** (sign-in + default bridge destination) is always a Polkadot.js-family
    extension (Talisman/SubWallet/Polkadot.js).
- **Auto-swap for gas:** if the destination Polkadex balance is < **1.5 PDEX**, a small slice of
  the bridged amount auto-swaps to PDEX so the user can sign/trade — no separate gas token. Surface
  this as a reassurance, not a chore. (`THEA_AUTOSWAP = 1.5`.)
- Fees = **source fee + destination fee** (no relayer fee; the prototypes still show an old 0.12%). Settlement copy: funds "reflect
  in your Funding wallet in **2–3 mins**". Bridge has a maintenance state.
- Branding string: "Cross-chain bridge powered by Hyperbridge".

## Open product decisions (confirm with user before assuming)
- **Testnet vs mainnet labeling:** config is Sepolia/Polkadex *testnet*. Mockups may show generic
  "Ethereum"/"Polkadex"; confirm whether to surface testnet naming.
