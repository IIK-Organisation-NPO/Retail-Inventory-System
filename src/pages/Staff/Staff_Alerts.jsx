import { apiFetch, apiUrl } from "../../utils/apiClient.js";
// src/pages/Staff/Staff_Alerts.jsx
import { useState, useEffect } from "react";
import "../../Style/Staff/Staff_Layout.css";
import "../../Style/Staff/Staff_Alerts.css";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");

// "2026-11-13T09:00:00" -> "13 Nov, 09:00"
const formatTimestamp = (isoString) => {
  if (!isoString) return "";
  const d = new Date(isoString);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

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

const Staff_Alerts = () => {
  // Data State
  const [alerts, setAlerts] = useState([]);
  const [updatingIds, setUpdatingIds] = useState([]);
  const [storeName, setStoreName] = useState("My Store");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const storeId = localStorage.getItem("activeStoreId") || 1;
  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Staff Member";

  // --- 1. FETCH ALERTS FROM BACKEND ---
  useEffect(() => {
    if (!token) return;

    const fetchAlerts = async () => {
      try {
        const headers = { "Authorization": `Bearer ${token}` };

        const response = await apiFetch(apiUrl(`/api/notifications?storeId=${storeId}`), { headers });
        const data = await response.json();

        if (!response.ok) throw new Error(data.message || "Failed to load alerts");

        const formatted = data.map((n) => ({
          id: n.NotificationID,
          type: n.Type,
          title: n.Title,
          message: n.Message,
          timestamp: formatTimestamp(n.CreatedAt),
          read: Number(n.IsRead) === 1
        }));

        setAlerts(formatted);

        const storeRes = await apiFetch(apiUrl(`/api/stores/my-stores`), { headers });
        const storeData = await storeRes.json();
        if (storeRes.ok && storeData.length > 0) {
          const currentStore = storeData.find(s => s.StoreID === Number(storeId));
          if (currentStore) setStoreName(currentStore.StoreName);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchAlerts();
  }, [storeId, token]);

  // --- 2. MARK AS READ HANDLERS ---
  const markAllAsRead = async () => {
    setError("");
    try {
      const response = await apiFetch(apiUrl(`/api/notifications/mark-read?storeId=${storeId}`), {
        method: "PUT",
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to mark alerts as read.");

      setAlerts((current) => current.map((alert) => ({ ...alert, read: true })));
      window.dispatchEvent(new Event("notifications:updated"));
    } catch (err) {
      setError(err.message || "Failed to mark alerts as read.");
    }
  };

  const toggleReadState = async (alert) => {
    const isRead = !alert.read;
    setError("");
    setUpdatingIds((ids) => [...ids, alert.id]);
    try {
      const response = await apiFetch(apiUrl(`/api/notifications/${alert.id}/read?storeId=${storeId}`), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({ isRead }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update alert.");

      setAlerts((current) =>
        current.map((item) => (item.id === alert.id ? { ...item, read: isRead } : item))
      );
      window.dispatchEvent(new Event("notifications:updated"));
    } catch (err) {
      setError(err.message || "Failed to update alert.");
    } finally {
      setUpdatingIds((ids) => ids.filter((id) => id !== alert.id));
    }
  };

  const unreadCount = alerts.filter((alert) => !alert.read).length;

  if (loading) return <div style={{ padding: '50px' }}>Loading alerts...</div>;

  return (
    <div className="st-layout">
      <Staff_Sidebar />

      <main className="st-main">
        <header className="st-header">
          <h1 className="st-page-title">Alerts</h1>

          <div className="st-header-actions">
            <span className="st-sync">Synced just now</span>

            <button
              type="button"
              className="st-btn st-btn-outline"
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
            >
              Mark all as read
            </button>

            <div className="st-store-chip">
              <span className="st-avatar st-avatar-sm" aria-hidden="true">
                {getInitials(storeName)}
              </span>
              <span>{storeName}</span>
            </div>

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

        {/* Alerts list */}
        <section className="st-alerts-card" aria-label="Alerts">
          {alerts.length === 0 ? (
            <p className="st-alerts-empty" style={{ textAlign: "center", padding: "20px" }}>
              You have no alerts.
            </p>
          ) : (
            <ul className="st-alerts-list">
              {alerts.map((alert) => (
                <li key={alert.id}>
                  <button
                    type="button"
                    className={`st-alert${alert.read ? " read" : ""}`}
                    onClick={() => toggleReadState(alert)}
                    disabled={updatingIds.includes(alert.id)}
                    aria-label={`${alert.read ? "Mark unread" : "Mark read"}: ${alert.title}`}
                  >
                    <span
                      className={`st-alert-dot st-alert-dot-${alert.type}`}
                      aria-hidden="true"
                    />
                    <span className="st-alert-body">
                      <span className="st-alert-title">
                        {alert.title}
                        {!alert.read && <span className="st-visually-hidden"> (unread)</span>}
                      </span>
                      <span className="st-alert-message">{alert.message}</span>
                    </span>
                    <span className="st-alert-time">{alert.timestamp}</span>
                    <span className="st-alert-read-action">
                      {updatingIds.includes(alert.id)
                        ? "Updating..."
                        : alert.read ? "Mark unread" : "Mark read"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
};

export default Staff_Alerts;