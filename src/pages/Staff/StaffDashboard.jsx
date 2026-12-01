// src/pages/Staff/StaffDashboard.jsx
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";

import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import {
  StockAdjustmentPopup,
  StockInPopup,
  StockOutPopup,
} from "../../components/Store Owner/StoreOwner_StockIn_popup";

import "../../Style/Staff/StaffDashboard.css";

const StaffDashboard = () => {
  const navigate = useNavigate();
  const userName = localStorage.getItem("userName") || "Staff Member";
  const token = localStorage.getItem("token");
  
  // State
  const [storeId, setStoreId] = useState("");
  const [products, setProducts] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [stats, setStats] = useState({ salesToday: 0, transactionsToday: 0, lowStock: 0 });
  const [error, setError] = useState(token ? "" : "Please log in again.");
  const [openPopup, setOpenPopup] = useState(null);

  // Resolve the staff member's assigned store before requesting store data.
  useEffect(() => {
    let cancelled = false;

    const fetchAssignedStore = async () => {
      if (!token) {
        setError("Please log in again.");
        return;
      }

      try {
        const response = await fetch("http://localhost:5000/api/stores/my-stores", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.message || "Failed to load your assigned store.");
        }
        if (!Array.isArray(data)) {
          throw new Error("The assigned stores response was invalid.");
        }

        const validStores = data.filter((store) => (
          store &&
          Number.isInteger(Number(store.StoreID)) &&
          Number(store.StoreID) > 0
        ));
        const savedStoreId = localStorage.getItem("activeStoreId") || "";
        const selectedStore = validStores.find((store) => String(store.StoreID) === savedStoreId) || validStores[0];

        if (!selectedStore) {
          if (cancelled) return;
          localStorage.removeItem("activeStoreId");
          setStoreId("");
          setError("No active, approved store is assigned to this staff account. Contact your store owner or administrator.");
          return;
        }

        if (cancelled) return;
        const selectedStoreId = String(selectedStore.StoreID);
        localStorage.setItem("activeStoreId", selectedStoreId);
        setStoreId(selectedStoreId);
        setError("");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load your assigned store.");
        }
      }
    };

    fetchAssignedStore();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // --- 1. FETCH DATA (Products + Sales) ---
  const fetchData = useCallback(async () => {
    if (!token || !storeId) return;
    
    try {
      setError("");
      const headers = { Authorization: `Bearer ${token}` };

      // Fetch Products
      const prodRes = await fetch(`http://localhost:5000/api/products?storeId=${encodeURIComponent(storeId)}`, { headers });
      const prodData = await prodRes.json();
      if (!prodRes.ok) throw new Error(prodData.message || "Failed to load products");

      const formattedProducts = prodData.map((product) => ({
        id: product.ProductID,
        product: product.Name,
        price: Number(product.SellingPrice),
        onHand: product.OnHand,
        reorder: product.ReorderLevel,
        barcode: product.Barcode,
      }));
      setProducts(formattedProducts);

      let lowCount = formattedProducts.filter((p) => p.onHand <= p.reorder).length;

      // Fetch Sales History
      const salesRes = await fetch(`http://localhost:5000/api/sales/history?storeId=${encodeURIComponent(storeId)}`, { headers });
      const salesData = await salesRes.json();
      
      let todaySales = 0;
      let todayTransactions = 0;
      
      if (salesRes.ok) {
        const todayStr = new Date().toISOString().split('T')[0];
        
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
            total: `R${Number(s.total).toFixed(2)}`
          };
        });

        setRecentSales(formattedSales.slice(0, 5)); // Show last 5
      }

      setStats({
        salesToday: todaySales,
        transactionsToday: todayTransactions,
        lowStock: lowCount
      });

    } catch (err) {
      setError(err.message);
    }
  }, [storeId, token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- 2. HANDLE RECORD SALE ---
  const handleRecordSale = async (sale) => {
    const response = await fetch("http://localhost:5000/api/sales", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        storeId,
        paymentMethod: sale.payment,
        amountPaid: sale.amountPaid, // CRITICAL: Backend requires this
        items: sale.items.map((item) => ({
          productId: item.productId,
          price: item.price,
          quantity: item.qty,
        })),
      }),
    });
    
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Failed to record sale");
    
    setOpenPopup(null);
    fetchData(); // Refresh stock levels and sales table instantly
  };

  // --- 3. HANDLE STOCK MOVEMENTS ---
  const handleSaveMovement = async (productId, quantityChange, type, details) => {
    const response = await fetch("http://localhost:5000/api/inventory/movement", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ storeId, productId, type, quantityChange, details }),
    });
    
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Failed to update stock");
    
    setOpenPopup(null);
    fetchData(); // Refresh stock levels instantly
  };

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
            <span className="sync-status">Synced just now</span>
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
          <div style={{ color: 'red', backgroundColor: '#ffebee', padding: '10px', borderRadius: '5px', marginBottom: '15px' }}>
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

        {/* Middle Row: Low Stock & Recent Sales (Now perfectly side-by-side) */}
        <div className="staff-row-2-col">
          
          {/* Card 1: Low Stock */}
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
                {products.filter(p => p.onHand <= p.reorder).slice(0, 5).map((p) => (
                  <tr key={p.id}>
                    <td>{p.product}</td>
                    <td>{p.onHand}</td>
                    <td>{p.reorder}</td>
                    <td>
                      <span className={`status-pill ${p.onHand === 0 ? 'status-danger' : 'status-warning'}`}>
                        {p.onHand === 0 ? "Out of stock" : "Low"}
                      </span>
                    </td>
                  </tr>
                ))}
                {products.filter(p => p.onHand <= p.reorder).length === 0 && (
                  <tr><td colSpan="4" style={{ textAlign: "center" }}>All stock is healthy!</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Card 2: Recent Sales */}
          <div className="card">
            <div className="card-header">
              <h3>My recent sales</h3>
              <button type="button" className="btn-outline" onClick={() => navigate("/staff/sales-history")}>
                Sales history
              </button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.length === 0 ? (
                  <tr><td colSpan="4" style={{ textAlign: "center" }}>No recent sales.</td></tr>
                ) : (
                  recentSales.map((sale) => (
                    <tr key={sale.id}>
                      <td>{sale.time}</td>
                      <td>{sale.items}</td>
                      <td>{sale.payment}</td>
                      <td>{sale.total}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

        </div>

      </main>
      {openPopup === "in" && (
        <StockInPopup
          products={products}
          onSave={({ productId, quantity, supplier }) => handleSaveMovement(productId, quantity, "Stock in", supplier)}
          onClose={() => setOpenPopup(null)}
        />
      )}
      {openPopup === "out" && (
        <StockOutPopup
          products={products}
          onSave={({ productId, quantity, reason }) => handleSaveMovement(productId, -quantity, "Stock out", reason)}
          onClose={() => setOpenPopup(null)}
        />
      )}
      {openPopup === "adjust" && (
        <StockAdjustmentPopup
          products={products}
          onSave={({ productId, quantityBefore, quantityAfter, reason }) => {
            const diff = quantityAfter - quantityBefore;
            handleSaveMovement(productId, diff, "Adjustment", `${reason} (was ${quantityBefore})`);
          }}
          onClose={() => setOpenPopup(null)}
        />
      )}
    </div>
  );
};

export default StaffDashboard;