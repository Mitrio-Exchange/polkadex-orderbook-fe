"use client";

import {
  ExtensionAccount,
  useExtensionAccounts,
  useUserAccounts,
} from "@aksumite/react-providers";
import { KeyringPair } from "@polkadot/keyring/types";
import { ExtensionsArray } from "@polkadot-cloud/assets/extensions";
import {
  PropsWithChildren,
  ReactNode,
  createContext,
  useCallback,
  useMemo,
  useState,
} from "react";
import { POLKADEX_ASSET } from "../../../constants";
import { useProfile } from "../../user/profile";
import {
  AddProxyAccountArgs,
  ImportFromFile,
  ImportFromMnemonic,
  RemoveProxyAccountArgs,
  useAddProxyAccount,
  useImportProxyAccount,
  useImportProxyAccountMnemonic,
  useOnChainBalances,
  useProxyAccounts,
  useRemoveProxyAccount,
  useSingleProxyAccount,
} from "../../../hooks";
import { useSettingsProvider } from "../../public/settings";
import { pairOrUndefined } from "../../../helpers/keyringPair";
import { venueService } from "../../../utils/orderbookService/venue/service";
import type { RemovalAttempt } from "@/lib/account/deviceRemoval";
import { DEVICE_REMOVAL } from "@/copy/deviceRemoval";
import { setupFailure } from "@/lib/account/setupFailure";
import { downloadKeyBackup } from "@/lib/account/downloadBackup";

// Mirrors react-query's status union. v5 renamed the in-flight state from
// "loading" to "pending" (for both queries and mutations).
export type GenericStatus = "error" | "idle" | "success" | "pending";

export { useConnectWalletProvider } from "./useConnectWallet";
export type ExportTradeAccountProps = {
  account: KeyringPair;
  password?: string;
  backupPassword: string;
};

export enum TradeAccountType {
  Extension,
  Keyring,
}
export type SelectedTradingAccount = {
  account?: KeyringPair;
  type: TradeAccountType;
};

type ConnectWalletState = {
  // active extension account
  // TODO: rename to selectedExtensionAccount
  selectedWallet?: ExtensionAccount;
  // active trading account
  selectedTradingAccount?: SelectedTradingAccount;
  // selected extension
  selectedExtension?: (typeof ExtensionsArray)[0];
  // list of all trading accounts in browser
  localTradingAccounts: KeyringPair[];
  // TODO: rename to onSelectExtensionAccount
  onSelectWallet: (payload: ExtensionAccount) => Promise<void>;
  onSelectTradingAccount: (value: KeyringPair) => void;
  // TODO: redefine type in polkadex-ts
  onSelectExtension: (
    payload: (typeof ExtensionsArray)[0],
    callbackFn?: () => void
  ) => void;
  onResetWallet: () => void;
  onResetExtension: () => void;
  onLogout: () => void;
  onImportFromFile?: (value: ImportFromFile) => Promise<void>;
  onImportFromMnemonic: (value: ImportFromMnemonic) => Promise<void>;
  onRegisterTradeAccount: (props: AddProxyAccountArgs) => Promise<void>;
  onRemoveTradingAccountFromDevice?: (value: string) => Promise<void>;
  onRemoveTradingAccountFromChain: (
    value: RemoveProxyAccountArgs
  ) => Promise<RemovalAttempt>;

  // TODO: all the below must be moved into local state of ConnectWalletInteraction
  onExportTradeAccount?: (value: ExportTradeAccountProps) => void;
  onSetTempTrading: (value: KeyringPair) => void;
  onResetTempTrading: () => void;
  tempTrading?: KeyringPair;
  proxiesAccounts?: string[];
  proxiesStatus: GenericStatus;
  registerStatus: GenericStatus;
  removingStatus: GenericStatus;
  walletBalance?: number;
  walletStatus: GenericStatus;
  importFromFileStatus: GenericStatus;
  importFromMnemonicStatus: GenericStatus;
  // mutation status
  proxiesHasError: boolean;
  proxiesLoading: boolean;
  proxiesSuccess: boolean;
  registerError: unknown;
  removingError: unknown;
  walletHasError: boolean;
  walletLoading: boolean;
  walletSuccess: boolean;
  importFromFileError: unknown;
  mainProxiesAccounts: string[];
  mainProxiesLoading: boolean;
  mainProxiesSuccess: boolean;
  importFromMnemonicError: unknown;
  // TODO: Rename to tradingAccountPresent
  browserAccountPresent: boolean;
  extensionAccountPresent: boolean;
  // TODO: Rename to hasProxyAccounts
  hasAccount: boolean;
};

