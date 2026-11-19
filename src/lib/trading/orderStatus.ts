import { ORDER_STATUS } from "@/copy/orderStatus";

/**
 * The status to show for an order row.
 *
 * Whatever the gateway sent, as sent; when it sent nothing (or only blanks),
 * the unknown wording - never a default like "OPEN" that reads as a fact
 * (review 2026-11-18, 3.4 U2; CLAUDE.md, never render an unknown as a value).
 */
export const orderStatusText = (status: unknown): string =>
  typeof status === "string" && status.trim() !== "" ? status : ORDER_STATUS.unknown;
