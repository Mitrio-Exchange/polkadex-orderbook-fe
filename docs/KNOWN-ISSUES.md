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
