// src/utils/adminCounts.js
//
// Lets any admin page tell the sidebar that the pending counts changed
// (for example after approving, rejecting or suspending a store or supplier).
const EVENT_NAME = "admin-counts-changed";

export const notifyAdminCountsChanged = () => {
  window.dispatchEvent(new Event(EVENT_NAME));
};

// Returns an unsubscribe function, so it can be used directly in useEffect.
export const subscribeToAdminCountsChanged = (callback) => {
  window.addEventListener(EVENT_NAME, callback);
  return () => window.removeEventListener(EVENT_NAME, callback);
};