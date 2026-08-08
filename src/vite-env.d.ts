/// <reference types="vite/client" />

// @orderbook/core is consumed as TS source via Vite aliases (see vite.config.ts).
// Declared loosely so this app typechecks without pulling the monorepo's tsconfig.
declare module "@orderbook/core";
declare module "@orderbook/core/hooks";
declare module "@orderbook/core/providers";
declare module "@orderbook/core/providers/public/settings";
declare module "@orderbook/core/providers/user/connectWalletProvider";
declare module "@orderbook/core/providers/user/profile";
declare module "@orderbook/core/helpers";
declare module "@orderbook/core/config";
declare module "@orderbook/core/constants";
declare module "@orderbook/core/utils";
declare module "@orderbook/core/validations";
declare module "@orderbook/core/graphql";
declare module "@orderbook/format";
declare module "friendly-username-generator";
