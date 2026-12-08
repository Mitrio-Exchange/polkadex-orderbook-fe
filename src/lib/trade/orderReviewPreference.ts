import { useSyncExternalStore } from "react";

import { scopedKey } from "@/config/activeNetwork";

const key = () => scopedKey("orderbook.skip-advanced-review.v1");
const changed = "orderbook-advanced-review-changed";
// If disabling the shortcut fails to persist, keep review on in this tab.
let requireReview = false;

export function skipAdvancedReview(): boolean {
  try { return !requireReview && localStorage.getItem(key()) === "true"; }
  catch { return false; }
}
export function saveSkipAdvancedReview(skip: boolean) {
  try {
    if (skip) localStorage.setItem(key(), "true");
    else localStorage.removeItem(key());
    requireReview = false;
  } catch {
    requireReview = true;
    window.dispatchEvent(new Event(changed));
    return false;
  }
  window.dispatchEvent(new Event(changed));
  return true;
}
function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener("storage", update);
  return () => { window.removeEventListener(changed, update); window.removeEventListener("storage", update); };
}
export const useSkipAdvancedReview = () => useSyncExternalStore(subscribe, skipAdvancedReview, () => false);
