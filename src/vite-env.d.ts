/// <reference types="vite/client" />

/*
 * NOTE: there used to be a block of shorthand ambient declarations here -
 * `declare module "@orderbook/core";` and twelve siblings - added so "this app
 * typechecks without pulling the monorepo's tsconfig".
 *
 * They were actively harmful. A shorthand ambient module declaration types the
 * ENTIRE module as `any`, and it wins over the real source that tsconfig's
 * `paths` already resolve. Two consequences:
 *
 *   1. Every type imported from core arrived as a namespace-shaped `any`, so
 *      using one in type position produced "Cannot use namespace 'X' as a
 *      type" - 15 errors that looked like a broken core and were in fact this
 *      file.
 *   2. Worse, the `any` HID real defects. Removing the block did not just
 *      clear those 15; it exposed four genuine errors in src/pages/Trade.tsx
 *      where react-query v5 renamed a mutation's `isLoading` to `isPending`.
 *      The app was reading a property that does not exist, and this file was
 *      the reason nobody knew.
 *
 * The vendored core is real TypeScript source resolved through `paths`. It
 * needs no ambient declaration, and giving it one only blinds the compiler.
 */

// A genuinely untyped package - this one earns its declaration.
declare module "friendly-username-generator";

/**
 * The resolved runtime configuration, injected by vite.config.ts as a single
 * `define`. See buildDefines in src/config/envKeys.ts for why it is one
 * constant rather than a dynamic read of import.meta.env.
 */
declare const __MM_RUNTIME_CONFIG__: Record<string, string>;
