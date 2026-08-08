import { engineOrderbookService } from "../utils/orderbookService";

export const exportOrderHistory = async (
  mainAddress: string,
  from: Date,
  to: Date
) => {
  const data = await engineOrderbookService.query.getAllOrderHistory({
    address: mainAddress,
    from,
    to,
  });
  return data;
};

export const exportTradeHistory = async (
  mainAddress: string,
  from: Date,
  to: Date
) => {
  const data = await engineOrderbookService.query.getAllTradeHistory({
    address: mainAddress,
    from,
    to,
  });
  return data;
};
