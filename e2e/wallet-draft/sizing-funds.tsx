import { useFunds as useLiveFunds } from "../../src/core/hooks/useFunds";

const mode = new URLSearchParams(location.search).get("sizingBalance");
export const freeText = mode === "funded" ? "40" : mode === "zero" ? "0" : null;

export function useFunds() {
  const funds = useLiveFunds();
  if (freeText === null) return funds;
  return {
    tradingBalanceState: "ready",
    balances: ["native", "local:7"].map(id => ({ asset: { id }, freeText })),
  };
}
