import { FC, PropsWithChildren } from "react";
import { ExtensionAccount } from "@aksumite/react-providers";

import type { CollectionReview, CollectionTarget } from "../../../utils/orderbookService/venue/collectionFee";
import { WithdrawsClaimFetch } from "./actions";

export interface WithdrawsState {
  error?: string;
  loading: boolean;
  success: boolean;
  claimLoading: boolean;
  claimsInLoading: Array<number>;
  claimSuccess: boolean;
}

export type WithdrawsContextProps = WithdrawsState & {
  onQuoteClaimFee: (target: CollectionTarget) => Promise<CollectionReview>;
  onFetchClaimWithdraw: (value: OnFetchClaimWithdraw) => Promise<void>;
};

export type WithdrawsProviderProps = PropsWithChildren<{
  value: WithdrawsContextProps;
}>;

export interface WithdrawsProps {
  onError?: (value: string) => void;
  onNotification?: (value: string) => void;
}

export type OnFetchClaimWithdraw = WithdrawsClaimFetch["payload"] & {
  selectedWallet?: ExtensionAccount;
  review?: CollectionReview;
  isCurrent?: () => boolean;
};
export type WithdrawsComponent = FC<PropsWithChildren<WithdrawsProps>>;
