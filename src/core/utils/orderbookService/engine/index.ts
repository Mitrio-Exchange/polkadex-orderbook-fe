import { engineOperations } from "./writeStrategy";
import { engineReader } from "./readStrategy";
import {
  OrderbookOperationStrategy,
  OrderbookReadStrategy,
  OrderbookService,
} from "./../interfaces";
export * from "./readStrategy";
export * from "./writeStrategy";

// The engine serves only the funds and trading-account screens now; the trading screens read
// and write through the venue (../venue/service.ts), and nothing subscribes to its streams.
type ConstructorArgs = {
  operation: OrderbookOperationStrategy;
  query: OrderbookReadStrategy;
};

class EngineOrderbookServiceImpl implements OrderbookService {
  private _isReady: boolean;
  operation: OrderbookOperationStrategy;
  query: OrderbookReadStrategy;
  async init(): Promise<void> {
    await Promise.all([this.operation.init(), this.query.init()]);
    this._isReady = true;
  }

  isReady(): boolean {
    return this._isReady;
  }

  constructor({ operation, query }: ConstructorArgs) {
    this.operation = operation;
    this.query = query;
  }
}

export const engineOrderbookService = new EngineOrderbookServiceImpl({
  operation: engineOperations,
  query: engineReader,
});
