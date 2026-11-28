import { apiFetch, apiUrl } from "../../utils/apiClient.js";
// src/pages/suppliers/SupplierNotifications.jsx
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import "../../Style/components/Supplier/SupplierDashboard.css";
import "../../Style/components/Supplier/SupplierNotifications.css";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "requests", label: "Requests" },
  { key: "orders", label: "Orders" },
  { key: "system", label: "System" },
];

const API_URL = apiUrl("/api/notifications");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const formatTimestamp = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${MONTHS[date.getMonth()]}, ${hour}:${minute}`;
};

const SupplierNotifications = () => {
  const token = localStorage.getItem("token");
  const [notifications, setNotifications] = useState([]);
  const [activeFilter, setActiveFilter] = useState("all");
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState(token ? "" : "Please sign in again to view notifications.");
  const [updatingIds, setUpdatingIds] = useState([]);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const response = await apiFetch(API_URL, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Failed to load notifications.");
        }
        if (active) {
          setNotifications(data.map((notification) => {
            const category = String(notification.Type || "system").toLowerCase();
            return {
              id: notification.NotificationID,
              category: FILTERS.some((filter) => filter.key === category) ? category : "system",
              title: notification.Title,
              message: notification.Message,
              time: formatTimestamp(notification.CreatedAt),
              read: Number(notification.IsRead) === 1,
            };
          }));
        }
      } catch (requestError) {
        if (active) setError(requestError.message || "Failed to load notifications.");
      } finally {
        if (active) setLoading(false);
      }
    };

    if (token) loadNotifications();

    return () => {
      active = false;
    };
  }, [token]);

  const visibleNotifications =
    activeFilter === "all"
      ? notifications
      : notifications.filter((item) => item.category === activeFilter);

  const hasUnread = notifications.some((item) => !item.read);

  const markAllAsRead = async () => {
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/mark-read`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update notifications.");
      setNotifications((items) => items.map((item) => ({ ...item, read: true })));
      window.dispatchEvent(new Event("notifications:updated"));
    } catch (requestError) {
      setError(requestError.message || "Failed to update notifications.");
    }
  };

  const toggleReadState = async (item) => {
    const isRead = !item.read;
    setError("");
    setUpdatingIds((ids) => [...ids, item.id]);
    try {
      const response = await apiFetch(`${API_URL}/${item.id}/read`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isRead }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update notification.");
      setNotifications((items) =>
        items.map((notification) =>
          notification.id === item.id ? { ...notification, read: isRead } : notification
        )
      );
      window.dispatchEvent(new Event("notifications:updated"));
    } catch (requestError) {
      setError(requestError.message || "Failed to update notification.");
    } finally {
      setUpdatingIds((ids) => ids.filter((id) => id !== item.id));
    }
  };

  return (
    <div className="supplier-dashboard-layout">
      <SupplierSidebar />

      <main className="supplier-dashboard-main supplier-notifications">
        <header className="supplier-dashboard-header">
          <h1>Notifications</h1>
          <div className="supplier-dashboard-account">
            <button
              type="button"
              className="supplier-notifications-mark-all"
              onClick={markAllAsRead}
              disabled={!hasUnread}
            >
              Mark all as read
            </button>
            <Link
              to="/supplier/company-profile"
              className="supplier-company-pill"
              aria-label="Tiger Brands Ltd company profile"
            >
              <span className="supplier-company-initials" aria-hidden="true">TB</span>
              <span>Tiger Brands Ltd</span>
            </Link>
            <SupplierUserMenu />
          </div>
        </header>

        <div className="supplier-notifications-filters" role="tablist" aria-label="Filter notifications">
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={activeFilter === filter.key}
              className={`supplier-notifications-filter${activeFilter === filter.key ? " active" : ""}`}
              onClick={() => setActiveFilter(filter.key)}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <section className="supplier-notifications-card" aria-label="Notifications">
          {error && <p className="supplier-notifications-empty" role="alert">{error}</p>}
          {loading ? (
            <p className="supplier-notifications-empty" role="status">Loading notifications...</p>
          ) : visibleNotifications.length === 0 ? (
            <p className="supplier-notifications-empty">No notifications here yet.</p>
          ) : (
            <ul className="supplier-notifications-list">
              {visibleNotifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`supplier-notification${item.read ? "" : " unread"}`}
                    onClick={() => toggleReadState(item)}
                    aria-label={`${item.read ? "Mark unread" : "Mark read"}: ${item.title}`}
                    disabled={updatingIds.includes(item.id)}
                  >
                    <span className="supplier-notification-dot" aria-hidden="true" />
                    <span className="supplier-notification-body">
                      <span className="supplier-notification-title">
                        {item.title}
                        {!item.read && <span className="supplier-visually-hidden"> (unread)</span>}
                      </span>
                      <span className="supplier-notification-message">{item.message}</span>
                    </span>
                    <span className="supplier-notification-time">{item.time}</span>
                    <span className="supplier-notification-read-action">
                      {updatingIds.includes(item.id)
                        ? "Updating..."
                        : item.read ? "Mark unread" : "Mark read"}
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

export default SupplierNotifications;
