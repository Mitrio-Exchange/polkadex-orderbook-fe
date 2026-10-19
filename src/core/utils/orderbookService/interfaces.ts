import { ApiPromise } from "@polkadot/api";
import { ExtensionAccount } from "@aksumite/react-providers";
import { SignatureEnumSr25519 } from "@orderbook/core/helpers";
import { LmpApi } from "@aksumite/chain-api";
import { Signer } from "@polkadot/types/types";
import { SubmittableExtrinsic } from "@polkadot/api/types";

import {
  Asset,
  Market,
  MaybePaginated,
  Transaction,
  TransactionHistoryProps,
} from "./types";

export interface BaseStrategy {
  init: () => Promise<void>;
  isReady: () => boolean;
}

export interface OrderbookReadStrategy extends BaseStrategy {
  getMarkets: () => Promise<Market[]>;
  getAssets: () => Promise<Asset[]>;
  getTradingAddresses: (fundingAddress: string) => Promise<string[]>;
  getTransactions: (
    args: TransactionHistoryProps
  ) => Promise<MaybePaginated<Transaction[]>>;
}

export type WithdrawArgs = {
  payload: [string, string, object, SignatureEnumSr25519];
  address: string;
};

export type DepositArgs = {
  api: ApiPromise;
  amount: string | number;
  asset: Record<string, string | null>;
  account: ExtensionAccount;
  tokenFeeId?: string;
};

export type RemoveAccountArgs = {
  api: ApiPromise;
  account: ExtensionAccount;
  proxyAddress: string;
  tokenFeeId?: string;
};

export type CreateProxyAcccountArgs = {
  api: ApiPromise;
  account: ExtensionAccount;
  tokenFeeId?: string;
  proxyAddress: string;
  firstAccount?: boolean;
};

export type ClaimRewardArgs = {
  api: ApiPromise;
  lmp: LmpApi;
  signer: Signer;
  address: string;
  epoch: number;
  market: string;
  tokenFeeId?: string;
};

export type TransferArgs = {
  api: ApiPromise;
  account: ExtensionAccount;
  asset: Record<string, string | null>;
  amount: string;
  dest: string;
  tokenFeeId?: string;
};

export type ClaimWithdrawArgs = {
  api: ApiPromise;
  account: ExtensionAccount;
  sid: number;
  tokenFeeId?: string;
};

export interface OrderbookOperationStrategy extends BaseStrategy {
  withdraw: (args: WithdrawArgs) => Promise<void>;
  removeAccount: (
    args: RemoveAccountArgs
  ) => Promise<SubmittableExtrinsic<"promise">>;
  createProxyAcccount: (
    args: CreateProxyAcccountArgs
  ) => Promise<SubmittableExtrinsic<"promise">>;

  deposit: (args: DepositArgs) => Promise<SubmittableExtrinsic<"promise">>;
  claimReward: (args: ClaimRewardArgs) => Promise<void>;
  transfer: (args: TransferArgs) => Promise<SubmittableExtrinsic<"promise">>;
  claimWithdrawal: (
    args: ClaimWithdrawArgs
  ) => Promise<SubmittableExtrinsic<"promise">>;
}

export interface OrderbookService {
  init: () => Promise<void>;
  query: OrderbookReadStrategy;
  operation: OrderbookOperationStrategy;
}
