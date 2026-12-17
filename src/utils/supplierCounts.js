// src/utils/supplierCounts.js
// Pages call notifyCountsChanged() after a successful action
// (mark read, submit quote, order status change) and the sidebar re-fetches.
export const COUNTS_EVENT = "supplier-counts-changed";

export const notifyCountsChanged = () => {
  window.dispatchEvent(new Event(COUNTS_EVENT));
};