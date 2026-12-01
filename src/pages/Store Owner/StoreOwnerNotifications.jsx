import { useState } from "react";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import {
  getStoreOwnerNotifications,
  markAllStoreOwnerNotificationsRead,
  markStoreOwnerNotificationRead,
} from "../../data/storeOwnerNotifications";
import "../../Style/Store Owner/StoreOwnerNotifications.css";

const Notifications = () => {
  const [activeFilter, setActiveFilter] = useState("all");
  const [notifications, setNotifications] = useState(getStoreOwnerNotifications);
  const [readError, setReadError] = useState("");
  const visibleNotifications =
    activeFilter === "all"
      ? notifications
      : notifications.filter((notification) => notification.type === activeFilter);
  const hasUnreadNotifications = notifications.some((notification) => !notification.read);

  const markNotificationAsRead = (notification) => {
    if (notification.read) return;
    if (!markStoreOwnerNotificationRead(notification.id)) {
      setReadError("Could not save this notification as read. Please try again.");
      return;
    }

    setNotifications((currentNotifications) =>
      currentNotifications.map((current) => (
        current.id === notification.id ? { ...current, read: true } : current
      ))
    );
    setReadError("");
  };

  const markAllAsRead = () => {
    if (!markAllStoreOwnerNotificationsRead()) {
      setReadError("Could not save notifications as read. Please try again.");
      return;
    }

    setNotifications((currentNotifications) =>
      currentNotifications.map((notification) => ({ ...notification, read: true }))
    );
    setReadError("");
  };

  return (
    <div className="app-layout">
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

        {readError && <p className="notification-read-error" role="alert">{readError}</p>}

        {/* Notifications List Card */}
        <div className="card notifications-card">
          <div className="notifications-list">
            {visibleNotifications.length === 0 ? (
              <p className="notifications-empty">No notifications in this category.</p>
            ) : (
              visibleNotifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  className={`notification-item${notification.read ? " is-read" : ""}`}
                  aria-label={notification.read
                    ? `${notification.title}, already read`
                    : `Mark ${notification.title} as read`}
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
                  <div className="notification-time">
                    {notification.timestamp}
                  </div>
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