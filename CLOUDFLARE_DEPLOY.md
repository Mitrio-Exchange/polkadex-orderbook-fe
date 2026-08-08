# Deploying polkadex-nova to Cloudflare Workers

This app is now **fully self-contained**. The `@orderbook/core` and `@orderbook/format`
backend logic has been vendored into `src/core` and `src/format`, so the build has **no
dependency on the sibling `Polkadex-Orderbook-Frontend` repo**. You can push *just this
folder* as its own git repository and Cloudflare can build it.

It deploys as a **Workers Static Assets** app: `vite build` produces `dist/`, and an
assets-only Worker (configured in `wrangler.jsonc`) serves those files from Cloudflare's
edge, with SPA fallback so react-router deep links work.

---

## 1. One-time: refresh dependencies and commit the lockfile

Two dependencies need to land in `package-lock.json` before Cloudflare's CI can build:

- `@aksumite/blockchain-api` — declared in `package.json` but **missing from your current
  `node_modules`** (the previous install was incomplete). `src/core` imports `apiOptions`
  from it, so the build fails without it.
- `wrangler` — newly added for deployment.

Run this **on your Mac** (the `.npmrc` already forces `legacy-peer-deps`, so no flag needed):

```bash
cd polkadex-nova
npm install
```

Then commit the regenerated `package-lock.json` (plus the new config files). This matters
because Cloudflare's CI runs `npm ci`, which fails if the lockfile is out of sync.

> Why you have to run it, not me: this folder is on Google Drive and the build toolchain
> (esbuild/vite) ships platform-specific binaries — a Linux install would not run on macOS.

---

## 2. Deploy via Cloudflare Git integration (Workers Builds)

1. Push `polkadex-nova/` to a GitHub/GitLab repo (it stands alone now).
2. Cloudflare dashboard → **Workers & Pages → Create → Workers → Connect to Git**.
3. Pick the repo. If `polkadex-nova` is a subfolder of the repo, set **Root directory**
   to `polkadex-nova`.
4. Build settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy` (default)
   - Cloudflare runs the dependency install automatically; `.npmrc` + `.nvmrc` (Node 20)
     are picked up.
5. Add the environment variables below (see §4), then **Save and Deploy**.

Every push to the connected branch rebuilds and redeploys.

---

## 3. Deploy from your Mac (alternative / first smoke test)

```bash
npm run build          # outputs dist/
npx wrangler login     # once
npm run deploy         # = wrangler deploy
```

`npm run cf:dev` runs `wrangler dev` to preview the Worker locally serving `dist/`.

---

## 4. Environment variables

These are read by Vite at **build time** (`VITE_*`) and baked into the bundle — they are
**not** Worker runtime secrets. Set them wherever the build runs:

- **Cloudflare Git CI:** dashboard → your Worker → **Settings → Variables and Secrets**,
  scoped to the build, OR under the Build configuration's environment variables.
- **Local build:** they come from `polkadex-nova/.env` (already present; see `.env.example`).

| Variable | Purpose |
| --- | --- |
| `VITE_GRAPHQL_URL` | AWS AppSync GraphQL endpoint — required for live market data |
| `VITE_API_REGION` | AppSync region (e.g. `ap-south-1`) |
| `VITE_POLKADEX_CHAIN` | Node RPC websocket (blank → public backup nodes in core config) |
| `VITE_LANDING_PAGE` | Default market on load (e.g. `DOTUSDT`) |
| `VITE_MAIN_URL` | Default route (e.g. `/trading`) |
| `VITE_IS_BRIDGE_ENABLED` | Feature flag |
| `VITE_ENABLE_LMP` | Feature flag |
| `VITE_MAINTENACE_MODE` | Feature flag |
| `VITE_SUBQUERY_URL`, `VITE_SUBSCAN_API` | Optional history/explorer enrichment |
| `VITE_DEFAULT_THEA_SOURCE_CHAIN`, `VITE_DEFAULT_THEA_DESTINATION_CHAIN` | Thea bridge defaults |
| `VITE_GOOGLE_API_KEY`, `VITE_GOOGLE_CLIENT_ID` | Optional Google Drive backup |

Because these are build-time, changing a value requires a rebuild/redeploy.

---

## Notes

- **SPA fallback:** `wrangler.jsonc` sets `not_found_handling: "single-page-application"`,
  serving `index.html` (HTTP 200) for non-asset paths so `/trading`, `/balances`, etc. work.
- **No Worker script:** this is an assets-only Worker. If you later need server-side logic
  (API proxy, header injection, auth), add a `main` entry in `wrangler.jsonc` and an
  `ASSETS` binding under `assets`.
- **Keeping core current:** to pull upstream `@orderbook/core` changes, re-copy
  `packages/core/src` → `src/core` and `packages/format/src` → `src/format` from the
  upstream repo. Nothing else references the sibling repo.

---

## Wrangler CLI recipe (deploy from your Mac)

This app deploys as an **assets-only Worker** (static SPA served from `./dist`, config in
`wrangler.jsonc`). The full local recipe:

```bash
cd dexifi-orderbook

# 1. Install dependencies (once, or after package.json changes)
npm install

# 2. Authenticate Wrangler to your Cloudflare account (once; opens a browser)
npx wrangler login
npx wrangler whoami          # confirms which account you're logged into

# 3. Build the static site — VITE_* values are read from .env HERE and baked in
npm run build                # → outputs ./dist

# 4. (Optional) preview the Worker locally serving ./dist
npm run cf:dev               # = wrangler dev   → http://localhost:8787

# 5. Deploy
npm run deploy               # = wrangler deploy
```

After deploy, the app is live at `https://dexifi-orderbook.<your-subdomain>.workers.dev`
(the Worker name comes from `wrangler.jsonc`).

### Important: env vars are build-time, not Worker secrets
Because this is a static SPA, every `VITE_*` value is frozen into the bundle during
`npm run build`. So:

- **Do NOT** use `wrangler secret put` / runtime `[vars]` for `VITE_*` — they have no effect
  on an already-built bundle.
- **Local deploy:** make sure `.env` is filled in *before* step 3, then build + deploy.
- **Cloudflare Git CI (Workers Builds):** set the `VITE_*` values in the dashboard as **build**
  environment variables, with build command `npm run build`.
- To change any value, edit `.env`, **rebuild**, and **redeploy**.

### Custom domain (optional)
After the first deploy, attach `dexifi.com` (or a subdomain) in the Cloudflare dashboard under
the Worker's **Settings → Domains & Routes**, or add a `routes` entry to `wrangler.jsonc`.