export const ConnectWalletProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [tempTrading, setTempTrading] = useState<KeyringPair>();
  const {
    selectedAddresses,
    onUserSelectMainAddress,
    selectedExtension,
    setSelectedExtension,
    onResetSelectedExtension,
    onUserResetTradingAddress,
    onUserResetMainAddress,
    onUserLogout,
    onUserSelectTradingAddress,
  } = useProfile();
  const { onHandleAlert, onHandleError } = useSettingsProvider();
  const { extensionAccounts } = useExtensionAccounts();
  // TODO: rename to useBrowserAccounts
  const { wallet, isReady, localAddresses } = useUserAccounts();

  const {
    onChainBalances,
    isOnChainBalanceLoading,
    isOnChainBalanceSuccess,
    isOnChainBalanceError,
    onChainBalanceStatus,
  } = useOnChainBalances();

  const {
    allProxiesAccounts,
    proxiesHasError,
    proxiesLoading,
    proxiesSuccess,
    proxiesStatus,
  } = useProxyAccounts(extensionAccounts);

  const { mainProxiesAccounts, mainProxiesLoading, mainProxiesSuccess } =
    useSingleProxyAccount(selectedAddresses?.mainAddress);

  const {
    error: importFromFileError,
    mutateAsync: onImportFromFile,
    status: importFromFileStatus,
  } = useImportProxyAccount({ linkedAddresses: mainProxiesSuccess ? mainProxiesAccounts : [] });

  const {
    error: importFromMnemonicError,
    mutateAsync: onImportFromMnemonic,
    status: importFromMnemonicStatus,
  } = useImportProxyAccountMnemonic({
    onSuccess: (msg) => msg && onHandleAlert(msg),
  });

  const selectedWallet = useMemo(
    () =>
      selectedAddresses?.mainAddress
        ? extensionAccounts.find(
            (e) => e.address === selectedAddresses.mainAddress
          )
        : undefined,
    [extensionAccounts, selectedAddresses.mainAddress]
  );

  // Sort proxy accounts in order of thier presence in browser
  const sortedMainProxiesAccounts = useMemo(
    () =>
      mainProxiesAccounts.sort((a, b) => {
        if (localAddresses.indexOf(a) < localAddresses.indexOf(b)) {
          return 1;
        } else {
          return -1;
        }
      }),
    [localAddresses, mainProxiesAccounts]
  );

  const proxiesAccounts = useMemo(() => {
    return allProxiesAccounts
      .filter(({ mainAddress }) =>
        [selectedWallet?.address, tempTrading?.address].includes(mainAddress)
      )
      .map(({ tradeAddress }) => tradeAddress);
  }, [allProxiesAccounts, selectedWallet?.address, tempTrading?.address]);

  const onSelectExtensionAccount = async (payload: ExtensionAccount) => {
    const mainAddress = payload.address;
    await onUserSelectMainAddress({ mainAddress });
  };

  const onSelectExtension = (
    payload: (typeof ExtensionsArray)[0],
    callbackFn?: () => void
  ) => {
    setSelectedExtension(payload);
    callbackFn?.();
  };

  const onSetTempTrading = (value: KeyringPair) => {
    setTempTrading(value);
  };

  const onResetExtension = () => {
    onResetSelectedExtension();
  };

  const onResetWallet = () => {
    onUserResetMainAddress();
  };

  const onResetTempTrading = () => {
    setTempTrading(undefined);
  };
  const onLogout = () => {
    onUserLogout();
  };

  const onRemoveTradingAccountFromDevice = async (value: string) => {
    if (selectedAddresses.tradeAddress === value) onUserResetTradingAddress();
    wallet.remove(value);
    // The key's session goes with the key: nothing in this tab reads with it any more.
    venueService().forget(value);
  };

  const onExportTradeAccount = downloadKeyBackup;

  const extensionAccountPresent = useMemo(
    () => !!Object.keys(selectedWallet ?? {})?.length,
    [selectedWallet]
  );

  const hasAccount = useMemo(
    () => !!mainProxiesAccounts?.length,
    [mainProxiesAccounts?.length]
  );

  const {
    error: registerError,
    mutateAsync: onRegisterTradeAccount,
    status: registerStatus,
  } = useAddProxyAccount({
    onError: (e: Error) => onHandleError(setupFailure(e).text),
    onSuccess: (msg) => msg && onHandleAlert(msg),
  });

  const localTradingAccounts = useMemo(
    () =>
      isReady
        ? (localAddresses ?? [])
            .map((value) => pairOrUndefined(wallet, value))
            .filter((pair): pair is KeyringPair => pair !== undefined)
        : [],
    [localAddresses, wallet, isReady]
  );

  const selectedTradingAccount = useMemo(() => {
    const selected = selectedAddresses?.tradeAddress;

    if (selected === selectedWallet?.address) {
      return { type: TradeAccountType.Extension };
    }

    const availableLocalAccount = localTradingAccounts?.find(
      (e) => e?.address === selectedAddresses?.tradeAddress
    );

    if (availableLocalAccount && selected && isReady)
      return {
        account: availableLocalAccount,
        type: TradeAccountType.Keyring,
      };
  }, [
    localTradingAccounts,
    isReady,
    selectedAddresses?.tradeAddress,
    selectedWallet?.address,
  ]);

  const browserAccountPresent = useMemo(
    () =>
      selectedTradingAccount?.type === TradeAccountType.Extension
        ? true
        : !!Object.keys(selectedTradingAccount?.account ?? {})?.length,
    [selectedTradingAccount]
  );

  const onSelectTradingAccount = useCallback(
    async (data: KeyringPair) => {
      await onUserSelectTradingAddress({
        tradeAddress: data.address,
      });
    },
    [onUserSelectTradingAddress]
  );

  const {
    error: removingError,
    mutateAsync: onRemoveTradingAccountFromChain,
    status: removingStatus,
  } = useRemoveProxyAccount();

  return (
    <Provider
      value={{
        hasAccount,
        browserAccountPresent,
        extensionAccountPresent,
        selectedWallet,
        selectedTradingAccount,
        selectedExtension,
        localTradingAccounts,
        onSelectExtension,
        onSelectTradingAccount,
        onExportTradeAccount,
        onRemoveTradingAccountFromDevice,
        onSelectWallet: onSelectExtensionAccount,
        onSetTempTrading,
        onResetExtension,
        onResetWallet,
        onResetTempTrading,
        onLogout,

        onRegisterTradeAccount,
        registerError,
        registerStatus,

        onRemoveTradingAccountFromChain,
        removingError,
        removingStatus,

        tempTrading,

        // Legacy wallet summary remains numeric; transfers use the exact chain text.
        walletBalance: Number(onChainBalances?.get(POLKADEX_ASSET.id) ?? 0),
        walletHasError: isOnChainBalanceError,
        walletLoading: isOnChainBalanceLoading,
        walletSuccess: isOnChainBalanceSuccess,
        walletStatus: onChainBalanceStatus,

        proxiesAccounts,
        proxiesHasError,
        proxiesLoading,
        proxiesSuccess,
        proxiesStatus,

        importFromFileError,
        importFromFileStatus,
        onImportFromFile,

        importFromMnemonicError,
        importFromMnemonicStatus,
        onImportFromMnemonic,

        mainProxiesAccounts: sortedMainProxiesAccounts,
        mainProxiesLoading,
        mainProxiesSuccess,
      }}
    >
      {children}
    </Provider>
  );
};

