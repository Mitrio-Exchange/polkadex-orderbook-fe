import type { Health } from "@/venue/wire";

export const ORDER_READINESS_MAX_AGE_MS = 15_000;
export const ORDER_READINESS_REFRESH_MS = 10_000;
export const ORDER_READINESS_TIMEOUT_MS = 5_000;
export type OrderReadiness = { state: "open" | "paused" | "stopped"; checkedAt: number };

// Chain lag alone does not close entry. The backend publishes its actual gate.
export const orderReadinessState = (health: Health): OrderReadiness["state"] =>
  health.fatal ? "stopped" : health.order_entry_open ? "open" : "paused";
export const orderReadinessFresh = (value: OrderReadiness | undefined, now = Date.now()): boolean =>
  !!value && Number.isSafeInteger(value.checkedAt) && value.checkedAt >= 0 &&
  now >= value.checkedAt && now - value.checkedAt < ORDER_READINESS_MAX_AGE_MS;
