import { describe, expect, it } from "vitest";

import { orderStatusText } from "./orderStatus";
import { ORDER_STATUS } from "@/copy/orderStatus";

describe("an order's status", () => {
  it("shows what the gateway sent", () => {
    expect(orderStatusText("OPEN")).toBe("OPEN");
    expect(orderStatusText("FILLED")).toBe("FILLED");
  });

  it("says it is not known when nothing was sent, rather than claiming OPEN", () => {
    for (const missing of [undefined, null, "", "   ", 3]) {
      expect(orderStatusText(missing)).toBe(ORDER_STATUS.unknown);
    }
    expect(orderStatusText(undefined)).not.toBe("OPEN");
  });
});
