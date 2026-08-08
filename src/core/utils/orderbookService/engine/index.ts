import { engineOperations } from "./writeStrategy";
import { engineReader } from "./readStrategy";
import { GraphQLWebSocketSubscriptions } from "./newSubscriptionStrategy";
import {
  OrderbookOperationStrategy,
  OrderbookReadStrategy,
  OrderbookService,
  OrderbookSubscriptionStrategy,
} from "./../interfaces";
export * from "./readStrategy";
export * from "./writeStrategy";
export * from "./constants";

export { GraphQLWebSocketSubscriptions } from "./newSubscriptionStrategy";

// There is one subscription transport now: graphql-ws against the Orderbook
// backend. The factory that chose between this and AppSync's MQTT/`/realtime`
// protocol is gone along with the USE_NEW_BACKEND flag that drove it.
export const orderbookSubscriptions = new GraphQLWebSocketSubscriptions(
  engineReader
);

type ConstructorArgs = {
  operation: OrderbookOperationStrategy;
  query: OrderbookReadStrategy;
  subscriber: OrderbookSubscriptionStrategy;
};

class EngineOrderbookServiceImpl implements OrderbookService {
  private _isReady: boolean;
  operation: OrderbookOperationStrategy;
  query: OrderbookReadStrategy;
  subscriber: OrderbookSubscriptionStrategy;
  async init(): Promise<void> {
    await Promise.all([
      this.operation.init(),
      this.query.init(),
      this.subscriber.init(),
    ]);
    this._isReady = true;
  }

  isReady(): boolean {
    return this._isReady;
  }

  constructor({ operation, query, subscriber }: ConstructorArgs) {
    this.operation = operation;
    this.query = query;
    this.subscriber = subscriber;
  }
}

export const engineOrderbookService = new EngineOrderbookServiceImpl({
  operation: engineOperations,
  query: engineReader,
  subscriber: orderbookSubscriptions,
});
