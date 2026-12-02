// src/pages/suppliers/SupplierNotifications.jsx
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import { notifySupplierNotificationsChanged } from "../../hooks/useUnreadSupplierNotifications";
import "../../Style/components/Supplier/SupplierDashboard.css";
import "../../Style/components/Supplier/SupplierNotifications.css";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "requests", label: "Requests" },
  { key: "orders", label: "Orders" },
  { key: "application", label: "Application" },
  { key: "system", label: "System" },
];

const SupplierNotifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [activeFilter, setActiveFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // --- 1. FETCH REAL NOTIFICATIONS FROM BACKEND ---
  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
        const response = await fetch("http://localhost:5000/api/supplier/notifications", {
          headers: { Authorization: `Bearer ${token}` }
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to load notifications.");

        setNotifications(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchNotifications();
  }, []);

  // --- 2. FILTERING ---
  const visibleNotifications =
    activeFilter === "all"
      ? notifications
      : notifications.filter((item) => item.category === activeFilter);

  const hasUnread = notifications.some((item) => !item.read);

  // --- 3. HANDLE MARK AS READ (SINGLE) ---
  const markAsRead = async (id) => {
    const previousReadState = notifications.find((item) => item.id === id)?.read ?? false;

    // Optimistic UI update: instantly show it as read in the UI
    setNotifications((items) =>
      items.map((item) => (item.id === id ? { ...item, read: true } : item))
    );

    try {
      const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
      const response = await fetch(`http://localhost:5000/api/supplier/notifications/${id}/read`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) throw new Error("Failed to mark notification as read.");
      notifySupplierNotificationsChanged();
    } catch (err) {
      setNotifications((items) =>
        items.map((item) => (item.id === id ? { ...item, read: previousReadState } : item))
      );
      console.error("Failed to mark notification as read:", err);
    }
  };

  // --- 4. HANDLE MARK ALL AS READ ---
  const markAllAsRead = async () => {
    const unreadIds = new Set(notifications.filter((item) => !item.read).map((item) => item.id));

    // Optimistic UI update
    setNotifications((items) => items.map((item) => ({ ...item, read: true })));

    try {
      const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
      const response = await fetch("http://localhost:5000/api/supplier/notifications/read-all", {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) throw new Error("Failed to mark notifications as read.");
      notifySupplierNotificationsChanged();
    } catch (err) {
      setNotifications((items) =>
        items.map((item) => (unreadIds.has(item.id) ? { ...item, read: false } : item))
      );
      console.error("Failed to mark all notifications as read:", err);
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
              disabled={!hasUnread || loading}
            >
              Mark all as read
            </button>
            <Link
              to="/supplier/company-profile"
              className="supplier-company-pill"
              aria-label="Company profile"
            >
              <span className="supplier-company-initials" aria-hidden="true">
                {localStorage.getItem("companyName")?.[0] || "S"}
              </span>
              <span>{localStorage.getItem("companyName") || "Supplier"}</span>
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
          {loading && (
            <p className="supplier-notifications-empty">Loading your notifications...</p>
          )}

          {error && (
            <p className="supplier-notifications-empty" style={{ color: "red" }}>
              {error}
            </p>
          )}

          {!loading && !error && visibleNotifications.length === 0 && (
            <p className="supplier-notifications-empty">No notifications here yet.</p>
          )}

          {!loading && !error && visibleNotifications.length > 0 && (
            <ul className="supplier-notifications-list">
              {visibleNotifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`supplier-notification${item.read ? "" : " unread"}`}
                    onClick={() => markAsRead(item.id)}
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