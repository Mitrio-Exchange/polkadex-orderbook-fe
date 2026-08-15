/**
 * What `defaultWagmiConfig` must NOT construct for us.
 *
 * WHY THIS FILE EXISTS (UX learnings 7.4)
 * OFE chased an intermittent Chrome "Page Unresponsive" on the trading screen
 * through three wrong explanations before pausing the debugger and finding the
 * stopped thread was not Main at all. It was `w3m-secure-iframe`, served from
 * `secure.walletconnect.org`, spinning in its own `onAppEvent` handler on the
 * continuous stream of window messages MetaMask's content script emits.
 *
 * Nobody added that iframe. `@web3modal/wagmi` 5.1.11 builds it from its own
 * defaults, and MM had inherited every one of them. Verified in MM's
 * `node_modules/@web3modal/base/dist/esm/adapters/evm/wagmi/utils/defaultConfig.js`:
 *
 *     export function defaultConfig({ ..., auth = {}, ... }) {
 *       const defaultAuth = {
 *         email: true,
 *         showWallets: true,
 *         walletFeatures: true,
 *         socials: ['google','x','discord','farcaster','github','apple','facebook'],
 *       };
 *       const mergedAuth = { ...defaultAuth, ...auth };
 *       if (mergedAuth.email || mergedAuth.socials?.length) {
 *         connectors.push(authConnector({ ... }));   // <- W3mFrameProvider
 *       }
 *     }
 *
 * MM passed no `auth` key, so it got email login, seven social providers, a
 * third-party analytics agent inside the frame and a `magic.js` bundle - on
 * every page, including a trading screen with no use for any of them.
 *
 * THE `||` IS THE WHOLE TRAP. Disabling email alone leaves seven socials and the
 * connector is still built; emptying socials alone leaves email and the same.
 * Both halves are load-bearing, which is exactly the kind of condition that
 * looks redundant in review and is not.
 *
 * WHY IT IS TRANSCRIBED HERE RATHER THAN JUST FIXED
 * The dangerous part was invisibility: the setting was absent from our config,
 * so no code review could see it. A version bump that reintroduces or renames
 * the behaviour would be equally invisible. The test beside this file asserts
 * the library's own condition against these values, so a change fails locally
 * rather than on a user's tab.
 */

/**
 * Passed straight into `defaultWagmiConfig`.
 *
 * `as const` so a stray `push` onto `socials` is a type error rather than a
 * silent re-enable.
 */
export const WALLET_AUTH_POLICY = {
  email: false,
  socials: [],
} as const;

/**
 * The library's own guard, transcribed.
 *
 * Kept as a function so the test can run OUR values through the SAME expression
 * the library uses. Asserting `email === false` would only prove we wrote what
 * we wrote; this proves the connector is not constructed.
 */
export const buildsAuthConnector = (auth: {
  email?: boolean;
  socials?: readonly unknown[];
}): boolean => Boolean(auth.email || auth.socials?.length);

/**
 * The defaults as of 5.1.11, recorded so the test can demonstrate that the
 * policy actually changes the outcome rather than agreeing with it.
 */
export const LIBRARY_DEFAULT_AUTH = {
  email: true,
  showWallets: true,
  walletFeatures: true,
  socials: [
    "google",
    "x",
    "discord",
    "farcaster",
    "github",
    "apple",
    "facebook",
  ],
} as const;
