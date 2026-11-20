/**
 * Words for an order's status where the gateway did not send one.
 *
 * A missing status used to render as "OPEN" (review 2026-11-18, 3.4 U2), which
 * claims the order is still waiting when nobody said so. Unknown is shown as
 * unknown.
 */
export const ORDER_STATUS = {
  unknown: "Not known",
} as const;
