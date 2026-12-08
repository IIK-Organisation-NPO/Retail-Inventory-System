// src/utils/procurementService.js
const API_BASE = "http://localhost:5000/api/procurement";

// --- 1. FETCH REAL DATA FROM BACKEND ---
export const readStoreOwnerProcurementRequests = async () => {
  try {
    const token = localStorage.getItem("token");
    const response = await fetch(`${API_BASE}/requests`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Failed to load requests.");

    return data;
  } catch (error) {
    console.error("Could not load procurement requests:", error);
    return [];
  }
};

// --- 2. SAVE NEW REQUEST TO BACKEND ---
export const saveStoreOwnerProcurementRequest = async (request) => {
  try {
    const token = localStorage.getItem("token");
    const response = await fetch(`${API_BASE}/requests`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        productId: request.productId, // Make sure your frontend passes the ID
        quantity: request.quantity,
        unitOfMeasure: request.unitOfMeasure,
        closingDate: request.closes
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Failed to save request.");

    return true;
  } catch (error) {
    console.error("Could not save procurement request:", error);
    return false;
  }
};