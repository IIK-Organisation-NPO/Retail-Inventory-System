// src/pages/Staff/Staff_Stock.jsx
import { useCallback, useState, useEffect } from "react";
import { Navigate } from "react-router-dom";
import "../../Style/Staff/Staff_Layout.css";
import "../../Style/Staff/Staff_Stock.css";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import {
  Staff_StockInPopup,
  Staff_StockOutPopup,
  Staff_StockAdjustmentPopup,
} from "../../components/Staff/Staff_StockPopups";
import useActiveStore from "../../hooks/useActiveStore";

// "Mseleku Tuckshop" -> "MT"
const getInitials = (name) => {
  if (!name) return "ST";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
};

// Work out the stock status of a product from its quantity
const getStatus = (onHand, reorderLevel) => {
  if (onHand === 0) return { label: "Out", className: "out" };
  if (onHand < reorderLevel) return { label: "Low", className: "low" };
  return { label: "OK", className: "ok" };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-11-13" -> "13 Nov"
const formatShortDate = (isoString) => {
  if (!isoString) return "N/A";
  const d = new Date(isoString);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

// "Fanta Orange drink · 2l": the unit tells apart products that share a name
const labelOf = (name, unit) => (unit ? `${name} · ${unit}` : name);

const Staff_Stock = () => {
  // The active store is checked against the stores this staff member is assigned to
  const {
    storeId,
    loading: storeLoading,
    hasNoStores,
    error: storeError,
  } = useActiveStore();

  // Data State
  const [stockItems, setStockItems] = useState([]);
  const [summary, setSummary] = useState({
    inventoryValue: 0,
    lowStockProducts: 0,
    outOfStock: 0,
    lastStockCount: "N/A",
  });
  const [storeName, setStoreName] = useState("My Store");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // UI State
  const [openPopup, setOpenPopup] = useState(null);

  const token = localStorage.getItem("token");
  const hasToken = Boolean(token && token !== "undefined" && token !== "null");
  const userName = localStorage.getItem("userName") || "Staff Member";

  // --- 1. FETCH REAL DATA ---
  // The setState calls happen after awaits, not synchronously.
  const fetchData = useCallback(async (isCancelled) => {
    if (!storeId) return;
    try {
      const headers = { "Authorization": `Bearer ${token}` };

      // Fetch Products
      const prodRes = await fetch(`http://localhost:5000/api/products?storeId=${storeId}`, { headers });
      const data = await prodRes.json();

      if (!prodRes.ok) throw new Error(data.message);
      if (isCancelled?.()) return;

      // When each product's stock last changed
      let lastMovements = {};
      try {
        const moveRes = await fetch(`http://localhost:5000/api/stock/last-movements?storeId=${storeId}`, { headers });
        if (moveRes.ok) lastMovements = await moveRes.json();
      } catch (err) {
        console.error("Load last movements error:", err);
      }
      if (isCancelled?.()) return;

      let totalValue = 0;
      let lowCount = 0;
      let outCount = 0;

      const formattedItems = data.map((p) => {
        const onHand = p.OnHand || 0;
        const reorder = p.ReorderLevel || 15;
        const cost = Number(p.CostPrice) || 0;

        // Calculate summaries
        totalValue += (onHand * cost);
        if (onHand === 0) outCount++;
        else if (onHand < reorder) lowCount++;

        return {
          id: p.ProductID,
          product: labelOf(p.Name, p.UnitName || p.Unit),
          onHand: onHand,
          reorderLevel: reorder,
          lastMovement: lastMovements[p.ProductID] ? `Updated, ${formatShortDate(lastMovements[p.ProductID])}` : "No recent movements",
        };
      });

      setStockItems(formattedItems);
      setSummary({
        inventoryValue: totalValue,
        lowStockProducts: lowCount,
        outOfStock: outCount,
        lastStockCount: formatShortDate(new Date()),
      });
      setError("");

      // Fetch Store Name
      const storeRes = await fetch(`http://localhost:5000/api/stores/my-stores`, { headers });
      const storeData = await storeRes.json();
      if (isCancelled?.()) return;
      if (storeRes.ok && storeData.length > 0) {
        const currentStore = storeData.find((s) => String(s.StoreID) === String(storeId));
        if (currentStore) setStoreName(currentStore.StoreName);
      }

    } catch (err) {
      if (isCancelled?.()) return;
      setError(err.message);
    } finally {
      if (!isCancelled?.()) setLoading(false);
    }
  }, [storeId, token]);

  // --- 2. LOAD ONCE A VERIFIED STORE IS KNOWN ---
  // The effect body only starts the async call. All setState happens inside
  // `fetchData`, after awaits, so nothing is set synchronously in the effect.
  useEffect(() => {
    if (!hasToken || storeLoading || !storeId) return undefined;

    let cancelled = false;
    const isCancelled = () => cancelled;

    (async () => {
      await fetchData(isCancelled);
    })();

    return () => {
      cancelled = true;
    };
  }, [hasToken, storeLoading, storeId, fetchData]);

  const closePopup = useCallback(() => setOpenPopup(null), []);

  // --- 3. SAVE MOVEMENT TO BACKEND ---
  const handleSaveMovement = async (productId, quantityChange, type, details) => {
    if (!storeId) return;
    try {
      const payload = { storeId: Number(storeId), productId, type, quantityChange, details };
      // For an adjustment the server expects the new total
      if (type === "Adjustment") {
        const item = stockItems.find((i) => i.id === productId);
        payload.newQuantity = item.onHand + quantityChange;
      }

      const response = await fetch("http://localhost:5000/api/inventory/movement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Failed to update stock");
      }

      closePopup();
      fetchData(); // Refresh table and stats from DB
    } catch (err) {
      alert(err.message);
    }
  };

  // Worked out while rendering, so no state has to be set inside an effect.
  // With no verified store there is nothing to load, so the page is not "loading".
  const pageLoading = storeLoading || (Boolean(storeId) && loading);

  if (!hasToken) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (pageLoading) return <div style={{ padding: '50px' }}>Loading stock...</div>;

  if (!storeId) {
    return (
      <div className="st-layout">
        <Staff_Sidebar alertCount={0} />
        <main className="st-main">
          <div
            role="status"
            style={{ backgroundColor: "#eff6ff", color: "#1e3a8a", padding: "10px", borderRadius: "5px" }}
          >
            {hasNoStores
              ? "You are not assigned to an approved store yet. Ask the store owner to add you."
              : storeError || "Could not load your store."}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="st-layout">
      <Staff_Sidebar alertCount={summary.lowStockProducts} />

      <main className="st-main">
        <header className="st-header">
          <h1 className="st-page-title">Stock</h1>

          <div className="st-header-actions">
            <span className="st-sync">Synced just now</span>

            <div className="st-store-chip">
              <span className="st-avatar st-avatar-sm" aria-hidden="true">
                {getInitials(storeName)}
              </span>
              <span>{storeName}</span>
            </div>

            <button type="button" className="st-btn st-btn-primary" onClick={() => setOpenPopup("in")}>
              Stock in
            </button>
            <button type="button" className="st-btn st-btn-outline" onClick={() => setOpenPopup("out")}>
              Stock out
            </button>
            <button type="button" className="st-btn st-btn-outline" onClick={() => setOpenPopup("adjust")}>
              Adjust stock
            </button>

            <StoreOwner_UserMenu
              name={userName}
              role="Cashier"
              accountPath="/staff/account"
              accountLabel="My account"
              showSettings={false}
            />
          </div>
        </header>

        {error && (
          <div style={{ color: 'red', backgroundColor: '#ffebee', padding: '10px', borderRadius: '5px', marginBottom: '15px' }}>
            {error}
          </div>
        )}

        {/* Summary cards */}
        <section className="st-stats">
          <div className="st-stat-card">
            <p className="st-stat-label">Inventory value</p>
            <p className="st-stat-value">
              R{summary.inventoryValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="st-stat-card">
            <p className="st-stat-label">Low stock products</p>
            <p className="st-stat-value st-stat-value-danger">{summary.lowStockProducts}</p>
          </div>
          <div className="st-stat-card">
            <p className="st-stat-label">Out of stock</p>
            <p className="st-stat-value">{summary.outOfStock}</p>
          </div>
          <div className="st-stat-card">
            <p className="st-stat-label">Today's Date</p>
            <p className="st-stat-value">{summary.lastStockCount}</p>
          </div>
        </section>

        {/* Stock levels table */}
        <section className="st-card">
          <h2 className="st-card-title">Stock levels</h2>

          <div className="st-table-wrapper">
            <table className="st-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>On hand</th>
                  <th>Reorder level</th>
                  <th>Status</th>
                  <th>Last movement</th>
                </tr>
              </thead>
              <tbody>
                {stockItems.length === 0 ? (
                  <tr><td colSpan="5" style={{textAlign: "center", padding: "20px"}}>No products found.</td></tr>
                ) : (
                  stockItems.map((item) => {
                    const status = getStatus(item.onHand, item.reorderLevel);
                    return (
                      <tr key={item.id}>
                        <td>{item.product}</td>
                        <td>{item.onHand}</td>
                        <td>{item.reorderLevel}</td>
                        <td>
                          <span className={`st-status st-status-${status.className}`}>
                            {status.label}
                          </span>
                        </td>
                        <td>{item.lastMovement}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* POPUPS */}
      {openPopup === "in" && (
        <Staff_StockInPopup
          products={stockItems}
          onClose={closePopup}
          onSave={({ productId, quantity }) =>
            handleSaveMovement(productId, quantity, "Stock in", "Stock in by Staff")
          }
        />
      )}

      {openPopup === "out" && (
        <Staff_StockOutPopup
          products={stockItems}
          onClose={closePopup}
          onSave={({ productId, quantity }) =>
            handleSaveMovement(productId, -quantity, "Stock out", "Stock out by Staff")
          }
        />
      )}

      {openPopup === "adjust" && (
        <Staff_StockAdjustmentPopup
          products={stockItems}
          onClose={closePopup}
          onSave={({ productId, quantityAfter }) => {
            const currentItem = stockItems.find(i => i.id === productId);
            const diff = quantityAfter - currentItem.onHand;
            handleSaveMovement(productId, diff, "Adjustment", "Adjustment by Staff");
          }}
        />
      )}
    </div>
  );
};

export default Staff_Stock;