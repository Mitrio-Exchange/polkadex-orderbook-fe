# Frontend increment 5: a portable static IPFS build

## Scope

Branch: `feat/ux-ipfs-build`, based on merged increment 4 at `f78b04c`.
The operator instructions are in [IPFS.md](IPFS.md). Existing hosted builds keep
their URL format and server proxies. The new mode needs no frontend application
server and adds no custody or shared recovery service.

## Review in this order

1. `src/config/hosting.ts` and `vite.config.ts`: reject incompatible static
   configuration and select relative assets without development proxies.
2. `src/providers/AppRouter.tsx` and `src/main.tsx`: hash routes and the hosting
   boundary outside wallet providers. Shared IPFS path gateways show a remedy.
3. `src/components/common/LegalLinks.tsx`: preserve separate-tab references
   while keeping them inside the correct static document.
4. `scripts/viteBrandHtml.ts` and `index.html`: portable icons and install URLs,
   no central canonical address or external fonts in the static mode.
5. `scripts/build-ipfs.mjs`, `ipfsArtifact.mjs` and `verify-ipfs.mjs`: stage the
   real package, verify its references and record its file hashes before output.
6. `.env.ipfs.example`, CI and `docs/IPFS.md`: configuration, repeatable package
   checks, backend CORS/WebSocket distinction, pinning and qualification steps.

## User-visible requirements

1. A bookmarked Trade or Activity route must survive reload without a server
   rewrite. Preserve query parameters used by trade recovery and history tabs.
2. Legal reference links still open a separate tab. They must not leave the
   static app's directory or navigate to the gateway root.
3. A shared path gateway explains why wallet access is unavailable and asks for
   an isolated site. Never choose a replacement gateway or move keys silently.
4. Unsupported proxy-dependent features retain an explanation. They must not
   issue repeated requests to nonexistent services on the IPFS host.
5. Device keys and recovery records stay on the original browser origin. A new
   CID subdomain or gateway is not an automatic continuation of an old session.

## Self-review findings

- Routing alone was insufficient: the old manifest started at `/markets` and
  legal anchors targeted `/privacy`, both outside an IPFS directory. Regression
  tests reproduced these cases and now cover both hosting modes.
- An inherited announcement fetch assumed an app server. A failing component
  test reproduced the request; static mode now skips it.
- Plain path matching missed encoded gateway names and repeated slashes. Tests
  failed before normalization was added. This guard supplements, and does not
  replace, an operator's responsibility for origin isolation.
- File digests are package-integrity checks, not signed publisher identity.
  The guide states this and keeps the release CID outside its own package.
- HTTP CORS wildcard support does not imply WebSocket wildcard support in the
  reviewed backend. The operator instructions distinguish the two policies.

## Validation

New configuration, router, hosting boundary, HTML metadata and package tests
were written before their implementation. Local checks with Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 129 files, 1,711 tests passed |
| Node package tests | 6 passed |
| TypeScript and repository guards | Passed through `scripts/preflight.sh` |
| Hosted production build | Passed through the build artifact check |
| IPFS production build and verification | Passed; 20 package files checked |
| Invalid IPFS endpoint through the real builder | Refused; previous package remained unchanged |
| `git diff --check` | Passed |

Existing dependency annotation/eval and chunk-size warnings remain.

The real IPFS production package builds and verifies with fixture endpoints.
A headless Chrome check was attempted, but the browser aborted during launch in
this execution environment. No successful visual browser test, live wallet
transaction, IPFS pin or network deployment is claimed.

## Remaining work

Finish real browser and gateway qualification, independently verified provider
selection, device scope management, pending setup recovery and exact trade-result
lookup. Portability does not remove the bounded-history recovery limitation from
[increment 4](UX-IMPLEMENTATION-04.md). Shared path gateways are blocked, and
cross-origin key or recovery migration is deliberately not implemented here.
