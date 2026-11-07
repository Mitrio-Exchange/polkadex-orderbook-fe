# UX increment 30: real buy entry and a completion checklist

## 1. Problem and result

The active `/swap` page displayed hardcoded rates, waited 1.6 seconds, and said
PDEX was added without sending a transaction. It also promised a cross-network
bridge/swap and linked to a fixed market. A beginner could reasonably believe
money had moved.

Replace that page with **Buy coins**. Keep `/swap` for existing bookmarks.
List actual markets from the configured node, with the coin to buy and coin to
spend. A selection opens that exact market in Simple, with an empty amount and
Buy selected. The existing amount, review, signing and result flow owns the
trade. **Add funds** remains a separate route, with text explaining that coins
from another network must arrive before buying.

This is an entry into real direct trading. It does not complete the separately
planned routed Convert feature or combine bridging and buying.

## 2. Implementation instructions

1. Use the shared `useMarkets` catalogue. Its service excludes disabled markets
   and assets without metadata; the hook applies the deployment's blocked-asset
   filter. Do not substitute a hardcoded symbol, rate or first market.
2. Search the listed buy/spend tickers and pair name, ignoring case and outer
   spaces. Distinguish loading, failed read, known empty catalogue and no search
   matches. Hide stale choices after failure and offer Clear search for no match.
3. Build the link from the canonical app market ID using `TRADE.buy`. Encode
   the ID and keep `?view=simple` inside the router URL so hash-based IPFS links
   retain both market and intent through reload.
4. Apply that view hint only when `Trade` mounts. Do not write the saved Pro
   preference or read storage just to enter Simple. Ignore unrecognized hints.
   Later query changes must not reset drafts, held unlock actions or reviews.
5. Never pass an amount, approval or send instruction through this link.
   Entering the form is not consent. Preserve the real review and existing
   readiness, device permission, fee and uncertain-result checks.
6. Keep the shared mobile navigation label aligned with the page. Put every new
   sentence in `src/copy/buyCoins.ts` and include it in the grade-5 copy checks.
   Keep accessible search labels, focusable links and visible focus indicators.
7. Use [FEATURE-COMPLETION.md](FEATURE-COMPLETION.md) to track the remaining
   product work. This increment advances FC-01 and records the other acceptance
   criteria; it does not mark conversion, bridge recovery or withdrawals done.

## 3. Backend and decentralization compatibility

Reviewed against the existing frontend adapter and the cloned backend at
`738a2c50efc49c2319563958bbf38217831754b8`.
The backend's `docs/engine/api.md` section 8 exposes `GET /v1/markets` with
`<base>_<quote>` IDs, asset IDs, integer tick/lot terms, fees and an enabled
flag. The existing adapter maps these to app IDs such as `native-local:7` and
reads asset metadata from the chain. The test fixture passes the documented
market payload through the actual wire parser and mapper.

No new endpoint or combined swap contract is assumed. Selection reads the same
configured public catalogue as Markets. Placing a trade still uses the existing
venue service and the user's local device key. No central routing server,
custodian, database, hosted signing service or new third-party feed is added.
IPFS remains a frontend distribution mechanism; matching and validation still
require the venue roles and settlement chain described in the whitepaper.

## 4. Validation and self-review

The new rendered tests failed against the old page and against the previous
Trade view selection. Focused tests now cover real documented market shapes,
no-wallet browsing, exact selected IDs, both search sides, Clear search,
loading/empty/failure transitions, removal of stale choices, IPFS hash links
and remount, shared navigation, blocked storage, saved Pro preferences and
held actions across query changes.

The page-to-Trade integration test starts at `/swap`, picks a market, enters an
amount and opens the real review. It observes no unlock or send until the user
confirms, then exactly one Simple order. Existing trade tests retain the other
readiness, draft, refusal and recovery cases.

Self-review findings:

- A normal trade link could restore Pro for a beginner. Added the mount-time
  Simple hint while preserving the stored preference.
- Reacting to every query change could discard a pending action. Limited the
  hint to mounting and tested a held Pro unlock across a query change.
- Listing cached rows after a failed read would imply they were current.
  Failure now replaces all choices, even when the hook retains rows.
- The old App comment claimed Swap loaded a swap SDK. Removed that misleading
  explanation. The page stays lazy-loaded but uses no swap SDK.
- Search and favourites, recent charts, cancellation and CSV already exist in
  other paths. The completion checklist identifies the missing parts instead
  of treating those features as wholly absent.

Validation on Node 22:

- Full preflight passed: 3,093 Vitest tests across 194 files, TypeScript,
  repository guards, six IPFS package tests and the production build.
- The production artifact check inspected 17 shipped files. The static IPFS
  build and verification passed with 20 verified files.
- After tightening the storage-access assertions, all 26 trade-draft tests
  passed again. The final documentation and type checks also passed.
- The IPFS package was built from the tested working tree and is labelled as
  containing uncommitted changes. It was not pinned or published.
- No live wallet transactions were sent. Browser/host qualification remains.

## 5. Manual qualification and remaining work

On a test deployment, open `/swap` from the mobile drawer and a saved link.
Choose a non-default market while Pro is saved. Confirm that it starts with an
empty Buy form, shows real estimates only after an amount is entered, and sends
nothing before review and confirmation. Test search and failure recovery with
a disconnected wallet, narrow viewport, keyboard and screen reader.

On an isolated IPFS origin, repeat through `#/swap`, reload the selected buy
link and use browser Back. Exercise Add funds separately; it must not bridge,
fund or trade merely because a link was followed. Check a second independent
host with its own compatible nodes. These live wallet/browser/host checks are
not established by jsdom or artifact verification.

Actual multi-leg conversion, persisted search/return context through funding,
full bridge-to-trading handoff and the remaining completion criteria stay open.
There is no live swap quote or cross-chain completion claim on this page.
