// src/pages/Staff/StaffDashboard.jsx
import { useState, useEffect } from "react";
import { useNavigate, Navigate } from "react-router-dom";

import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_RecordSale_popup from "../../components/Store Owner/StoreOwner_RecordSale_popup";
import {
  StockAdjustmentPopup,
  StockInPopup,
  StockOutPopup,
} from "../../components/Store Owner/StoreOwner_StockIn_popup";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import useOnlineStatus from "../../utils/useOnlineStatus";
import useActiveStore from "../../hooks/useActiveStore";

// Styles
import "../../Style/Staff/StaffDashboard.css";

const StaffDashboard = () => {
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [selectedSale, setSelectedSale] = useState(null);
  const [storeName, setStoreName] = useState("");

  // The active store is checked against the stores this staff member is assigned to
  const {
    storeId,
    loading: storeLoading,
    hasNoStores,
    error: storeError,
  } = useActiveStore();

  // State
  const [products, setProducts] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [stats, setStats] = useState({ salesToday: 0, transactionsToday: 0, lowStock: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openPopup, setOpenPopup] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0); // bump this to re-fetch

  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Staff Member";

  // Treat missing / placeholder tokens as "not logged in"
  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  // Store name for the receipt
  useEffect(() => {
    if (!hasToken || !storeId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("http://localhost:5000/api/stores/my-stores", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok || cancelled) return;
        const match = data.find((s) => String(s.StoreID) === String(storeId));
        if (match) setStoreName(match.StoreName);
      } catch (err) {
        console.error("Load store name error:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, storeId, token]);

  // --- 1. FETCH DATA ON LOAD (and on refreshKey change) ---
  // Waits for a verified store ID. State is only set after the data arrives.
  useEffect(() => {
    if (!hasToken || storeLoading || !storeId) return undefined;

    let cancelled = false;

    const load = async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };

        // Fetch Products
        const prodRes = await fetch(`http://localhost:5000/api/products?storeId=${storeId}`, { headers });
        const prodData = await prodRes.json();

        if (!prodRes.ok) {
          throw new Error(prodData.message || `Failed to load products (Status: ${prodRes.status})`);
        }

        if (cancelled) return;
        setError("");

        let lowCount = 0;
        const formattedProds = prodData.map((p) => {
          if (p.OnHand <= p.ReorderLevel) lowCount++;
          return {
            id: p.ProductID,
            // Show the unit, e.g. "Fanta Orange drink · 2l"
            product: p.UnitName || p.Unit ? `${p.Name} · ${p.UnitName || p.Unit}` : p.Name,
            price: Number(p.SellingPrice),
            onHand: p.OnHand,
            reorder: p.ReorderLevel,
            barcode: p.Barcode,
          };
        });
        setProducts(formattedProds);

        // Fetch Sales History
        const salesRes = await fetch(`http://localhost:5000/api/sales/history?storeId=${storeId}`, { headers });
        const salesData = await salesRes.json();

        if (!salesRes.ok) {
          throw new Error(salesData.message || `Failed to load sales (Status: ${salesRes.status})`);
        }

        if (cancelled) return;

        let todaySales = 0;
        let todayTransactions = 0;
        const now = new Date(); // this device's date, not UTC
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

        const formattedSales = salesData.map((s) => {
          if (s.date === todayStr) {
            todaySales += Number(s.total);
            todayTransactions++;
          }
          return {
            id: s.id,
            date: s.date,
            time: s.time,
            items: s.itemsText,
            payment: s.payment,
            total: `R${Number(s.total).toFixed(2)}`,
            raw: s, // everything needed for the receipt
          };
        });

        setRecentSales(formattedSales.slice(0, 5));

        setStats({
          salesToday: todaySales,
          transactionsToday: todayTransactions,
          lowStock: lowCount,
        });
      } catch (err) {
        if (cancelled) return;
        console.error("Dashboard Error:", err);
        setError(err.message || "Failed to load dashboard data.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [hasToken, storeLoading, storeId, token, refreshKey]);

  const refresh = () => setRefreshKey((k) => k + 1);

  const openReceipt = (sale) => {
    const total = Number(sale.total);
    const amountPaid = Number(sale.amountPaid ?? total);
    setSelectedSale({
      saleId: sale.id,
      items: sale.items.map((item) => ({
        productId: item.productId,
        product: item.name,
        qty: item.quantity,
        price: item.price,
      })),
      total,
      payment: sale.payment,
      cashPaid: sale.payment === "Cash" ? total : 0,
      cardPaid: sale.payment === "Card" ? total : 0,
      cashReceived: sale.payment === "Cash" ? amountPaid : 0,
      change: sale.payment === "Cash" ? Math.max(amountPaid - total, 0) : 0,
      cashier: sale.cashier,
      storeName: storeName || "Store",
      storeId: Number(storeId),
      recordedAt: new Date(`${sale.date}T${sale.time}`),
    });
  };

  // --- 2. HANDLE RECORD SALE ---
  const handleRecordSale = async (sale) => {
    try {
      const payload = {
        storeId: Number(storeId),
        paymentMethod: sale.payment,
        items: sale.items.map((item) => ({
          productId: item.productId,
          price: item.price,
          quantity: item.qty,
        })),
      };

      const response = await fetch("http://localhost:5000/api/sales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to save sale");

      setOpenPopup(null);
      refresh();
    } catch (err) {
      alert(err.message);
    }
  };

  // --- 3. HANDLE STOCK MOVEMENTS ---
  const handleSaveMovement = async (productId, quantityChange, type, details, newQuantity) => {
    try {
      const payload = {
        storeId: Number(storeId),
        productId,
        type,
        quantityChange,
        details,
        newQuantity,
      };

      const response = await fetch("http://localhost:5000/api/inventory/movement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update stock");

      setOpenPopup(null);
      refresh();
    } catch (err) {
      alert(err.message);
    }
  };

  // Worked out while rendering, so no state has to be set inside an effect.
  // With no verified store there is nothing to load, so the page is not "loading".
  const pageLoading = storeLoading || (Boolean(storeId) && loading);

  // Redirect declaratively — no setState in effect, no cascading render
  if (!hasToken) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (pageLoading) return <div style={{ padding: "50px" }}>Loading Dashboard...</div>;

  if (!storeId) {
    return (
      <div className="app-layout">
        <Staff_Sidebar alertCount={0} />
        <main className="main-content">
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
    <div className="app-layout">
      <Staff_Sidebar alertCount={stats.lowStock} />

      <main className="main-content">
        {/* Page Header */}
        <header className="page-header">
          <div>
            <h1 className="page-title">Home</h1>
          </div>

          <div className="header-actions">
            <span className="sync-status">{online ? "Live" : "Offline"}</span>
            <StoreOwner_StoreSwitcher readOnly />
            <StoreOwner_UserMenu
              name={userName}
              role="Staff"
              accountPath="/staff/account"
              accountLabel="My account"
              showSettings={false}
            />
          </div>
        </header>

        {/* Error Message Display */}
        {error && (
          <div
            style={{
              color: "red",
              backgroundColor: "#ffebee",
              padding: "10px",
              borderRadius: "5px",
              marginBottom: "15px",
            }}
          >
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Action Buttons Row */}
        <div className="staff-action-buttons">
          <button type="button" className="btn-primary" onClick={() => navigate("/staff/sell")}>Record sale</button>
          <button type="button" className="btn-outline" onClick={() => setOpenPopup("in")}>Stock in</button>
          <button type="button" className="btn-outline" onClick={() => setOpenPopup("out")}>Stock out</button>
          <button type="button" className="btn-outline" onClick={() => setOpenPopup("adjust")}>Adjust stock</button>
        </div>

        {/* Alert Banner */}
        {stats.lowStock > 0 && (
          <div className="alert-banner-danger">
            {stats.lowStock} products are below their reorder level. Review stock
          </div>
        )}

        {/* Top Stat Cards */}
        <div className="staff-stats-grid">
          <div className="stat-card">
            <span className="stat-label">My sales today</span>
            <h3 className="stat-value">R{stats.salesToday.toFixed(2)}</h3>
          </div>
          <div className="stat-card">
            <span className="stat-label">My transactions today</span>
            <h3 className="stat-value">{stats.transactionsToday}</h3>
          </div>
          <div className="stat-card">
            <span className="stat-label">Low stock</span>
            <h3 className="stat-value text-danger">{stats.lowStock}</h3>
          </div>
        </div>

        {/* Middle Row: Low Stock */}
        <div className="staff-row-2-col">
          <div className="card">
            <div className="card-header">
              <h3>Low stock</h3>
              <button type="button" className="btn-outline" onClick={() => navigate("/staff/stock")}>
                Open stock
              </button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>In stock</th>
                  <th>Reorder</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {products
                  .filter((p) => p.onHand <= p.reorder)
                  .slice(0, 5)
                  .map((p) => (
                    <tr key={p.id}>
                      <td>{p.product}</td>
                      <td>{p.onHand}</td>
                      <td>{p.reorder}</td>
                      <td>
                        <span className={`status-pill ${p.onHand === 0 ? "status-danger" : "status-warning"}`}>
                          {p.onHand === 0 ? "Out of stock" : "Low"}
                        </span>
                      </td>
                    </tr>
                  ))}
                {products.filter((p) => p.onHand <= p.reorder).length === 0 && (
                  <tr>
                    <td colSpan="4" style={{ textAlign: "center" }}>
                      All stock is healthy!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <section className="card staff-recent-sales">
          <div className="card-header">
            <h3>My recent sales</h3>
            <button type="button" className="btn-outline" onClick={() => navigate("/staff/sales-history")}>
              Sales history
            </button>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Time</th>
                <th>Sale ID</th>
                <th>Payment</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {recentSales.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center" }}>
                    No sales recorded yet.
                  </td>
                </tr>
              ) : (
                recentSales.map((sale) => (
                  <tr key={sale.id}>
                    <td>{sale.date}</td>
                    <td>{sale.time}</td>
                    <td>
                      <button
                        type="button"
                        className="staff-recent-sale-id"
                        onClick={() => openReceipt(sale.raw)}
                      >
                        #{sale.id}
                      </button>
                    </td>
                    <td>{sale.payment}</td>
                    <td>
                      <strong>{sale.total}</strong>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </main>

      {/* --- POPUPS --- */}
      {selectedSale && (
        <SaleReceiptPopup
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
          onUpdateSale={() => {
            const saleId = selectedSale.saleId;
            setSelectedSale(null);
            navigate(`/store-owner/sales-history/${encodeURIComponent(saleId)}/update`);
          }}
        />
      )}
      {openPopup === "sale" && (
        <StoreOwner_RecordSale_popup
          products={products}
          onComplete={handleRecordSale}
          onClose={() => setOpenPopup(null)}
        />
      )}
      {openPopup === "in" && (
        <StockInPopup
          products={products}
          onSave={({ productId, quantity, supplier }) =>
            handleSaveMovement(productId, quantity, "Stock in", supplier)
          }
          onClose={() => setOpenPopup(null)}
        />
      )}
      {openPopup === "out" && (
        <StockOutPopup
          products={products}
          onSave={({ productId, quantity, reason }) =>
            handleSaveMovement(productId, -quantity, "Stock out", reason)
          }
          onClose={() => setOpenPopup(null)}
        />
      )}
      {openPopup === "adjust" && (
        <StockAdjustmentPopup
          products={products}
          onSave={({ productId, quantityBefore, quantityAfter, reason }) => {
            const diff = quantityAfter - quantityBefore;
            handleSaveMovement(productId, diff, "Adjustment", reason, quantityAfter);
          }}
          onClose={() => setOpenPopup(null)}
        />
      )}
    </div>
  );
};

export default StaffDashboard;