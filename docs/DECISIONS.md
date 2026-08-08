# Decision log

Decisions taken after ARCHITECTURE-HL.md was written. AD-1 to AD-5 live there;
numbering continues from AD-6. One entry per decision: what, why, what it
costs, and what would make us revisit it.

---

## AD-6 - The product name is a config value, not a string in the code

**2026-08-07.** The name has been DexiFi and is currently Mitra Markets, and
Ajeesh has stated it may change again. All user-visible naming moves to
`src/config/brand.ts`, enforced by `scripts/check-brand.sh`. The internal
codename is **MM** and is stable across rebrands.

*Cost:* one indirection in components; a guard to maintain.

*Consequence worth naming:* the settlement chain is deliberately NOT policed.
"Polkadex" is a fact about where trades settle, kept in a separate `CHAIN`
block, so a rebrand cannot rewrite a blockchain's name and a chain migration
cannot rewrite the product's.

*Revisit if:* the name is finalised AND the project stops shipping under a
codename. Even then, keeping the indirection costs almost nothing.

## AD-7 - `index.html` stays brand-free

**2026-08-07.** Vite cannot read TypeScript at HTML transform time, so a title
in `index.html` would be a second source of truth the brand guard cannot
verify. The document title and meta description are set at runtime in
`main.tsx` from `BRAND`.

*Cost:* the tab title is briefly the generic fallback on first paint, and
crawlers that do not execute JavaScript see the generic title. Acceptable for
a stealth build with no SEO requirement.

*Revisit if:* MM ever needs server-rendered metadata for sharing or search. At
that point the title should be injected at build time by a Vite plugin reading
`brand.ts`, keeping one source of truth.

## AD-8 - Amplify is removed rather than left inert

**2026-08-07.** `main.tsx` still called `Amplify.configure(awsconfig)` inside
a swallowing `try/catch`, a survival from the pre-Rust-backend era. The
synced core no longer uses it.

*Why not just leave it:* it boots on every page load, it pulls a large
dependency, and the swallowing catch means a failure is invisible. Worse, its
presence implies the AWS transport is still a supported path, which is exactly
the confusion that produced the `JSON.parse` defect in OFE.

*Revisit if:* never. The Lambda backend is retired.

## AD-9 - Sprint 1 buys instrument reliability before features

**2026-08-07.** No feature work until install, typecheck and tests are
trustworthy. The recorded 85-error typecheck came from a `node_modules` in
which `@aksumite/*` was absent and react-query was 4.44.0 against a `^5`
manifest.

*Cost:* roughly one sprint with nothing demonstrable to a non-technical
viewer.

*Why it is still right:* the alternative is validating every subsequent
change with a broken instrument, which does not save the time it appears to.

*Revisit if:* a launch date forces a demo before the loop is real. In that
case build the demo as a throwaway branch rather than by lowering this bar.

## AD-11 - One env file, two apps

