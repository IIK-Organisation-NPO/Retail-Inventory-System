// src/pages/suppliers/SupplierNotifications.jsx
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import { notifyCountsChanged } from "../../utils/supplierCounts";
import "../../Style/components/Supplier/SupplierDashboard.css";
import "../../Style/components/Supplier/SupplierNotifications.css";

// ---- MATCH THESE TWO LINES TO SupplierQuotations.jsx ----
const API_URL = "http://localhost:5000"; // same base URL your other pages use
const getToken = () => localStorage.getItem("token"); // same token key your other pages use
// ----------------------------------------------------------

const FILTERS = [
  { key: "all", label: "All" },
  { key: "requests", label: "Requests" },
  { key: "orders", label: "Orders" },
  { key: "system", label: "System" },
];

// Which database notification types belong under each filter tab.
// "stock" is an owner/staff type, so it only ever shows under All.
const FILTER_TYPES = {
  requests: ["requests"],
  orders: ["orders", "quotes"],
  system: ["system"],
};

const request = async (path, options = {}) => {
  const response = await fetch(`${API_URL}/api/supplier/notifications${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong.");
  return data;
};

const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return `${day}, ${time}`;
};

const getInitials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

const SupplierNotifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [companyName, setCompanyName] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    let ignore = false;
    request("")
      .then((data) => {
        if (ignore) return;
        setNotifications(data.notifications);
        setCompanyName(data.companyName || "");
        setError("");
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const visibleNotifications =
    activeFilter === "all"
      ? notifications
      : notifications.filter((item) => FILTER_TYPES[activeFilter].includes(item.type));

  const hasUnread = notifications.some((item) => !item.read);

  const markAllAsRead = async () => {
    setNotifications((items) => items.map((item) => ({ ...item, read: true })));
    try {
      await request("/read-all", { method: "PATCH" });
      notifyCountsChanged();
    } catch (err) {
      setError(err.message);
      reload();
    }
  };

  const markAsRead = async (item) => {
    if (item.read) return;
    setNotifications((items) =>
      items.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    try {
      await request(`/${item.id}/read`, { method: "PATCH" });
      notifyCountsChanged();
    } catch (err) {
      setError(err.message);
      reload();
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
            {companyName && (
              <Link
                to="/supplier/company-profile"
                className="supplier-company-pill"
                aria-label={`${companyName} company profile`}
              >
                <span className="supplier-company-initials" aria-hidden="true">
                  {getInitials(companyName)}
                </span>
                <span>{companyName}</span>
              </Link>
            )}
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
          {loading ? (
            <p className="supplier-notifications-empty">Loading notifications...</p>
          ) : error && notifications.length === 0 ? (
            <p className="supplier-notifications-empty">
              {error}{" "}
              <button type="button" onClick={reload}>
                Try again
              </button>
            </p>
          ) : visibleNotifications.length === 0 ? (
            <p className="supplier-notifications-empty">No notifications here yet.</p>
          ) : (
            <ul className="supplier-notifications-list">
              {visibleNotifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`supplier-notification${item.read ? "" : " unread"}`}
                    onClick={() => markAsRead(item)}
                  >
                    <span className="supplier-notification-dot" aria-hidden="true" />
                    <span className="supplier-notification-body">
                      <span className="supplier-notification-title">
                        {item.title}
                        {!item.read && <span className="supplier-visually-hidden"> (unread)</span>}
                      </span>
                      <span className="supplier-notification-message">{item.message}</span>
                    </span>
                    <span className="supplier-notification-time">{formatTime(item.createdAt)}</span>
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