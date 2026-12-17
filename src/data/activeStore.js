// src/data/activeStore.js
// One place that decides which store is "active", so the dashboard and the
// store switcher can never disagree.

const API = "http://localhost:5000/api";

export const ACTIVE_STORE_KEY = "activeStoreId";

// Returns the raw rows from GET /stores/my-stores
export const fetchMyStores = async (token) => {
  const response = await fetch(`${API}/stores/my-stores`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => null);

  if (!response.ok || !Array.isArray(data)) {
    throw new Error((data && data.message) || "Could not load your stores.");
  }
  return data;
};

// Keeps the preferred ID only if the user really has that store.
// Otherwise falls back to the first store in the list. "" means no stores.
export const pickActiveStoreId = (stores, preferredId) => {
  const ids = stores.map((s) => String(s.StoreID));
  const preferred = String(preferredId ?? "");
  if (preferred && ids.includes(preferred)) return preferred;
  return ids[0] || "";
};

export const readActiveStoreId = () => localStorage.getItem(ACTIVE_STORE_KEY) || "";

export const saveActiveStoreId = (id) => {
  if (id) localStorage.setItem(ACTIVE_STORE_KEY, String(id));
  else localStorage.removeItem(ACTIVE_STORE_KEY);
};