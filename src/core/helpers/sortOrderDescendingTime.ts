// Newest first. A record without a date comes last.
export const sortOrdersDescendingTime = <T extends { timestamp: Date }>(orders: T[]): T[] =>
  orders.sort((a, b) => {
    const timestampA = new Date(a.timestamp).getTime() || 0;
    const timestampB = new Date(b.timestamp).getTime() || 0;
    return timestampB - timestampA;
  });
