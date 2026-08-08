# Cleaning up the previous UI files

There are **two** layers of "previous UI." Treat them very differently.

## A. `Polkadex-Orderbook-Frontend` (the old Next.js `hestia` app + `@polkadex/ux`)
- **KEEP, do not touch:** `packages/core` (`@orderbook/core`) and `@orderbook/format`.
  These are the data layer `polkadex-nova` depends on. Deleting/forking them breaks
  the "wired to real backend" guarantee. All your bug fixes (e.g. the deposit
  `asset` arg) live in the *calling* code, not here.
- **RETIRE (don't delete yet):** `apps/hestia` and the `@polkadex/ux` component
  kit are the old UI. Once `polkadex-nova` reaches feature parity, archive the old
  app (keep it on a branch / tag) rather than hard-deleting — you may still want it
  as a reference for edge cases (Thea bridge, LMP rewards, Google-Drive backup).
  Retire it only screen-by-screen as each Mitra Markets screen ships.

## B. Inside `polkadex-nova` (the rebrand target)
Apply the rebrand (see `REBRAND.md`), then reconcile pages to the simpler Mitra Markets
information architecture. Recommended dispositions:

**Keep & restyle**
- `ui/index.tsx` — component kit. Tokens already drive it; flatten the gradient
  Button (see `REBRAND.md`). Keep.
- `components/layout/AppShell.tsx`, `Header.tsx` — keep; update nav to
  **Home · Markets · Trade · Activity** + "Add money" + account menu.
- `features/connect/ConnectWallet.tsx` — keep the one-tap logic; restyle to the new
  modal. (It already demotes seed/file import to Advanced — good.)
- `pages/Trade.tsx` — keep as the **Pro** terminal; add the **Simple** buy/sell view
  in front of it (same `useCreateOrder`).
- `pages/Markets.tsx` — keep.

**Rename / repurpose**
- `pages/Deposit.tsx` → **"Add money"** (asset + amount + QR receive). Fix the
  `asset` arg bug here.
- `pages/Swap.tsx` → **"Get PDEX"** (wire Hyperbridge).
- `pages/Landing.tsx` → split: marketing hero for logged-out, **Home** (balance +
  holdings) for logged-in.

**Merge away (remove from top-level nav; fold their content in)**
- `pages/Balances.tsx` → folded into **Home** ("What you own").
- `pages/History.tsx` → becomes **Activity** (plain-language, grouped by day).
- `pages/Transfer.tsx` → the funding↔trading transfer should be **automatic**
  (the whole point of the one-account model). Remove it from the user-facing path;
  keep the logic available under Add money → Advanced only if needed.
- `pages/Bridge.tsx`, `pages/Rewards.tsx` → keep as secondary routes, not top-level
  nav, until they're first-class flows.

**Delete only after parity**
- The corresponding routes in `App.tsx` for anything you merged away. Don't delete
  a page until its content has a confirmed home in the new IA — delete the route +
  file together so you don't leave dead `href`s (a specific complaint in the
  original feedback).

## Guardrails
- Never delete `@orderbook/core` / `@orderbook/format` or anything under
  `packages/`.
- Audit for `href="/"` / dead links as you go — the feedback flagged these; the new
  nav should only point at real routes.
- Do the rebrand (tokens + logo + fonts) **first** as one PR, then the IA
  consolidation screen-by-screen — smaller, reviewable changes beat a big-bang
  rewrite.
