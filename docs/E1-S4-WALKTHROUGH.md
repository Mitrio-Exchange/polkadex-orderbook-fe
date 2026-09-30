# E1-S4 walkthrough: the loop, against a real backend

Run this on a deployed build against the testnet backend, in a browser, with an
extension wallet. It is the acceptance criterion that has never been met, and it
gates inviting anyone to Varuna.

**Time:** about 40 minutes if nothing is wrong. Budget two hours.

**Before you start, open the browser console and leave it open.** Several of the
failures below produce no visible symptom and only a console line. If you close
it you are running a different test.

---

## What makes this different from `yarn test`

The suite covers decision logic in import-free modules. It has never seen a
websocket, an extrinsic, a signature prompt or a chain. Every defect found in
live use during the testnet period was invisible to a green suite - that
sentence is in the sprint 3 close-out, and it was written after the suite was
green.

Three areas here have **never once executed against a real chain**, all written
2026-09-15:

- the transfer fee quote (`useTransactionFee` on a real `ocex.deposit`)
- the withdraw-and-claim round trip (`ocex.claimWithdraw`)
- the subscription ref fix (every realtime update in the app)

Treat those three as unproven, not as regressions. Section 4 and 5 exist for
them.

---

## 0. Confirm which build you are testing

Learnings 7.2c: "the bug returned with no code change" is the signature of
running a different build than you think.

- [ ] Hard-reload, then confirm the build identity in the console or the
      release stamp matches what you just deployed.
- [ ] If anything below behaves inconsistently between reloads, **check this
      first** before debugging the symptom.
- [ ] `yarn preflight` passed on the commit you deployed, **including its
      `build` step**. Until 2026-09-29 preflight did not build, and every
      production build failed for fifteen days while it reported success.

### Host setup this build needs (added 2026-09-29)

Two proxy routes on the VPS nginx, from `deploy/nginx.conf.example`. Without
them the features degrade honestly rather than break, which is exactly why they
are easy to miss.

- [ ] `/datafeed/` proxy, with the gateway secret in
      `/etc/nginx/mm-secrets/datafeed.conf` (root-owned, mode 600). Without it
      the chart reads "could not be loaded" and the console names the missing
      proxy. Check: `curl -sI https://<host>/datafeed/gateway/history` returns
      JSON-ish headers, not `text/html`.
- [ ] `/faucet-api/` proxy on testnet builds, with the key in
      `/etc/nginx/mm-secrets/faucet.conf`. `FAUCET_URL` in the build env stays
      the service URL; the browser always calls `/faucet-api`.
- [ ] This host is on the Reown project's allowed domains. WalletConnect was
      silently off in every build until 2026-09-29 (a misnamed env key), so
      this has never actually been exercised.
- [ ] `nginx -t` passes. The example has not been syntax-checked anywhere yet.

## 1. Cold load, signed out

- [ ] Land on `/`. No console errors.
- [ ] Every nav destination renders and has a way back (learnings 5.1).
- [ ] `/trading` redirects to the configured landing market. It now reads
      `LANDING_PAGE`, so confirm it lands on a pair **that exists on this
      deployment**. If the URL names a pair the market list does not contain,
      stop: that is the 1.8 defect and it will look like an empty screen rather
      than an error.
- [ ] Orderbook, chart and recent trades populate. An empty panel that never
      resolves is a failure even if nothing turns red.
- [ ] Console: no `subscription closed unexpectedly`, no unhandled rejections.

## 2. Connect, and the two-account model

- [ ] Connect the extension. The account you pick is the one shown afterwards.
- [ ] Create a trading account. Record the mnemonic; you need it in step 6.
- [ ] Balances show real numbers. A `0` where a balance failed to read is the
      1.5 defect - check the console before believing a zero.
- [ ] Open a second browser profile and load the app with the same funding
      wallet. The trading account should appear **greyed out with an
      explanation**, not hidden and not usable (learnings 6.1).

## 3. The loop itself, which is E1-S4's actual text

- [ ] Place a limit order on a known-good pair.
- [ ] It appears in Open Orders **without a manual refresh**.
- [ ] Cancel it. It leaves Open Orders, and the toast names what was cancelled.
- [ ] Place a second order and let it fill if the book allows.
      - [ ] The fill appears **without switching tabs**.
      - [ ] A fill notification arrives.

