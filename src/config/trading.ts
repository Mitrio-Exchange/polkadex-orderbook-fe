/**
 * Trading settings that are product choices, set in one place.
 *
 * SIMPLE_GUARD_BPS is the Simple view's price guard (docs/PRODUCT.md decision
 * D4): a buy or sell stops if the price moves more than this from the best
 * price when the order is sent. 100 basis points is 1%.
 */
export const SIMPLE_GUARD_BPS = 100;
