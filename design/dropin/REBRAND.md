# Mitra Markets rebrand — drop-in guide

Rebrands `polkadex-nova` from the Polkadex purple/Inter look to **Mitra Markets**:
a single flat **electric-blue** accent (`#2D6BFF`), no gradients, and an
**IBM Plex Sans / IBM Plex Mono** type system.

**Principle:** the *functional* color layer (dark surfaces, `--up`/`--down`
P&L greens/reds, the green-up/red-up toggle) is a trading convention and is
left untouched. Only the *brand* layer changes — accent, logo, and type.
Because the app already routes everything through CSS variables + Tailwind
aliases, this is a token swap, not a refactor.

Drop-in files in this folder:
- `index.css` → replaces `src/index.css`
- `Logo.tsx`  → new file at `src/components/layout/Logo.tsx`

---

## 1. Replace `src/index.css`
Copy `dropin/index.css` over `src/index.css`. It keeps every functional token,
changes `--accent` to `#2D6BFF` (and `--accent-2` to a flat lighter step, not a
gradient stop), and pulls in the IBM Plex fonts via `@import`.

## 2. Add the logo, use it in the Header
Add `dropin/Logo.tsx` as `src/components/layout/Logo.tsx`, then in
`src/components/layout/Header.tsx` replace the placeholder lockup:

```diff
- <Link to="/" className="flex items-center gap-2 font-extrabold">
-   <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-accent to-accent-2" />
-   <span className="hidden sm:block">Polkadex</span>
- </Link>
+ <Link to="/"><Logo /></Link>
```
(add `import { Logo } from "./Logo";`)

## 3. Flatten the gradients (this is the visible rebrand)
The purple-gradient treatment is the one genuinely off-brand piece. Make these flat:

- **`src/ui/index.tsx` — Button `primary` variant:**
  ```diff
  - primary: "text-white bg-gradient-to-br from-accent to-accent-2 hover:brightness-110",
  + primary: "text-white bg-accent hover:bg-accent-2",
  ```
- **`src/pages/Trade.tsx` — chart glow:** delete the radial-gradient overlay
  `bg-[radial-gradient(...)]` div in `Chart` (or replace with a flat
  `bg-surface-2`).
- **Account avatars** (`Header.tsx`, `ConnectWallet.tsx`): the
  `bg-gradient-to-br from-accent to-up` dots fight the new flat brand — swap to
  `bg-accent` (or a real address-derived identicon).

## 4. Tailwind font family — `tailwind.config.ts`
```diff
  fontFamily: {
-   sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
-   mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
+   sans: ["IBM Plex Sans", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
+   mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
  },
```
(Fonts load via the `@import` in `index.css`. For best LCP, also add a
`<link rel="preconnect">` + the Google Fonts `<link>` to `index.html` and drop
the `@import`.)

## 5. Rename the product strings
Brand only — do **not** rename the `@orderbook/core` data layer.
- `index.html` `<title>` → `Mitra Markets — Order-book DEX`
- `package.json` `"name"` → `mitra`
- Any user-facing "Polkadex" copy in `Landing.tsx` / `README.md` → "Mitra Markets"
  (keep "Polkadex" only where it names the underlying network/chain).

---

## Accent options
`#2D6BFF` (electric blue) is the recommendation — it reads as a serious trading
terminal and stays clear of the green/red P&L colors. The mockup
(`Mitra Markets Trade.dc.html`) exposes the accent as a tweak so you can also preview
`#F59E0B` (amber) and `#6366F1` (indigo) in context before committing. Whatever
you pick, keep it off green/red so the brand never competes with P&L semantics.
