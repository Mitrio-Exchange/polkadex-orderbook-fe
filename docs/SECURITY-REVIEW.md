# Frontend security review record

Iteration 24, [#80](https://github.com/Mitrio-Exchange/polkadex-orderbook-fe/issues/80), FC-03 and FC-15. Engineering assessed the repository and local release fixtures on 2026-12-08. An independent review, findings dispositions and release approval remain open.

| Area | Evidence available to the reviewer | Open decision or verification |
| --- | --- | --- |
| Device key and funding wallet | The device key is stored under the browser origin with an empty password. Same-origin script or a privileged extension can use it within its on-chain scope. Withdrawals require the funding wallet. Setup offers an encrypted file backup and does not display a seed phrase. [Threat model](ARCHITECTURE.md#8-the-device-key-and-what-protects-it-story-d1-decision-k1). | CEO decision K1 (#99). Independent reviewer to assess the storage model, scope, backup and revocation. |
| Content Security Policy and origin | The IPFS shell has a packaged CSP, the VPS has an nginx policy, and shared path gateways are refused before mounting wallet providers. The IPFS browser rehearsal covers local fonts, direct recovery and encrypted backup. [Hosting and qualification](IPFS.md). | Operations and reviewer to inspect the deployed response headers, configured endpoints and isolation on both intended gateway origins (#74, #78). |
| Wallet flows | Eleven Chrome fixture cases cover wallet refusal, retry, draft continuity, backup selection and recovery among other flows. Ten IPFS cases exercise the static site. | Qualify real desktop extensions and supported mobile wallets, including deployed links and isolation on account or network change (#57). Record device, wallet version, origin and result. |
| Browser output | All Vite release modes permit explicitly declared settings only. The build inspects every regular output file and checks decoded gzip and Brotli files. It rejects named server credentials, supported token and private-key patterns, sensitive file extensions and links. The guard reports no credential values. | Review the exact candidate and production configuration. Unrecognized credential formats, transformed values and runtime responses require separate review. |
| Dependency advisories | PRs scan both lockfiles at base and head using the same npm snapshot. Added lockfile/package/version/advisory tuples fail. Scheduled scans and tagged qualification require zero matches. Each CI report includes the scanner version and hashes of the tool and database. | Frontend owns upgrades and evidence of runtime reachability. Independent reviewer to disposition each remaining finding. No exceptions are configured. |
| Distribution licences | CI archives the installed app's Yarn licence table and browser-test lock metadata outside the application. Four installed Aksumite packages declare GPL-3.0-only: local-wallets 1.0.0, numericals 1.0.0, sdk-utils 1.0.0 and react-providers 1.0.5. Aksumite utils 1.0.0 declares ISC. The local inventory has 842 rows and one UNKNOWN, @metamask/eth-json-rpc-provider 1.0.1. | Distribution owner to verify published terms, shipped components, corresponding source and notices for the actual candidate. Record the disposition of the UNKNOWN entry. |

## Open dependency findings

OSV-Scanner v2.7.1 with npm database SHA-256 `616557a392733332c4a2fd0c3a1bb8ada557695de8de0fd43d65f924a513ad5d`. The merged base had 82 matches across 63 advisories. This revision has 20 matches across 12 advisories, all in yarn.lock. Nine matches are high, ten moderate and one low. The e2e lockfile had zero in both scans. Lockfile matches include build and transitive dependencies. Their presence alone does not establish browser reachability.

| Affected package and version | Open advisory IDs |
| --- | --- |
| @coinbase/wallet-sdk 4.0.4 | GHSA-8rgj-285w-qcq4 |
| @metamask/sdk and @metamask/sdk-communication-layer 0.27.0 | GHSA-qj3p-xc97-xw74 |
| @stablelib/ed25519 1.0.3 | GHSA-x3ff-w252-2g7j |
| decode-uri-component 0.2.2 | GHSA-qr28-fpjm-wq7f, GHSA-vcc3-ghjq-m6fr |
| elliptic 6.6.1 | GHSA-848j-6mx2-7j84 |
| i18next 23.11.5 | GHSA-6jcc-5g8w-32mx |
| uuid 3.4.0, 8.3.2 and 9.0.1 | GHSA-w5hq-g745-h8pq |
| ws 8.18.0 and 8.18.3 | GHSA-37g9-w4hg-h9qr, GHSA-58qx-3vcg-4xpx, GHSA-96hv-2xvq-fx4p |
| ws 8.21.0 and 8.21.3 | GHSA-37g9-w4hg-h9qr |
| zod 3.22.4 | GHSA-mrhx-c7xc-m3w5 |

The pinned wallet and bridge dependency families need coordinated upgrades and regression coverage for signing, connector negotiation and recovery. The release gate remains in force for every match. Record remediation or an authorized written disposition with the affected version, owner, scope, date and supporting evidence under #80. Any change to the release gate requires its own review.

## Reproduce the scan

Use the Dependency audit workflow on a PR for comparison or dispatch it on a revision for a strict result. Download the dependency-audit artifact for both inventory and advisory IDs. A weekly run refreshes advisories even when the lockfiles do not change. Scanning uses the local npm database after the public archive is downloaded. See the [OSV offline scan documentation](https://google.github.io/osv-scanner/usage/offline-mode/).
