// src/pages/Store Owner/StoreOwner_Dashboard.jsx
import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList } from "recharts";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_AddStaff_popup from "../../components/Store Owner/StoreOwner_AddStaff_popup";
import StoreOwnerProcurementRequestPopup from "../../components/Store Owner/StoreOwnerProcurementRequestPopup";
import { readStoreLogo } from "../../data/stores";
import { saveStoreOwnerProcurementRequest } from "../../data/storeOwnerProcurement";
import {
  fetchMyStores,
  pickActiveStoreId,
  readActiveStoreId,
  saveActiveStoreId,
} from "../../data/activeStore";
import "../../Style/Store Owner/StoreOwner_Dashboard.css";

const API = "http://localhost:5000/api";

// ---------------------------------------------------------------------------
// The dashboard endpoint (GET /api/owner/dashboard?storeId=...) returns:
//
//   {
//     message: "Welcome back, Sipho!",
//     profile: { fullName, email, storeName },
//     dashboardData: {
//       storeName, storeStatus,
//       stats:   { todaySales, todayTransactions, inventoryValue, productCount,
//                  lowStockCount, openRequests },
//       alerts:  { lowStockCount, newQuotesCount },
//       salesData:  [{ day, amount }],
//       topSelling: [{ product, sold }],
//       lowStock:   [{ product, inStock, reorder, status }],
//       staff:      [{ id, name, surname, mobile, role, status }],
//       procurement:[{ product, myRequest, combinedDemand, status }]
//     }
//   }
//
// Procurement statuses: Open, Quoted, Ordered, Confirmed, Dispatched,
// Delivered, Can't supply, Closed (the same words as the Procurement page).
// ---------------------------------------------------------------------------
const DASHBOARD_PATH = "/owner/dashboard";
const RETRY_DELAY_MS = 800;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const apiGet = async (path, token) => {
  const response = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || "Request failed");
    err.status = response.status;
    throw err;
  }
  return data;
};

const rand = (amount) =>
  "R" +
  Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getInitials = (name) =>
  String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

