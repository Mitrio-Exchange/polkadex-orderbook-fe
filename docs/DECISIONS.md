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

## AD-10 - `.env*` is ignored wholesale, with `.env.example` re-admitted

**2026-08-07.** The previous rule was `.env`, which does not match
`.env.bak.20260630` - the timestamped backup `sync-env.sh` writes, present in
the working directory with real values at the moment git was initialised.

*Why it matters more than it looks:* the same class of file triggered the OFE
build guard the day before. Ignore rules written as exact filenames fail
against tooling that generates variants.
