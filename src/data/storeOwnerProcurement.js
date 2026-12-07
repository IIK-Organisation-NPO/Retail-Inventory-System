const API = "http://localhost:5000/api/procurement";

const call = async (path = "", options = {}) => {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API}${path}`, {
    ...options,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body.message || `Request failed (${res.status}).`);
    error.fields = body.errors || {};
    error.code = body.code;
    throw error;
  }
  return body;
};

export const getActiveStoreId = () => localStorage.getItem("activeStoreId") || "1";

export const fetchProcurementProducts = async () => (await call("/products")).products;

// Returns { requests, quotes } for the store
export const fetchProcurement = (storeId) =>
  call(`?storeId=${encodeURIComponent(storeId)}`);

// request = { productId, quantity }. Throws an Error with .fields when validation fails.
export const saveStoreOwnerProcurementRequest = (request, storeId = getActiveStoreId()) =>
  call("/requests", {
    method: "POST",
    body: JSON.stringify({ ...request, storeId }),
  });

// fulfillmentMethod is "Delivery" or "Collection"
export const acceptProcurementQuote = ({ storeId, requestId, quoteId, fulfillmentMethod, confirmed }) =>
  call(`/quotes/${quoteId}/accept`, {
    method: "POST",
    body: JSON.stringify({ storeId, requestId, fulfillmentMethod, confirmed }),
  });