**2026-08-07.** MM runs on OFE's backend with OFE's keys (Ajeesh). Rather than
translate 68 keys into a parallel `VITE_*` namespace, `src/config/envKeys.ts`
resolves every declared key under three spellings in a fixed order: `VITE_<N>`
(local override), `<N>` (what the vendored core reads), `NEXT_PUBLIC_<N>`
(OFE's file). `vite.config.ts` builds its entire `define` map from that
allowlist.

*Verified:* OFE's `orderbook-fe.env.testnet` satisfies every MM required key
with zero edits.

*Why not a translation layer:* two files listing the same bridge contract
addresses drift, and the drift is invisible until a transfer goes somewhere it
should not. One file cannot disagree with itself.

*Cost:* a key must be declared in `envKeys.ts` to be injected at all. That is
the point - an undeclared key reads as `undefined` rather than as a silently
empty string - but it will surprise someone once.

*Revisit if:* MM ever moves to a different backend. At that point the two
apps genuinely have different settings and sharing a file becomes the hazard
rather than the safeguard.

## AD-12 - Shared keys still need MM's origin registered

**2026-08-07.** Three of the shared credentials are restricted per origin and
do not travel with the key: the Reown/WalletConnect domain allowlist, the
Google RPC key's HTTP-referrer restriction (`*.polkadex.ee` only), and Sentry's
project scoping.

*Decision (Ajeesh, 2026-08-07):* **share the Reown project id and the Google
keys.** No second Reown project, no second Google key. This costs nothing to
do correctly - adding a domain to an existing project is a config edit on the
free tier, exactly the edit made for OFE's two origins on 2026-08-07, not a
purchase. What it does NOT allow is skipping the edit: an unlisted origin is
rejected regardless of which project the id belongs to.

So "add MM's origin" is a launch-blocking checklist item per credential, not
something the shared env file handles:

- Reown dashboard: add MM's origin to the same project's allowed domains.
- Google API key `4af14b94-...`: add MM's domain to the HTTP-referrer list
  alongside `https://*.polkadex.ee/*`. `http://localhost:3000/*` already covers
  MM's dev server, which uses the same port.

*Accepted consequences of sharing:* the two apps share the Reown project's
quota, rate limits and analytics, so a spike in one is visible as a limit in
the other; and MM's domain appears in a dashboard alongside OFE's during a
stealth build. Both judged acceptable against the cost.

*Sentry remains open.* A shared DSN merges two apps' issues and destroys
attribution, so at minimum MM sets a distinct `SENTRY_ENVIRONMENT`. Whether it
gets its own project is undecided.

*Failure mode if forgotten:* wallet connection fails with "has not been
authorized yet" - the same error that was OFE's largest issue by event volume,
and one that reads as a broken app rather than a missing config line.

## AD-10 - `.env*` is ignored wholesale, with `.env.example` re-admitted

**2026-08-07.** The previous rule was `.env`, which does not match
`.env.bak.20260630` - the timestamped backup `sync-env.sh` writes, present in
the working directory with real values at the moment git was initialised.

*Why it matters more than it looks:* the same class of file triggered the OFE
build guard the day before. Ignore rules written as exact filenames fail
against tooling that generates variants.

## AD-13 - MM gets its own Sentry project, and MM's own env spelling

**2026-08-07.** Two related calls from Ajeesh.

**Sentry:** MM has its own project and DSN, not OFE's. Cost was never the
argument; attribution was. Issue grouping is by message and stack, and two apps
that vendor the same data layer produce near-identical stacks, so a shared DSN
would merge them into one indistinguishable stream. `@sentry/react`, not
`@sentry/nextjs` - MM is a Vite SPA and the Next package carries server and edge
instrumentation with nothing to run here.

Carried over from OFE rather than rediscovered: the dynamic import (a static one
bundles the SDK even with no DSN, which cost OFE a blank first paint) and the
noise filter with its anchored `/^Rejected$/`, so a declined signature is
ignored while an engine rejection is still reported.

**Env spelling:** MM's `.env` drops the `NEXT_PUBLIC_` prefix. That prefix is a
Next.js build-time convention and means nothing to Vite; carrying it made the
file describe the app MM was forked from rather than MM. OFE's build-only keys
(`NEXT_BUILD_ID`, `NEXT_PUBLIC_ANALYZE`, `NODE_HEAP_MB`, `TURBO_CONCURRENCY`,
`SENTRY_ORG`/`PROJECT`/`RELEASE`) are dropped for the same reason.

`envKeys.ts` still ACCEPTS the `NEXT_PUBLIC_` spelling, last in the lookup
order. Not indecision: it is a migration aid, so an OFE env file pasted in
during the transition works rather than silently yielding empty bridge
addresses. It should be removed once MM's own env file is the only one in use.

*Also corrected here:* the first pass at regenerating `.env.example` blanked
values by NAME substring and wiped all sixteen bridge contract addresses plus
`DEFAULT_TRANSFER_TOKEN` - a token ticker. Contract addresses are public
on-chain data and belong in the tracked file where they document the real
deployment. Blanking is now decided by value SHAPE plus an explicit credential
list, and the keyed RPC URLs keep a keyless free-endpoint default rather than
being emptied.


## AD-14 - Deploy to a VPS, not Cloudflare Workers

**2026-08-07 (Ajeesh).** MM is hosted on a VPS for the time being.

*Why it is a simplification:* MM is a static SPA. A VPS needs a build artefact
and nginx; Workers needed a runtime, a wrangler config and a deploy account. The
team also already runs OFE on a VPS, so the operational knowledge, the env-file
tooling (`sync-env.sh`) and the TLS setup exist.

*What it costs, and this is the real trade:* the edge-worker escape hatch is
gone. AD-7 left `index.html` brand-free and set the title at runtime, on the
reasoning that a Worker could rewrite the head per route at the edge if share
cards ever mattered. On a VPS that same job is either an nginx sub-filter, a
small SSR shim, or a prerender step at build time. None is hard; none is free.
Revisit when marketing needs link previews, not before.

*Consequences to action:*

- `wrangler.jsonc` and the `deploy` / `cf:dev` scripts are dead weight - remove
  them rather than leave a second, wrong deploy path in the repo.
- The SPA fallback becomes load-bearing. Workers handled deep links implicitly;
  nginx does not until told (`try_files $uri /index.html`).
- `index.html` must be served `no-cache` while hashed assets get a long cache.
  Getting this backwards is why a deploy "does not appear" for returning users.

*Revisit if:* the app needs geographic distribution or per-route metadata badly
enough to pay for an edge runtime.

## AD-15 - No marketing landing page inside the app

**2026-08-07.** `/` redirects to `/markets`. `Landing.tsx` is deleted.

*Why:* Markets is one of only two routes that work without a wallet, so an
arriving visitor can see real prices immediately. The target user is a CEX
migrant, and Binance logged out shows markets - someone who has traded before
wants to know whether PDEX is up, not to read a positioning line. A landing page
adds a click between arriving and the product, and that is the click where you
lose the people who were already sold.

*Supporting evidence rather than taste:* neither consumer prototype in the
design bundle has a marketing landing page - `Polkadex Orderbook` opens on
Portfolio, `Mitra Markets App` on the balance hero. Both land you IN the
product. And a separate marketing site already exists as its own repo
(`polkadex-business-website`); two places making brand claims is two places to
update on rebrand day.

*The usual counter-argument does not apply here.* Landing pages earn their place
through SEO, and MM is a stealth build with no public traffic whose crawler
experience is already an empty shell (AD-7).

*What replaces it:* the walk-through. It explains the product to someone who
needs it, and unlike a hero it is dismissible, state-aware, and gone once they
have traded. The positioning line moved into the Markets page subtitle, where it
costs a line rather than a screen.

*Revisit at public launch,* and the answer will probably still be the business
site rather than a route inside the trading app.
