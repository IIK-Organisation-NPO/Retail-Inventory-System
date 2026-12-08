import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList } from "recharts";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_AddStaff_popup from "../../components/Store Owner/StoreOwner_AddStaff_popup";
import StoreOwnerProcurementRequestPopup from "../../components/Store Owner/StoreOwnerProcurementRequestPopup";
import { readStoreLogo } from "../../data/stores";
import formatRand from "../../utils/formatRand";
import "../../Style/Store Owner/StoreOwner_Dashboard.css";

const API = "http://localhost:5000/api";
const getStoreLogo = (storeId, hasLogo) => {
  const cachedLogo = readStoreLogo(storeId);
  return cachedLogo || (hasLogo
    ? `${API}/stores/${encodeURIComponent(storeId)}/logo`
    : "");
};
const DEFAULT_STATS = {
  todaySales: 0,
  todayTransactions: 0,
  inventoryValue: 0,
  productCount: 0,
  lowStockCount: 0,
  openRequests: 0,
};
const DEFAULT_ALERTS = { lowStockCount: 0, newQuotesCount: 0 };

const apiGet = async (path, token) => {
  const response = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}.`);
  }
  return data;
};

const apiPost = async (path, body, token) => {
  const response = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}.`);
  }
  return data;
};

const Dashboard = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem("token");
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState(() => localStorage.getItem("activeStoreId") || "");
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [addedStaff, setAddedStaff] = useState([]);
  const [storeLogo, setStoreLogo] = useState("");
  const [failedLogoSource, setFailedLogoSource] = useState("");
  const [storesLoaded, setStoresLoaded] = useState(false);
  const [showProcurementRequest, setShowProcurementRequest] = useState(false);
  
  // Used to trigger a fresh fetch of dashboard data (e.g. after submitting a procurement request)
  const [dashboardReloadKey, setDashboardReloadKey] = useState(0);
  
  const selectedStore = stores.find((store) => String(store.id) === String(storeId)) || {
    id: storeId,
    name: dashboard?.storeName || "My Store",
  };
  const storeInitials = selectedStore.name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    if (!token) {
      navigate("/login/store-owner-staff", { replace: true });
      return undefined;
    }

    let cancelled = false;
    const loadStores = async () => {
      try {
        const data = await apiGet("/stores/my-stores", token);
        if (!Array.isArray(data)) throw new Error("The stores response was invalid.");
        const list = data.map((store) => ({
          id: String(store.StoreID),
          name: store.StoreName,
          hasLogo: Boolean(store.LogoFileName),
        }));
        if (cancelled) return;
        setStores(list);
        if (list.length === 0) {
          setStoreId("");
          setDashboard(null);
          setFetchError("You have no stores yet. Register a store to see your dashboard.");
          setLoading(false);
          setStoresLoaded(true);
          return;
        }

        const savedId = localStorage.getItem("activeStoreId");
        const chosenId = list.some((store) => store.id === savedId) ? savedId : list[0].id;
        const chosenStore = list.find((store) => store.id === chosenId);
        localStorage.setItem("activeStoreId", chosenId);
        setStoreId(chosenId);
        setStoreLogo(getStoreLogo(chosenId, chosenStore?.hasLogo));
        setStoresLoaded(true);
      } catch (err) {
        if (!cancelled) {
          setStoreId("");
          setDashboard(null);
          setFetchError(err.message || "Could not load your stores.");
          setLoading(false);
          setStoresLoaded(true);
        }
      }
    };

    loadStores();
    return () => {
      cancelled = true;
    };
  }, [token, navigate]);

  useEffect(() => {
    if (!storesLoaded || !storeId || !token) return undefined;
    let cancelled = false;
    const loadDashboard = async () => {
      setLoading(true);
      try {
        const data = await apiGet(`/owner/dashboard?storeId=${encodeURIComponent(storeId)}`, token);
        if (!cancelled) {
          const dashboardData = data && data.dashboardData;
          if (
            !dashboardData ||
            typeof dashboardData !== "object" ||
            Array.isArray(dashboardData) ||
            !dashboardData.stats ||
            typeof dashboardData.stats !== "object" ||
            Array.isArray(dashboardData.stats)
          ) {
            throw new Error("Dashboard data is missing or invalid in the server response.");
          }

          setDashboard({
            ...dashboardData,
            stats: { ...DEFAULT_STATS, ...dashboardData.stats },
            alerts: { ...DEFAULT_ALERTS, ...dashboardData.alerts },
            salesData: Array.isArray(dashboardData.salesData) ? dashboardData.salesData : [],
            topSelling: Array.isArray(dashboardData.topSelling) ? dashboardData.topSelling : [],
            lowStock: Array.isArray(dashboardData.lowStock) ? dashboardData.lowStock : [],
            procurement: Array.isArray(dashboardData.procurement) ? dashboardData.procurement : [],
            staff: Array.isArray(dashboardData.staff) ? dashboardData.staff : [],
          });
          setFetchError("");
          const currentStore = stores.find((store) => store.id === String(storeId));
          setStoreLogo(getStoreLogo(storeId, currentStore?.hasLogo));
        }
      } catch (err) {
        if (!cancelled) setFetchError(err.message || "Could not load the dashboard.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [stores, storesLoaded, storeId, token, dashboardReloadKey]);

  if (!token) return null;
  if (loading && !dashboard) {
    return (
      <div className="app-layout">
        <StoreOwnerSidebar />
        <main className="main-content"><p>Loading your dashboard...</p></main>
      </div>
    );
  }
  if (!dashboard) {
    return (
      <div className="app-layout">
        <StoreOwnerSidebar />
        <main className="main-content">
          <div className="alert alert-danger">{fetchError || "Could not load the dashboard."}</div>
        </main>
      </div>
    );
  }

  const stats = { ...DEFAULT_STATS, ...dashboard.stats };
  const alerts = { ...DEFAULT_ALERTS, ...dashboard.alerts };
  const salesData = Array.isArray(dashboard.salesData) ? dashboard.salesData : [];
  const topSelling = Array.isArray(dashboard.topSelling) ? dashboard.topSelling : [];
  const lowStock = Array.isArray(dashboard.lowStock) ? dashboard.lowStock : [];
  const procurement = Array.isArray(dashboard.procurement) ? dashboard.procurement : [];
  const staff = [...(dashboard.staff || []), ...addedStaff];
  const avgSale = stats.todayTransactions > 0 ? stats.todaySales / stats.todayTransactions : 0;
  const today = new Date().toLocaleDateString("en-ZA", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  const isMobileTaken = (mobile) => staff.some((member) => member.mobile === mobile);

  // --- REAL PROCUREMENT REQUEST SUBMISSION ---
  const handleSubmitProcurementRequest = async (request) => {
    try {
      await apiPost(
        "/procurement/request",
        {
          productId: request.productId,
          quantity: request.quantity,
          unitOfMeasure: request.unitOfMeasure || "units",
        },
        token
      );

      // Refresh dashboard so the new request appears in the procurement table
      setDashboardReloadKey((key) => key + 1);
      return true;
    } catch (err) {
      alert(err.message || "Failed to submit procurement request.");
      return false;
    }
  };

  return (
    <div className="app-layout">
      {/* Sidebar Component */}
      <StoreOwnerSidebar />

      <main className="main-content">

        {/* Top Header */}
        <header className="dashboard-header">
          <div className="header-left">
            <div className="brand-logo-wrap">
              {storeLogo && failedLogoSource !== storeLogo ? (
                <img
                  src={storeLogo}
                  alt={`${selectedStore.name} logo`}
                  className="brand-logo"
                  onError={() => setFailedLogoSource(storeLogo)}
                />
              ) : (
                <span className="brand-store-initials" role="img" aria-label={`${selectedStore.name} logo`}>
                  {storeInitials}
                </span>
              )}
            </div>
            <div className="header-title">
              <h2>Dashboard</h2>
              <p>{selectedStore.name} • {today}</p>
            </div>
          </div>

          <div className="header-right">
            <StoreOwner_StoreSwitcher
              onChange={(store) => {
                setStoreId(String(store.id));
                setStoreLogo(getStoreLogo(store.id, store.hasLogo));
              }}
            />
            <span className="sync-status">Synced 2 min ago</span>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/store-owner/sell", { state: { storeId } })}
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
            >
              Request stock
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        {fetchError && (
          <div className="alert alert-danger" role="alert">
            {fetchError}
          </div>
        )}

        {/* Alert Banners (only shown when there is something to say) */}
        <div className="alert-banners">
          {dashboard.storeStatus === "Pending" && (
            <div className="alert alert-info">This store is waiting for admin approval.</div>
          )}
          {alerts.lowStockCount > 0 && (
            <div className="alert alert-danger">
              {alerts.lowStockCount} {alerts.lowStockCount === 1 ? "product is" : "products are"} below the reorder level. Review stock
            </div>
          )}
          {alerts.newQuotesCount > 0 && (
            <div className="alert alert-info">
              {alerts.newQuotesCount} new supplier {alerts.newQuotesCount === 1 ? "quote" : "quotes"} received
            </div>
          )}
        </div>

        {/* Stat Cards Row */}
        <div className="stat-cards-grid">
          <div className="stat-card">
            <span className="stat-label">Sales today</span>
            <h3 className="stat-value">{formatRand(stats.todaySales)}</h3>
            <span className="stat-sub">Today so far</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Transactions today</span>
            <h3 className="stat-value">{stats.todayTransactions}</h3>
            <span className="stat-sub">Avg {formatRand(avgSale)}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Inventory value</span>
            <h3 className="stat-value">{formatRand(stats.inventoryValue)}</h3>
            <span className="stat-sub">{stats.productCount} products</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Low stock</span>
            <h3 className={`stat-value${stats.lowStockCount > 0 ? " text-danger" : ""}`}>{stats.lowStockCount}</h3>
            <span className="stat-sub">Below reorder level</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Open requests</span>
            <h3 className="stat-value">{stats.openRequests}</h3>
            <span className="stat-sub">Procurement network</span>
          </div>
        </div>

        {/* Middle Row: Chart & Top Selling */}
        <div className="dashboard-row">
          <div className="card chart-card">
            <div className="card-header">
              <h3>Sales, last 7 days</h3>
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate("/store-owner/sell")}
              >
                View sales report
              </button>
            </div>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesData} margin={{ top: 25, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#6b7280", fontSize: 12 }} dy={10} />
                  <YAxis hide />
                  <Bar dataKey="amount" radius={[4, 4, 0, 0]} barSize={40}>
                    {salesData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === salesData.length - 1 ? "#000" : "#d1d5db"} />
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

        {/* Bottom Row: Low Stock & Staff */}
        <div className="dashboard-row">
          <div className="card">
            <div className="card-header">
              <h3>Low stock</h3>
              <button type="button" className="btn-outline" onClick={() => navigate("/store-owner/inventory")}>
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
                  <tr><td colSpan="4">No low-stock products.</td></tr>
                ) : (
                  lowStock.map((item) => (
                    <tr key={item.product}>
                      <td>{item.product}</td>
                      <td>{item.inStock}</td>
                      <td>{item.reorder}</td>
                      <td>
                        <span className={`status-pill ${item.status === "Out of stock" ? "status-danger" : "status-warning"}`}>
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
              <button type="button" className="btn-outline" onClick={() => setShowAddStaff(true)}>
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
                  <tr><td colSpan="3">No staff added yet.</td></tr>
                ) : (
                  staff.map((member) => (
                    <tr key={member.id}>
                      <td>{member.name} {member.surname}</td>
                      <td>{member.role}</td>
                      <td>
                        <span className={`status-pill ${member.status === "Active" ? "status-neutral" : "status-danger"}`}>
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

        {/* Procurement Network */}
        <div className="card">
          <div className="card-header">
            <h3>Procurement network</h3>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setShowProcurementRequest(true)}
            >
              New Request
            </button>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>My request</th>
                <th>Combined demand</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {procurement.length === 0 ? (
                <tr><td colSpan="4">No requests yet.</td></tr>
              ) : (
                procurement.map((row) => (
                  <tr key={row.product}>
                    <td>{row.product}</td>
                    <td>{row.myRequest}</td>
                    <td>{row.combinedDemand}</td>
                    <td><span className="status-pill status-neutral">{row.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

      </main>

      {showAddStaff && (
        <StoreOwner_AddStaff_popup
          stores={stores}
          defaultStoreId={storeId}
          isMobileTaken={isMobileTaken}
          onSave={(member) => setAddedStaff((current) => [
            ...current,
            { ...member, id: Date.now(), status: "Active" },
          ])}
          onClose={() => setShowAddStaff(false)}
        />
      )}

      {showProcurementRequest && (
        <StoreOwnerProcurementRequestPopup
          onClose={() => setShowProcurementRequest(false)}
          onSave={handleSubmitProcurementRequest}
        />
      )}
    </div>
  );
};

export default Dashboard;