export const Context = createContext<ConnectWalletState>({
  localTradingAccounts: [],
  onSelectWallet: async () => {},
  onSelectTradingAccount: () => {},
  onSelectExtension: () => {},
  onResetWallet: () => {},
  onResetExtension: () => {},
  onLogout: () => {},
  onImportFromMnemonic: async () => {},
  onRegisterTradeAccount: async () => {},
  onRemoveTradingAccountFromChain: async () => { throw new Error(DEVICE_REMOVAL.wrongWallet); },
  onSetTempTrading: () => {},
  onResetTempTrading: () => {},
  proxiesAccounts: [],
  proxiesStatus: "idle",
  registerStatus: "idle",
  removingStatus: "idle",
  walletBalance: 0,
  walletStatus: "idle",
  importFromFileStatus: "idle",
  importFromMnemonicStatus: "idle",
  proxiesHasError: false,
  proxiesLoading: false,
  proxiesSuccess: false,
  registerError: undefined,
  removingError: undefined,
  walletHasError: false,
  walletLoading: false,
  walletSuccess: false,
  importFromFileError: undefined,
  importFromMnemonicError: undefined,
  mainProxiesAccounts: [],
  mainProxiesLoading: false,
  mainProxiesSuccess: false,
  extensionAccountPresent: false,
  browserAccountPresent: false,
  hasAccount: false,
});

const Provider = ({
  value,
  children,
}: PropsWithChildren<{ value: ConnectWalletState }>) => {
  return <Context.Provider value={value}>{children}</Context.Provider>;
};
