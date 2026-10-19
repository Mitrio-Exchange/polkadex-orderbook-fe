import { FC, PropsWithChildren } from "react";

export type SubscriptionComponent = FC<PropsWithChildren<{ marketId: string }>>;
