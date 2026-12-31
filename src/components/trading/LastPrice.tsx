import { Fragment } from "react";

// The formatter already grouped the integer. Keep its separators with
// the preceding digits and allow long fractions to wrap in threes.
export function LastPrice({ price }: { price: string }) {
  const groups = price.match(/\d{1,3}[,.]?/g);
  if (!groups || groups.join("") !== price) return price;
  // Non-inline boundaries can introduce spaces into the computed name.
  return groups.map((group, i) => (
    <Fragment key={i}>{i > 0 && <wbr style={{ display: "inline" }} />}{group}</Fragment>
  ));
}
