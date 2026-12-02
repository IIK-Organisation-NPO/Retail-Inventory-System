// src/pages/Store Owner/StoreOwnerNotifications.jsx
import { useState, useEffect } from "react";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import "../../Style/Store Owner/StoreOwnerNotifications.css";

const API_BASE = "http://localhost:5000/api/notifications";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");

// "2023-11-13T08:00:00.000Z" -> "13 Nov, 08:00"
const formatTimestamp = (isoString) => {
  const d = new Date(isoString);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Assign dot colors based on the notification type
const getDotColor = (type) => {
  if (type === "stock") return "red";
  if (type === "quotes") return "blue";
  return "black"; // system
};

// Tells the sidebar to reload its badge counts from the database
const refreshSidebar = () => window.dispatchEvent(new Event("sidebar-refresh"));

const Notifications = () => {
  const [activeFilter, setActiveFilter] = useState("all");

  // Real data state
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");

  const token = localStorage.getItem("token");

  // --- 1. FETCH NOTIFICATIONS ON LOAD ---
  // The fetch lives inside the effect so no setState is reachable synchronously
  // from the effect body. A cancelled guard prevents post-unmount updates.
  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;

    const fetchNotifications = async () => {
      try {
        const response = await fetch(API_BASE, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.message || "Failed to load notifications");

        // Map DB columns to the frontend's expected structure
        const formatted = data.map((n) => ({
          id: n.NotificationID,
          type: n.Type,
          title: n.Title,
          message: n.Message,
          timestamp: formatTimestamp(n.CreatedAt),
          dotColor: getDotColor(n.Type),
          read: Boolean(n.IsRead),
        }));

        setNotifications(formatted);
        setError("");
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchNotifications();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // --- 2. MARK ONE NOTIFICATION AS READ (click on it) ---
  // NOTE: this calls PUT /api/notifications/:id/read. If your backend uses a different
  // route for a single notification, change the URL below.
  const markNotificationAsRead = async (notification) => {
    if (notification.read) return;

    try {
      const response = await fetch(`${API_BASE}/${notification.id}/read`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Request failed");
      }

      setNotifications((currentNotifications) =>
        currentNotifications.map((current) =>
          current.id === notification.id ? { ...current, read: true } : current
        )
      );
      setReadError("");
      refreshSidebar();
    } catch (err) {
      console.error("Failed to mark notification as read", err);
      setReadError("Could not save this notification as read. Please try again.");
    }
  };

  // --- 3. MARK ALL AS READ ---
  const markAllAsRead = async () => {
    try {
      const response = await fetch(`${API_BASE}/mark-read`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Request failed");
      }

      // Update local state instantly so the UI feels responsive
      setNotifications((currentNotifications) =>
        currentNotifications.map((notification) => ({ ...notification, read: true }))
      );
      setReadError("");
      refreshSidebar();
    } catch (err) {
      console.error("Failed to mark all as read", err);
      setReadError("Could not save notifications as read. Please try again.");
    }
  };

  // --- Helpers for UI ---
  const visibleNotifications =
    activeFilter === "all"
      ? notifications
      : notifications.filter((notification) => notification.type === activeFilter);

  const hasUnreadNotifications = notifications.some((notification) => !notification.read);

  if (loading) return <div style={{ padding: "50px" }}>Loading notifications...</div>;

  return (
    <div className="app-layout">
      {/* The sidebar loads its own unread count from the database */}
      <StoreOwnerSidebar />

      <main className="main-content">
        {/* Page Header */}
        <header className="page-header">
          <h1 className="page-title">Notifications</h1>

          <div className="header-actions">
            <StoreOwner_StoreSwitcher />

            <button
              type="button"
              className="btn-outline mark-read-btn"
              onClick={markAllAsRead}
              disabled={!hasUnreadNotifications}
            >
              Mark all as read
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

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
            {error}
          </div>
        )}

        {/* Filter Tabs */}
        <div className="notification-tabs">
          <button
            type="button"
            className={`tab-btn${activeFilter === "all" ? " active" : ""}`}
            aria-pressed={activeFilter === "all"}
            onClick={() => setActiveFilter("all")}
          >
            All
          </button>
          <button
            type="button"
            className={`tab-btn${activeFilter === "stock" ? " active" : ""}`}
            aria-pressed={activeFilter === "stock"}
            onClick={() => setActiveFilter("stock")}
          >
            Stock
          </button>
          <button
            type="button"
            className={`tab-btn${activeFilter === "quotes" ? " active" : ""}`}
            aria-pressed={activeFilter === "quotes"}
            onClick={() => setActiveFilter("quotes")}
          >
            Quotes
          </button>
          <button
            type="button"
            className={`tab-btn${activeFilter === "system" ? " active" : ""}`}
            aria-pressed={activeFilter === "system"}
            onClick={() => setActiveFilter("system")}
          >
            System
          </button>
        </div>

        {readError && (
          <p className="notification-read-error" style={{ color: "#c62828" }} role="alert">
            {readError}
          </p>
        )}

        {/* Notifications List Card */}
        <div className="card notifications-card">
          <div className="notifications-list">
            {visibleNotifications.length === 0 ? (
              <p
                className="notifications-empty"
                style={{ textAlign: "center", padding: "40px", color: "#666" }}
              >
                No notifications in this category.
              </p>
            ) : (
              visibleNotifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  className={`notification-item${notification.read ? " is-read" : ""}`}
                  aria-label={
                    notification.read
                      ? `${notification.title}, already read`
                      : `Mark ${notification.title} as read`
                  }
                  onClick={() => markNotificationAsRead(notification)}
                >
                  {/* Left side: Dot + Content */}
                  <div className="notification-content-wrapper">
                    <div className={`status-dot bg-${notification.dotColor}`}></div>
                    <div className="notification-content">
                      <h4 className="notification-title">{notification.title}</h4>
                      <p className="notification-message">{notification.message}</p>
                    </div>
                  </div>

                  {/* Right side: Timestamp */}
                  <div className="notification-time">{notification.timestamp}</div>
                </button>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Notifications;