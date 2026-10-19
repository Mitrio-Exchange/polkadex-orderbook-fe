# Running Mitra Markets locally

Codename **MM**. Roughly ten minutes, most of it waiting for one install.

## 1. Node

The version is pinned in `.nvmrc`. If you use nvm:

```
nvm use
```

Otherwise install that version from nodejs.org. Anything older will fail in
ways that look like code bugs.

## 2. Dependencies

```
yarn install
```

Slow the first time. If it finishes suspiciously fast, check that
`node_modules/@aksumite` exists and that `@tanstack/react-query` resolves to
5.x - a stale install once made every typecheck and test result meaningless,
which is why AD-9 exists.

## 3. Configuration

MM reads bare-named keys, no `NEXT_PUBLIC_` prefix (AD-13). Copy the reference:

```
cp .env.example .env
```

Then fill the values left blank in the tracked file - they are credentials and
belong only in your untracked `.env`. The `VENUE_*` keys without a default are
required: the build stops and names any that is missing.

**Values are injected at build time.** Editing `.env` while the dev server is
running changes nothing. Restart it.

## 4. Run

```
yarn dev
```

http://localhost:3000.

**Check the console immediately.** If configuration is missing you will see a
`[config]` error naming the exact keys. That message exists because the app
once rendered its entire shell over an empty config and looked like a backend
outage - see the fix in `docs/INHERITED-DEBT.md`.

## 5. Before you commit

```
yarn preflight
```

Runs four guards, the typechecker and the suite. The guards are fast and check
the things that cannot be undone:

- `check-secrets` - credential-shaped strings, reported separately for tracked
  (rotate the key) and untracked (just move it)
- `check-hardcoded-network` - endpoints outside a config directory
- `check-core-purity` - `process.env` back inside `src/core`
- `check-brand` - the product name typed into a component

`check-upstream` also runs but can never fail; it is advisory for the window
while OFE still exists (`FORK.md`).

## Deploying

A VPS with nginx, not Cloudflare Workers (AD-14). `yarn build` produces `dist/`;
`deploy/nginx.conf.example` has the two settings that fail in ways that look
like app bugs - the SPA fallback and the `index.html` cache rule.

## If something looks broken

**Every list is empty.** Check the console for the `[config]` error first, then
whether the venue gateway (`VENUE_GATEWAY_URL`) is reachable. A list saying
"Could not load" is the app working correctly; a list saying "No open orders"
when you have some is not, and is worth reporting.

**Wallet connection fails with "not authorized".** MM's origin is missing from
the Reown allowlist (AD-12). Config, not code.

**Nothing after a config change.** Restart the dev server. See step 3.

## Where to read next

`docs/README.md` has the reading order. `docs/ENGINEERING-RULES.md` is the
short one worth reading before writing anything - ten rules, each traced to the
defect that produced it.
