# Known issues


## Polkadot.js extension not detected, with the extension enabled

**Found 2026-08-09, reported from the browser.**

`ExtensionsProvider` in `@aksumite/react-providers` stopped polling for
`window.injectedWeb3` after its effect ran a second time, so `extensionsStatus`
stayed `{}` and the connect flow listed no wallets.

```js
useEffect(() => {
  let injectedWeb3Interval
  if (!intervalInitialisedRef.current) {   // set once, never reset
    intervalInitialisedRef.current = true
    injectedWeb3Interval = setInterval(...)
  }
  return () => { clearInterval(injectedWeb3Interval) }   // runs every time
}, [handleClearInterval])
```

The guard is set on the first run and never cleared; the cleanup runs on every
run. Second run tears the interval down and does not rebuild it.

Two independent triggers for a second run:

1. **`React.StrictMode`** (`src/main.tsx`), which mounts, unmounts and remounts
   every component in development. It fires before the first 500ms tick, so
   nothing is detected at all. This is why MM shows the symptom and OFE did not.
2. **`handleClearInterval` is a dependency** and is rebuilt whenever
   `extensionsStatus` changes. So even in production, the first successful
   detection would kill the poller for the rest of the session.

### Fix

Source fixed in `Aksum/aksumite-ts/packages/react-providers`
(`src/ExtensionsProvider/provider.tsx`): each effect run owns and cleans up its
own interval, and the ref now records whether detection has REACHED A CONCLUSION
rather than whether it has ever started. Those are different questions and
conflating them is the bug.

### Temporary state, must not be forgotten

MM's `node_modules/@aksumite/react-providers/dist/index.js` has been patched by
hand so the extension is detectable immediately. **That edit does not survive
`yarn install`.** It must be replaced by publishing the fixed package and
bumping MM's dependency. Backup of the original at `/tmp/rp-index.js.bak` for
this session only.

### Worth noting about StrictMode

StrictMode did not cause this; it revealed it deterministically. The same defect
would have surfaced in production as "the wallet list works once and then never
again". Turning StrictMode off would hide it rather than fix it, which is why
that was not the change made.


## "Could not create trading account: No funding account linked"

**Reported 2026-08-09 from the browser, immediately after wallet detection was
fixed.**

Not a chain problem, a configuration problem, or a missing balance. The connect
flow was calling the wrong verb.

```ts
const m = mnemonicGenerate();                      // brand new keypair
await onImportFromMnemonic({ mnemonic: m, ... });  // IMPORT it
```

`useImportProxyAccountMnemonic` exists to re-add a trading account that is
ALREADY registered on chain. It asks the engine
`getFundingAddress(pair.address)` and, finding nothing, removes the pair and
throws that message. A key generated a millisecond earlier has no funding
account linked to it by definition, so this path failed 100% of the time. It was
never going to work for anyone.

Creating a trading account means `register_proxy` on chain.
`onRegisterTradeAccount` (already exposed by `ConnectWalletProvider`, already
complete in `useAddProxyAccount`) builds and submits that extrinsic and only
then adds the keypair locally - the right order, since a local key for a
registration that did not happen is worse than no key.

### Three things fixed with it, all in the same flow

**The paid transaction fired automatically.** Selecting a funding account went
straight to creation. Once creation is a real extrinsic that asks for a
signature and costs PDEX, triggering it from a tap on a list row gives the user
no moment to decline. It now always stops at the trading step with an explicit
button.

**The copy said "No action needed."** It then showed a wallet signature request.
Telling someone no action is needed and immediately asking them to sign is how a
legitimate prompt gets mistaken for a malicious one - on a self-custodial
exchange that suspicion is correct behaviour, and we should not train people out
of it. The copy now says a signature is coming and that it costs a network fee
in PDEX.

**MetaMask was offered and could not work.** See below.

### MetaMask in the wallet list without the Polkadex snap

`polkadexSnapAvailable()` is:

```js
if (!hasMetaMask()) return false
try { await getWalletSnaps(); return true } catch { return false }
```

`getWalletSnaps()` lists installed snaps; it succeeds whenever MetaMask is
present, whether or not the Polkadex snap is among them. So MetaMask was marked
"installed" on the strength of existing.

Selecting it hit the provider's `!exists` branch - `metamask-polkadot-snap` is
not a key of `window.injectedWeb3` unless the snap is really installed - which
does no `enable` call and throws nothing. The user reached "Choose account" and
found an empty list with no explanation.

`src/lib/connect/extensionList.ts` now applies the provider's own precondition
before offering a wallet, and unusable entries are disabled with a reason that
names the missing piece rather than sending someone to reinstall MetaMask.

The list also showed raw ids. Nobody installed a thing called
"metamask-polkadot-snap".

### Still true, and still blocked

Registering a proxy costs a fee in PDEX, so a brand-new mainnet account with no
PDEX still cannot complete this. That is D-7, the gas deadlock, and it is
Question 1 and 2 for Tejas. This fix makes the flow correct and honest; it does
not make it possible for someone holding nothing.


## A trading account created in one browser cannot sign in another

**Reported 2026-08-09 from real use: an account created in MM, then used to
place an order in OFE.**

A trading account has two halves and they live in different places.

| half | where it lives | who can see it |
|---|---|---|
| the registration (`register_proxy`) | on chain | every browser, every device |
| the private key | the local keyring | only the browser that generated it |

So the chain tells every browser the account exists, and exactly one of them can
sign with it. The failure is silent and late: the account appears in the list,
selects cleanly, and fails at signing - after the user has chosen a price and
committed to an order.

### What MM does now

`src/lib/account/tradingAccounts.ts` classifies into three states, and they are
never merged:

- **usable** - registered on chain AND the key is in this browser
- **elsewhere** - registered, key is in another browser. Listed, not selectable,
  and labelled "Created in another browser. Import its recovery phrase to trade
  here." with a shortcut to the import screen.
- **unregistered** - we hold a key the chain has no proxy for. Not hypothetical:
  `useAddProxyAccount` stores the key only AFTER the extrinsic, so a failed
  registration leaves one, and in a plain list of local keys it is
  indistinguishable from a working account.

The connect screen previously listed only local keys, so an account created
elsewhere was simply ABSENT - a user who had just made one saw an empty list
with no explanation.

### The write paths do not trust the list

`selectedAddresses.tradeAddress` persists across sessions and can name an
account this browser has never held, so filtering the UI is not enough. Both
order forms, cancel and withdraw all run through `useSigningGate`, which blocks
when the keyring has no pair for the selected address.

That message used to be "Could not find the key for your trading account. Try
reconnecting." Reconnecting cannot move a private key between browsers, so it
sent the user round a loop that could never terminate - the account is on chain,
so it keeps coming back and keeps failing. It now names the cause and the
remedy.

### Not fixed here

OFE has the same defect and this work does not touch it. OFE will keep listing
and accepting accounts it cannot sign with until the same treatment is applied
there - worth doing while the testnet programme is still running, since it is
the app people are actually using.
