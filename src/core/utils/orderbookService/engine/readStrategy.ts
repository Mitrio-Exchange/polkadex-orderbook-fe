import { DEFAULT_BATCH_LIMIT } from "@orderbook/core/constants";

import {
  FindUserByMainAccountQuery,
  GetAllAssetsQuery,
  GetAllMarketsQuery,
  Transaction as APITransaction,
} from "../../../API";
import * as QUERIES from "../../../graphql/queries";

import { OrderbookReadStrategy } from "./../interfaces";
import {
  Asset,
  Market,
  Transaction,
  MaybePaginated,
  TransactionHistoryProps,
} from "./../types";
import {
  fetchBatchFromEngine,
  sendEngineQuery,
  // Aliased so the usages below read unchanged: same two-field GraphQL
  // envelope, declared locally now that Amplify is gone.
  GraphQLResponse as GraphQLResult,
} from "./helpers";

// What the funds and trading-account screens still read from the engine until they move to the
// venue: its assets and markets, an account's trading keys, and its deposits and withdrawals.
class EngineReader implements OrderbookReadStrategy {
  ready = false;
  _assetsList: Asset[] = [];
  _marketList: Market[] = [];
  public isReady(): boolean {
    return this.ready;
  }

  public async init(): Promise<void> {
    this._assetsList = await this.getAssets();
    this._marketList = await this.getMarkets();
    this.ready = true;
  }

  public async getAssets(): Promise<Asset[]> {
    if (this.isReady()) {
      return this._assetsList;
    }
    const allAssets = await sendEngineQuery<
      GraphQLResult<GetAllAssetsQuery>
    >({
      query: QUERIES.getAllAssets,
    });
    const assets = allAssets?.data?.getAllAssets?.items?.map((item): Asset => {
      return {
        ticker: item?.symbol || "",
        name: item?.name || "",
        decimal: 8,
        id: item?.asset_id || "",
      };
    });
    return assets || [];
  }

  async getMarkets(): Promise<Market[]> {
    if (this.isReady()) {
      return this._marketList;
    }
    const assetList = await this.getAssets();
    const marketsQueryResult = await sendEngineQuery<
      GraphQLResult<GetAllMarketsQuery>
    >({
      query: QUERIES.getAllMarkets,
    });
    const markets: Market[] = [];
    marketsQueryResult?.data?.getAllMarkets?.items?.forEach((item) => {
      const market = item?.market || "";
      const [baseAssetId, quoteAssetId] = market.split("-");
      const baseAsset = assetList.find((x) => x.id === baseAssetId);
      if (!baseAsset) {
        console.error(
          `[${this.constructor.name}:getMarkets] cannot find base asset ${baseAssetId}`
        );
      }
      const quoteAsset = assetList.find((x) => x.id === quoteAssetId);
      if (!quoteAsset) {
        console.error(
          `[${this.constructor.name}:getMarkets] cannot find quote asset ${quoteAssetId}`
        );
        return;
      }
      if (!quoteAsset || !baseAsset) return;
      markets.push({
        id: market || "",
        name: `${baseAsset.ticker}/${quoteAsset.ticker}`,
        baseAsset,
        quoteAsset,
        minPrice: Number(item?.price_tick_size) || 0,
        minQty: Number(item?.qty_step_size) || 0,
        basePrecision: Number(item?.base_asset_precision) || 0,
        quotePrecision: Number(item?.quote_asset_precision) || 0,
        maxVolume: Number(item?.max_volume),
        minVolume: Number(item?.min_volume),
        price_tick_size: Number(item?.price_tick_size),
        qty_step_size: Number(item?.qty_step_size),
      });
    });
    return markets || [];
  }

  async getTradingAddresses(fundingAddress: string): Promise<string[]> {
    const queryResult = await sendEngineQuery<
      GraphQLResult<FindUserByMainAccountQuery>
    >({
      query: QUERIES.findUserByMainAccount,
      variables: {
        main_account: fundingAddress,
      },
    });
    const res = queryResult?.data?.findUserByMainAccount?.items || [];
    return res.map((item) => item?.proxy || "");
  }

  async getTransactions(
    args: TransactionHistoryProps
  ): Promise<MaybePaginated<Transaction[]>> {
    if (!this.isReady()) {
      await this.init();
    }
    const queryResult = await fetchBatchFromEngine<APITransaction>(
      QUERIES.listTransactionsByMainAccount,
      {
        main_account: args.address,
        limit: args.limit,
        from: args.from.toString(),
        to: args.to.toString(),
        transaction_type: args.transaction_type,
      },
      "listTransactionsByMainAccount",
      DEFAULT_BATCH_LIMIT
    );
    if (!queryResult) {
      return { data: [], nextToken: null };
    }
    const transactions = queryResult.response.map(
      (item: APITransaction): Transaction => {
        const asset = this._assetsList.find((x) => x.id === item?.a);
        if (!asset) {
          throw new Error(
            `[${this.constructor.name}:getTransactions] cannot find asset`
          );
        }
        return {
          stid: Number(item.stid),
          snapshot_id: Number(item.snapshot_id),
          txType: (item?.tt as Transaction["txType"]) || "",
          amount: Number(item?.q) || 0,
          fee: Number(item?.fee) || 0,
          timestamp: new Date(Number(item?.t) || 0),
          isReverted: item?.isReverted || false,
          status: (item?.st as Transaction["status"]) || "",
          asset,
        };
      }
    );
    return { data: transactions, nextToken: queryResult.nextToken };
  }

}

export const engineReader = new EngineReader();