> **These two sub-items are the whole point of the subscription fix.** The
> historical bug was that notifying the user tore down the subscription, so
> fills only appeared after switching away and back. If you have to switch tabs
> to see a fill, the ref fix did not work and I want to know immediately.

- [ ] Leave the tab open and idle for five minutes with the console visible.
      Subscriptions should not churn. Repeated connect/disconnect lines mean the
      identity churn is still there somewhere I did not find.

## 4. Transfer, with a real fee quote

New on 2026-09-15. Never run against a chain.

- [ ] Open Transfer, direction **funding to trading**, native token.
- [ ] Before the quote resolves, **Max is disabled** and the form says it is
      working out the fee. It must not offer a maximum it cannot compute.
- [ ] Once quoted, press Max. The amount is `balance - 1 - fee`, and the fee is
      a real quoted figure, not `0.02`.
- [ ] Submit. It succeeds, and the amount that arrives matches what was shown.
- [ ] Switch to **trading to funding**. Max should offer the **whole** balance -
      that direction posts to the engine and pays no chain fee. If it reserves
      something, `transferFee` is wrong.
- [ ] With a funding balance at or below 1 native token, the message names the
      **existential deposit**, not the fee (learnings 5.11).

## 5. Withdraw and claim, the round trip that has never completed

New on 2026-09-15. This is the one I most want walked.

- [ ] Withdraw from trading to funding.
- [ ] The success toast says you will need to **claim** it. If it says the funds
      will be credited in a few minutes, an old build is deployed - see step 0.
- [ ] Go to Activity, Withdrawals tab. While it settles you should see a
      **settling** notice, not an empty panel.
- [ ] Wait for the snapshot to process. The entry becomes **ready to claim**.
- [ ] Disconnect the wallet. The button should read **Connect to claim** and be
      clickable, opening the connect flow - not disabled (learnings 5.8).
- [ ] Reconnect and press Claim. One signature.
- [ ] The funds arrive in the funding account.
- [ ] If two assets were queued in the same snapshot, **one** signature releases
      both and you pay **one** fee.

> If claiming fails for insufficient native balance, that is the known
> follow-up: emptying a trading balance leaves nothing to pay the claim fee.
> Note it and move on - it is a real design gap, not a bug in this screen.

## 6. The kill-test, which is half of E1-S4's acceptance criterion

Point the deployment at a dead URL - a `GRAPHQL_URL` that does not resolve - and
reload.

- [ ] Every list says **"couldn't load"**. None spins forever. None says "no
      markets found", which claims the read succeeded and returned nothing
      (learnings 1.5, and the E11-S7 missing `.catch`).
- [ ] The connection state says **"No connection"**, not "Connecting", once it
      has given up (learnings 4.5). A spinner asks for patience; patience will
      not help.
- [ ] On a phone-width viewport, that state is visible **without scrolling to
      the footer**. Every Sentry occurrence of the original bug was iOS, because
      the footer is not fixed on mobile and nobody scrolls to it.
- [ ] Restore the URL. The app recovers without a manual reload.

## 7. Viewport, in CSS pixels not spec sheet

Learnings 3.1: the common Windows laptop is a **1280x800 CSS viewport**, not
1920x1200, because 150% scale is the default and is labelled "Recommended".

- [ ] Trading page at 1280x800 **with browser chrome present**. Order history
      is reachable, nothing is clipped, nothing needs zooming out.
- [ ] Exactly 1280px wide. One layout renders, not two (learnings 3.2 - both
      branches rendered at exactly this boundary).
- [ ] A phone width. Nothing floating covers the connect button (3.5).

---

## Recording what you find

For anything that fails, capture: **the URL, the console, the viewport in CSS
pixels, and what you had just done**. Learnings 10.3 - what made it better is as
diagnostic as what was broken, so if a reload or a resize fixes it, say so.

Append confirmed defects to `UX-LEARNINGS-FROM-TESTNET.md` as rule-plus-case,
not to a ticket alone. That file is why several of these checks exist.

## The honest state of this checklist

I wrote it from the code and from the learnings document, not from having run
it. Sections 4 and 5 describe behaviour I implemented today and verified only by
executing pure modules - I have never seen either work. If a step describes
something the app does not do, the checklist is wrong and that is worth telling
me, because it means I built from a wrong assumption.
