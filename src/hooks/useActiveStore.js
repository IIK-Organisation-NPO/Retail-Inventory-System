// src/hooks/useActiveStore.js
import { useEffect, useState } from "react";
import {
  fetchMyStores,
  pickActiveStoreId,
  readActiveStoreId,
  saveActiveStoreId,
} from "../data/activeStore";

// Returns a store ID that has been checked against the signed-in user's real stores.
// Pages should wait until `loading` is false and `storeId` is set before fetching.
// If the server cannot be reached at all (offline), the saved store ID is used so
// the till keeps working. A real answer from the server always wins over the saved ID.
const useActiveStore = () => {
  const token = localStorage.getItem("token");

  const [state, setState] = useState({
    storeId: null, // string, e.g. "3"
    stores: [], // [{ id, name, status }]
    loading: Boolean(token),
    hasNoStores: false,
    error: "",
  });

  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;

    (async () => {
      try {
        const rows = await fetchMyStores(token);
        if (cancelled) return;

        const resolvedId = pickActiveStoreId(rows, readActiveStoreId());
        saveActiveStoreId(resolvedId);

        setState({
          storeId: resolvedId || null,
          stores: rows.map((s) => ({
            id: String(s.StoreID),
            name: s.StoreName,
            status: s.Status || "Pending",
          })),
          loading: false,
          hasNoStores: !resolvedId,
          error: "",
        });
      } catch (err) {
        if (cancelled) return;

        // A dropped connection (offline, server restarting) is a TypeError from fetch.
        // Keep working with the saved store instead of blocking the page.
        const saved = readActiveStoreId();
        if (err instanceof TypeError && saved) {
          setState({
            storeId: saved,
            stores: [],
            loading: false,
            hasNoStores: false,
            error: "",
          });
          return;
        }

        setState((prev) => ({
          ...prev,
          loading: false,
          error: err.message || "Could not load your stores.",
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  return state;
};

export default useActiveStore;