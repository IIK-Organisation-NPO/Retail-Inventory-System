import { useEffect, useState } from "react";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { notifyStoreOwnerNotificationsChanged } from "../../data/storeOwnerNotifications";
import "../../Style/Store Owner/StoreOwnerNotifications.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const formatTimestamp = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const day = String(date.getDate()).padStart(2, "0");
  const time = date.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" });
  return `${day} ${MONTHS[date.getMonth()]}, ${time}`;
};

const mapNotification = (notification) => {
  const type = String(notification.Type || "system").toLowerCase();
  return {
    id: notification.NotificationID,
    type: type === "stock" || type === "quotes" ? type : "system",
    title: notification.Title || "Notification",
    message: notification.Message || "",
    timestamp: formatTimestamp(notification.CreatedAt),
    dotColor: type === "stock" ? "red" : type === "quotes" ? "blue" : "black",
    read: Boolean(notification.IsRead),
  };
};

const Notifications = () => {
  const token = localStorage.getItem("token");
  const [activeFilter, setActiveFilter] = useState("all");
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [loadError, setLoadError] = useState(() => (
    token ? "" : "Please log in again."
  ));
  const [readError, setReadError] = useState("");
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!token) return undefined;

    const controller = new AbortController();
    const loadNotifications = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/notifications", {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        if (!response.ok) {
          throw new Error(data.message || "Failed to load notifications.");
        }
        if (!Array.isArray(data)) {
          throw new Error("The notifications response was invalid.");
        }
        setNotifications(data.map(mapNotification));
        setLoadError("");
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoadError(err.message || "Failed to load notifications.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadNotifications();
    return () => controller.abort();
  }, [token]);

  const markNotificationAsRead = async (notification) => {
    if (notification.read || updating) return;
    setUpdating(true);
    setReadError("");
    try {
      const response = await fetch(
        `http://localhost:5000/api/notifications/${notification.id}/read`,
        {
          method: "PUT",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Could not mark this notification as read.");
      }
      setNotifications((current) => current.map((item) => (
        item.id === notification.id ? { ...item, read: true } : item
      )));
      notifyStoreOwnerNotificationsChanged();
    } catch (err) {
      setReadError(err.message || "Could not mark this notification as read.");
    } finally {
      setUpdating(false);
    }
  };

  const markAllAsRead = async () => {
    if (updating || !notifications.some((notification) => !notification.read)) return;
    setUpdating(true);
    setReadError("");
    try {
      const response = await fetch("http://localhost:5000/api/notifications/mark-read", {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Could not mark notifications as read.");
      }
      setNotifications((current) => current.map((notification) => ({ ...notification, read: true })));
      notifyStoreOwnerNotificationsChanged();
    } catch (err) {
      setReadError(err.message || "Could not mark notifications as read.");
    } finally {
      setUpdating(false);
    }
  };

  const visibleNotifications = activeFilter === "all"
    ? notifications
    : notifications.filter((notification) => notification.type === activeFilter);
  const hasUnreadNotifications = notifications.some((notification) => !notification.read);

  return (
    <div className="app-layout">
      <StoreOwnerSidebar />

      <main className="main-content">
        <header className="page-header">
          <h1 className="page-title">Notifications</h1>
          <div className="header-actions">
            <StoreOwner_StoreSwitcher />
            <button
              type="button"
              className="btn-outline mark-read-btn"
              onClick={markAllAsRead}
              disabled={!hasUnreadNotifications || updating}
            >
              Mark all as read
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        {loadError && <p className="notification-read-error" role="alert">{loadError}</p>}
        {readError && <p className="notification-read-error" role="alert">{readError}</p>}

        <div className="notification-tabs">
          {["all", "stock", "quotes", "system"].map((filter) => (
            <button
              key={filter}
              type="button"
              className={`tab-btn${activeFilter === filter ? " active" : ""}`}
              aria-pressed={activeFilter === filter}
              onClick={() => setActiveFilter(filter)}
            >
              {filter === "all" ? "All" : filter[0].toUpperCase() + filter.slice(1)}
            </button>
          ))}
        </div>

        <div className="card notifications-card">
          {loading ? (
            <p className="notifications-empty" role="status">Loading notifications...</p>
          ) : visibleNotifications.length === 0 ? (
            <p className="notifications-empty">No notifications in this category.</p>
          ) : (
            <div className="notifications-list">
              {visibleNotifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  className={`notification-item${notification.read ? " is-read" : ""}`}
                  aria-label={notification.read
                    ? `${notification.title}, already read`
                    : `Mark ${notification.title} as read`}
                  onClick={() => markNotificationAsRead(notification)}
                  disabled={updating}
                >
                  <div className="notification-content-wrapper">
                    <div className={`status-dot bg-${notification.dotColor}`} aria-hidden="true" />
                    <div className="notification-content">
                      <h2 className="notification-title">{notification.title}</h2>
                      <p className="notification-message">{notification.message}</p>
                    </div>
                  </div>
                  <div className="notification-time">{notification.timestamp}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Notifications;
