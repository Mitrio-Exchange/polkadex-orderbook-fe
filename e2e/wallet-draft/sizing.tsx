import type { ComponentProps } from "react";
import { OrderSizingControls as Sizing } from "../../src/components/trading/OrderSizingControls";
import { freeText } from "./sizing-funds";

// Only the amount shortcuts see a simulated balance. The wallet and
// the enclosing form stay disconnected, including the submit path.
export function OrderSizingControls(props: ComponentProps<typeof Sizing>) {
  return <Sizing {...props} connected={props.connected || freeText !== null} />;
}