// "Can't supply" becomes the class "can-t-supply"
const statusSlug = (status) =>
  String(status)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const Dashboard = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  // All hooks live at the top, before any early return.
  const [storeId, setStoreId] = useState(null); // resolved from the user's real stores
  const [dashboard, setDashboard] = useState(null);
  const [stores, setStores] = useState([]);
  const [hasNoStores, setHasNoStores] = useState(false);

  const [loading, setLoading] = useState(Boolean(token));
  const [fetchError, setFetchError] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");

  const [showAddStaff, setShowAddStaff] = useState(false);
  const [showProcurementRequest, setShowProcurementRequest] = useState(false);

  // --- 1. WORK OUT THE STORE, THEN LOAD THE DASHBOARD ---
  // Step 1: get the stores this user really has.
  // Step 2: keep the saved store ID only if it is one of them, otherwise use the first.
  // Step 3: ask for the dashboard. "Store not found" can no longer come from a stale ID.
  const loadAll = useCallback(
    async (isCancelled) => {
      const fetchDashboard = async (id) => {
        const path = `${DASHBOARD_PATH}?storeId=${id}`;
        try {
          return await apiGet(path, token);
        } catch (err) {
          // The ID was just checked against the user's stores, so a 404 or a 5xx here
          // (or a dropped connection while the server restarts) is a hiccup. Retry once.
          const retryable = err.status === 404 || err.status >= 500 || err instanceof TypeError;
          if (!retryable) throw err;
          await wait(RETRY_DELAY_MS);
          return apiGet(path, token);
        }
      };

      try {
        const storeRows = await fetchMyStores(token);
        if (isCancelled?.()) return;

        setStores(storeRows.map((s) => ({ id: String(s.StoreID), name: s.StoreName })));

        const resolvedId = pickActiveStoreId(storeRows, readActiveStoreId());

        if (!resolvedId) {
          saveActiveStoreId("");
          setStoreId(null);
          setDashboard(null);
          setHasNoStores(true);
          setFetchError("");
          return;
        }

        // Fix a stale saved ID so every other page and the switcher agree.
        saveActiveStoreId(resolvedId);
        setStoreId(resolvedId);
        setHasNoStores(false);

        const payload = await fetchDashboard(resolvedId);
        if (isCancelled?.()) return;

        // Unwrap the { message, profile, dashboardData } envelope so the rest
        // of the component can keep reading `data.stats`, `data.salesData`, etc.
        setDashboard(payload.dashboardData || payload);
        setUpdatedAt(
          new Date().toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })
        );
        setFetchError("");
      } catch (err) {
        if (isCancelled?.()) return;
        console.error("Dashboard error:", err);
        setFetchError(
          err.status === 404
            ? "We couldn't load this store's dashboard right now. Please try again."
            : err.message || "Failed to load the dashboard."
        );
      }
    },
    [token]
  );

  // --- 2. LOAD ON MOUNT ---
  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;
    const isCancelled = () => cancelled;

    (async () => {
      await loadAll(isCancelled);
      if (!cancelled) setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [token, loadAll]);

  const handleRetry = async () => {
    setLoading(true);
    await loadAll();
    setLoading(false);
  };

  // --- 3. ADD STAFF ---
  const handleAddStaff = async (member) => {
    const response = await fetch(`${API}/staff`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        storeId: member.storeId || storeId,
        name: member.name,
        surname: member.surname,
        email: member.email,
        mobile: member.mobile,
        gender: member.gender,
        hasDisability: member.hasDisability,
        disabilityType: member.disabilityType,
        role: member.role,
        password: member.code,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      const err = new Error(data.message || "Failed to save staff");
      err.field = data.field;
      throw err;
    }

    setShowAddStaff(false);
    await loadAll();
  };

  // --- 4. SAVE PROCUREMENT REQUEST ---
  // Backend is the single source of truth; refresh so "Open requests"
  // and the network table stay current.
  const handleSaveProcurementRequest = async (request) => {
    await saveStoreOwnerProcurementRequest(request, String(storeId));
    await loadAll();
    return true;
  };

  if (!token) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (loading) return <div style={{ padding: "50px" }}>Loading dashboard...</div>;

  // --- Values used by the page (safe defaults while data is missing) ---
  const data = dashboard || {};
  const stats = {
    todaySales: 0,
    todayTransactions: 0,
    inventoryValue: 0,
    productCount: 0,
    lowStockCount: 0,
    openRequests: 0,
    ...(data.stats || {}),
  };
  const alerts = {
    lowStockCount: stats.lowStockCount,
    newQuotesCount: 0,
    ...(data.alerts || {}),
  };
  const salesData = data.salesData || [];
  const topSelling = data.topSelling || [];
  const lowStock = data.lowStock || [];
  const staff = data.staff || [];
  const procurement = data.procurement || [];

  const avgSale =
    stats.todayTransactions > 0 ? Number(stats.todaySales) / stats.todayTransactions : 0;

  const today = new Date().toLocaleDateString("en-ZA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const storeName = data.storeName || "";
  const storeLogo = storeId ? readStoreLogo(String(storeId)) : null;
  const storeInitials = getInitials(storeName);

  // Only compare mobile when present.
  const isMobileTaken = (mobile) =>
    staff.some((member) => member.mobile && member.mobile === mobile);

  // Server is the single source of truth — one row per request.
  const procurementRows = procurement.map((row, index) => ({
    id: `server-${index}-${row.product}`,
    product: row.product,
    myRequest: row.myRequest,
    combinedDemand: row.combinedDemand,
    status: row.status,
  }));

  return (
    <div className="app-layout">
      <StoreOwnerSidebar />

      <main className="main-content">
        <header className="dashboard-header">
          <div className="header-left">
            <div className="brand-logo-wrap">
              {storeLogo ? (
                <img src={storeLogo} alt={`${storeName} logo`} className="brand-logo" />
              ) : (
                <span className="brand-store-initials" role="img" aria-label={`${storeName} logo`}>
                  {storeInitials}
                </span>
              )}
            </div>
            <div className="header-title">
              <h2>Dashboard</h2>
              <p>{storeName} • {today}</p>
            </div>
          </div>

          <div className="header-right">
            <StoreOwner_StoreSwitcher />
            <span className="sync-status">
              {updatedAt ? `Synced ${updatedAt}` : "Not synced yet"}
            </span>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/store-owner/sell")}
            >
              Record sale
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => navigate("/store-owner/inventory", { state: { openPopup: "in" } })}
            >
              Stock in
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowProcurementRequest(true)}
              disabled={!storeId}
            >
              Request stock
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        {hasNoStores && (
          <div
            style={{
              color: "#1e3a8a",
              backgroundColor: "#eff6ff",
              padding: "10px",
              borderRadius: "5px",
              marginBottom: "15px",
            }}
            role="status"
          >
            You don't have a store yet. Register a store to start using the dashboard.
          </div>
        )}

        {fetchError && (
          <div
            style={{
              color: "red",
              backgroundColor: "#ffebee",
              padding: "10px",
              borderRadius: "5px",
              marginBottom: "15px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
            role="alert"
          >
            <span>{fetchError}</span>
            <button type="button" className="btn-outline" onClick={handleRetry}>
              Retry
            </button>
          </div>
        )}

        <div className="alert-banners">
          {data.storeStatus === "Pending" && (
            <div className="alert alert-info">This store is waiting for admin approval.</div>
          )}
          {alerts.lowStockCount > 0 && (
            <div className="alert alert-danger">
              {alerts.lowStockCount}{" "}
              {alerts.lowStockCount === 1 ? "product is" : "products are"} below the reorder
              level. Review stock
            </div>
          )}
          {alerts.newQuotesCount > 0 && (
            <div className="alert alert-info">
              {alerts.newQuotesCount} new supplier{" "}
              {alerts.newQuotesCount === 1 ? "quote" : "quotes"} received
            </div>
          )}
        </div>

        <div className="stat-cards-grid">
          <div className="stat-card">
            <span className="stat-label">Sales today</span>
            <h3 className="stat-value">{rand(stats.todaySales)}</h3>
            <span className="stat-sub">Today so far</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Transactions today</span>
            <h3 className="stat-value">{stats.todayTransactions}</h3>
            <span className="stat-sub">Avg {rand(avgSale)}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Inventory value</span>
            <h3 className="stat-value">{rand(stats.inventoryValue)}</h3>
            <span className="stat-sub">{stats.productCount} products</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Low stock</span>
            <h3 className={`stat-value${stats.lowStockCount > 0 ? " text-danger" : ""}`}>
              {stats.lowStockCount}
            </h3>
            <span className="stat-sub">Below reorder level</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Open requests</span>
            <h3 className="stat-value">{stats.openRequests}</h3>
            <span className="stat-sub">Procurement network</span>
          </div>
        </div>

        <div className="dashboard-row">
          <div className="card chart-card">
            <div className="card-header">
              <h3>Sales, last 7 days</h3>
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate("/store-owner/sales-history")}
              >
                View sales report
              </button>
            </div>
            <div className="chart-container">
              {salesData.length === 0 ? (
                <p>No sales in the last 7 days.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={salesData} margin={{ top: 25, right: 0, left: 0, bottom: 0 }}>
                    <XAxis
                      dataKey="day"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#6b7280", fontSize: 12 }}
                      dy={10}
                    />
                    <YAxis hide />
                    <Bar dataKey="amount" radius={[4, 4, 0, 0]} barSize={40}>
                      {salesData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={index === salesData.length - 1 ? "#000" : "#d1d5db"}
                        />
                      ))}
                      <LabelList
                        dataKey="amount"
                        position="top"
                        formatter={(value) => `R${Number(value).toLocaleString()}`}
                        fill="#111827"
                        fontSize={10}
                        fontWeight={600}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="card top-selling-card">
            <div className="card-header">
              <h3>Top-selling today</h3>
            </div>
            {topSelling.length === 0 ? (
              <p>No sales recorded today.</p>
            ) : (
              <ul className="top-selling-list">
                {topSelling.map((item) => (
                  <li key={item.product}>
                    <span>{item.product}</span>
                    <strong>{item.sold} sold</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="dashboard-row">
          <div className="card">
            <div className="card-header">
              <h3>Low stock</h3>
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate("/store-owner/inventory")}
              >
                Open inventory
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
                {lowStock.length === 0 ? (
                  <tr>
                    <td colSpan="4">No low-stock products.</td>
                  </tr>
                ) : (
                  lowStock.map((item) => (
                    <tr key={item.product}>
                      <td>{item.product}</td>
                      <td>{item.inStock}</td>
                      <td>{item.reorder}</td>
                      <td>
                        <span
                          className={`status-pill ${
                            item.status === "Out of stock" ? "status-danger" : "status-warning"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="card">
            <div className="card-header">
              <h3>Staff</h3>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setShowAddStaff(true)}
                disabled={!storeId}
              >
                Add staff
              </button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan="3">No staff added yet.</td>
                  </tr>
                ) : (
                  staff.map((member) => (
                    <tr key={member.id}>
                      <td>
                        {member.name} {member.surname}
                      </td>
                      <td>{member.role}</td>
                      <td>
                        <span
                          className={`status-pill ${
                            member.status === "Active" ? "status-neutral" : "status-danger"
                          }`}
                        >
                          {member.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Procurement Network — Kgotso's styling + product-link buttons kept */}
        <div className="card procurement-network-card">
          <div className="card-header procurement-network-header">
            <h3>Procurement network</h3>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setShowProcurementRequest(true)}
              disabled={!storeId}
            >
              New Request
            </button>
          </div>
          <div className="procurement-network-table-scroll">
            <table className="data-table procurement-network-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>My request</th>
                  <th>Combined demand</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {procurementRows.length === 0 ? (
                  <tr>
                    <td colSpan="4">No requests yet.</td>
                  </tr>
                ) : (
                  procurementRows.map((request) => (
                    <tr key={request.id}>
                      <td>
                        <button
                          type="button"
                          className="procurement-network-product"
                          onClick={() => navigate("/store-owner/procurement")}
                        >
                          {request.product}
                        </button>
                      </td>
                      <td>{request.myRequest}</td>
                      <td>{request.combinedDemand}</td>
                      <td>
                        <span
                          className={`status-pill procurement-network-status status-${statusSlug(
                            request.status
                          )}`}
                        >
                          {request.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {showAddStaff && storeId && (
        <StoreOwner_AddStaff_popup
          stores={stores}
          defaultStoreId={String(storeId)}
          isMobileTaken={isMobileTaken}
          onSave={handleAddStaff}
          onClose={() => setShowAddStaff(false)}
        />
      )}
      {showProcurementRequest && storeId && (
        <StoreOwnerProcurementRequestPopup
          onClose={() => setShowProcurementRequest(false)}
          onSave={handleSaveProcurementRequest}
        />
      )}
    </div>
  );
};

export default Dashboard;