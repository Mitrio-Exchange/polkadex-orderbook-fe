# Working on Mitra Markets (codename MM)

## Read this first, every time

**`docs/UX-LEARNINGS-FROM-TESTNET.md` before starting any task.** Standing
instruction from Ajeesh, 2026-08-14.

It is not background reading. Every item in it is a real defect from the Polkadex
testnet period, stated as a rule plus the case that produced it, and MM inherits
the same architecture and the same data layer. Several of its rules have already
been rediscovered here the expensive way.

`docs/BACKLOG.md` section E15 records the audit of that document against MM: what
MM already satisfies, what does not apply, and what is outstanding. Read the
audit rather than re-deriving it, but read the source document too - the audit is
a summary and summaries lose the cases.

Related: `docs/ENGINEERING-RULES.md` holds the rules learned in MM itself.
`docs/FUNDS-UX-PROPOSAL.md` is an open proposal awaiting decisions, not a plan of
record.

## The rule underneath most of them

Never render an unknown as a value. A spinner for a list that will never load,
`0` for a price nobody measured, "No results" for a failed read, an account
listed as available when its key is in another browser, a toast reading
"undefined" - all the same error, and it is the most common way this codebase has
misled people.

## Before claiming anything is done

- `node node_modules/typescript/bin/tsc --noEmit` and `yarn vitest run`
- `bash scripts/preflight.sh` runs the guards, including `check-dashes.sh`
- No em dashes or en dashes anywhere. Plain hyphens.
- Test every feature touched, new or existing. Extract logic into import-free
  modules so it can be tested without a renderer.
