# Questions for Tejas - 2026-08-08

Four questions. The first two are the same underlying problem in two places, and
they decide whether a brand-new mainnet user can use MM at all. Answers unblock
work that is otherwise stalled.

---

## The core problem, in one paragraph

On mainnet there is no faucet - real tokens only. So a brand-new user arrives
holding **zero PDEX**. But Polkadex charges its fees in PDEX. That means:

- they cannot register a trading account (that is an extrinsic, it costs a fee)
- they cannot receive a bridged deposit (that is an extrinsic too)
- and they cannot get PDEX without doing one of those two things

It is a closed loop. On testnet the faucet broke it. On mainnet, unless the chain
provides a way out, a new user simply cannot start - which is exactly the person
Mitra Markets is being built for.

Questions 1 and 2 are about breaking that loop.

---

## Q1. Can a Polkadex fee ever be paid in something other than PDEX?

**Is paying transaction fees in a non-native asset actually available on
mainnet? If yes, which assets?**

Some background on why we are asking, because what we found in the frontend
cuts both ways.

The plumbing for this already exists. A `tokenFeeId` is passed through every
write the app makes - deposit, withdraw, transfer, adding and removing a proxy
account - and each one turns it into the `assetId` option that Polkadot.js
expects for a non-native fee.

**But at the point of signing, that option is commented out. In all six.**

```
await ext.signAsync(account.address, {
  signer: account.signer,
  // assetId,        <- commented out everywhere
});
```

There is one exception: `claimWithdraw` does pass it through and is not
commented out.

**Correction, 2026-08-14.** We originally read that as "someone tried it and the
chain refused". Further digging says that is probably wrong, and the real
explanation is more encouraging.

The app registers the signed extension like this:

```
ChargeAssetTxPayment: {
  extrinsic: {
    tip: "Compact<u128>",
    assetId: "Option<FrameSupportTokensFungibleUnionOfNativeOrWithId>",
  },
}
```

`NativeOrWithId` is the argument type used by
**`pallet-asset-conversion-tx-payment`**, not by the older
`pallet-asset-tx-payment`. So the frontend is already configured for the
conversion-based pallet, which pays fees in any asset that has a swap pool
against PDEX.

But the six commented-out call sites pass a plain string:

```
{ assetId: tokenFeeId }        // e.g. "USDT"
```

A bare string will not encode into `Option<NativeOrWithId>` - it needs the union
shape. So the most likely story is not "the chain said no", it is **"the runtime
swapped pallets and our code still speaks the old argument shape"**. That is a
frontend bug we can fix ourselves, not a chain limitation.

Which makes the question sharper, and it is now two questions.

Either way, we would rather ask than guess.

**Q1a. Is there an AssetConversion pool for USDT/PDEX (and the other bridged
assets) on mainnet?** The conversion pallet swaps the user's asset for PDEX to
pay the fee, so without a pool there is nothing to swap and the payment fails.
This is the part we cannot see from the frontend at all.

**Q1b. Are we right that `pallet_asset_conversion_tx_payment` is the live one and
`pallet_asset_tx_payment` was removed?** If so we will fix the argument shape and
uncomment those six lines.

If the answer is yes, the whole problem disappears - a user bridging USDC pays
their Polkadex fee in USDC and never needs PDEX to get started. This is by far
the cleanest outcome, so it is worth checking first before we design anything
else.

## Q2. If not, can the chain or the relayer give a new account its first PDEX?

Assuming fees must be paid in PDEX, something has to put a small amount of PDEX
into an empty account before that account can do anything.

**Can either of these happen without the user already holding PDEX?**

- **(a)** When a bridged transfer is delivered, can the delivery itself seed the
  account with the existential deposit / a little gas - so the account is
  usable the moment the tokens land?
- **(b)** Can a small amount of the incoming bridged asset be swapped to PDEX as
  part of delivery, rather than after it?

If neither is possible, we need to know that too - it would mean MM has to tell
every new user to obtain PDEX elsewhere first, which is a product decision, not
a frontend one.

## Q3. Can account setup be one signature?

The design is: the user connects a wallet, signs **once**, and their trading
account is created, registered on-chain, and funded with enough PDEX to work.

**Two parts:**

- Can `register_proxy` and a small PDEX transfer go in a single
  `utility.batchAll`, signed once?
- Does proxy registration itself cost a fee or a deposit? If so, roughly how
  much, and does the user need PDEX before they can register - which puts us
  back in the loop from Q1?

We are not building this until we know, because guessing means rebuilding.

## Q4. Is `MaxConsumers` per asset?

You are raising `MaxConsumers` from 16 to 64.

**Does each asset an account holds consume one of those references?**

If it does, then 64 is roughly the maximum number of different tokens one user
can hold - which is a limit on how many assets Mitra Markets can list, not just
a runtime setting. We are planning to list pairs across every Hyperbridge chain,
so we would want to know before choosing the list.

---

## What we do with each answer

| Answer | What it unblocks |
|---|---|
| Q1 yes | The gas problem is solved at the source. Biggest single win available. |
| Q2 (a) or (b) yes | We build the auto-swap around whichever one is real. |
| Q1 and Q2 both no | Product decision needed: MM cannot onboard a user who holds no PDEX. |
| Q3 answered | We build trading-account setup. Currently not started. |
| Q4 answered | We choose the launch asset list. |

No rush on the weekend - Monday is fine. Flagging that Q1 and Q2 are the ones
holding up a launch-blocking piece of work, so if only one gets answered first,
those are the ones.
