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

// Only the products that exist in the given store
export const fetchProcurementProducts = async (storeId = getActiveStoreId()) =>
  (await call(`/products?storeId=${encodeURIComponent(storeId)}`)).products;

// Returns { requests, quotes } for the store
export const fetchProcurement = (storeId) =>
  call(`?storeId=${encodeURIComponent(storeId)}`);

// The backend takes ONE product per request: { productId, quantity, storeId }.
// The request popup can contain several rows (request.rawItems), so each row is
// sent as its own backend request, one after another.
//
// If some rows are rejected by validation (400/409 with .errors), the other rows
// are still saved and an Error is thrown with:
//   error.failures        [{ productId, message, fields }]  rows that were rejected
//   error.savedProductIds [productId, ...]                  rows that were saved
// so the popup can remove saved rows and show each reason under its own row.
// Any other error (network, login expired, store not active) stops straight away.
export const saveStoreOwnerProcurementRequest = async (request, storeId = getActiveStoreId()) => {
  const lines =
    Array.isArray(request.rawItems) && request.rawItems.length > 0
      ? request.rawItems
      : [{ productId: request.productId, quantity: request.quantity }];

  const note = typeof request.note === "string" ? request.note.trim() : "";
  const saved = [];
  const savedProductIds = [];
  const failures = [];

  for (const line of lines) {
    const payload = {
      productId: line.productId,
      quantity: line.quantity,
      storeId,
    };
    if (note) payload.note = note;

    try {
      saved.push(
        await call("/requests", {
          method: "POST",
          body: JSON.stringify(payload),
        })
      );
      savedProductIds.push(line.productId);
    } catch (error) {
      const isValidation = error.fields && Object.keys(error.fields).length > 0;

      if (!isValidation) {
        if (saved.length > 0) {
          error.message = `${saved.length} of ${lines.length} products were requested before this error: ${error.message}`;
        }
        error.savedProductIds = savedProductIds;
        error.failures = [];
        throw error;
      }

      failures.push({
        productId: line.productId,
        message: error.message,
        fields: error.fields,
      });
    }
  }

  if (failures.length > 0) {
    const error = new Error(
      saved.length > 0
        ? `${saved.length} of ${lines.length} products were requested. Fix the marked rows and submit again.`
        : "Check the fields marked in red."
    );
    error.failures = failures;
    error.savedProductIds = savedProductIds;
    throw error;
  }

  return saved.length === 1 ? saved[0] : { requests: saved };
};

// fulfillmentMethod is "Delivery" or "Collection"
export const acceptProcurementQuote = ({ storeId, requestId, quoteId, fulfillmentMethod, confirmed }) =>
  call(`/quotes/${quoteId}/accept`, {
    method: "POST",
    body: JSON.stringify({ storeId, requestId, fulfillmentMethod, confirmed }),
  });