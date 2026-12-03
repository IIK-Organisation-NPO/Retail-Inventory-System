const PROCUREMENT_REQUESTS_KEY = "spazanet.storeOwner.procurementRequests";

export const readStoreOwnerProcurementRequests = () => {
  try {
    const savedRequests = localStorage.getItem(PROCUREMENT_REQUESTS_KEY);
    if (!savedRequests) return [];

    const parsedRequests = JSON.parse(savedRequests);
    if (!Array.isArray(parsedRequests)) {
      console.error("Saved procurement requests are invalid.");
      return [];
    }

    return parsedRequests.filter((request) => (
      request &&
      Number.isFinite(request.id) &&
      typeof request.product === "string" &&
      Number.isFinite(request.quantity) &&
      typeof request.closes === "string" &&
      typeof request.status === "string"
    ));
  } catch (error) {
    console.error("Could not load procurement requests:", error);
    return [];
  }
};

export const saveStoreOwnerProcurementRequest = (request) => {
  const savedRequests = readStoreOwnerProcurementRequests();

  try {
    localStorage.setItem(
      PROCUREMENT_REQUESTS_KEY,
      JSON.stringify([request, ...savedRequests])
    );
    return true;
  } catch (error) {
    console.error("Could not save procurement request:", error);
    return false;
  }
};
