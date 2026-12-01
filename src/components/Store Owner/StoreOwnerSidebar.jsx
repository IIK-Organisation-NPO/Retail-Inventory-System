// src/components/Store Owner/StoreOwnerSidebar.jsx
import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import "../../Style/Store Owner/StoreOwnerInventory.css";

// Change this if your project keeps the API address in an env variable or helper file
const API_BASE = "http://localhost:5000/api";

// How often the badges refresh while the owner stays on one page (milliseconds)
const REFRESH_MS = 15000;

// Any page can call this after changing notifications or stock, e.g. after "mark all read":
//   window.dispatchEvent(new Event("sidebar-refresh"));
const REFRESH_EVENT = "sidebar-refresh";

// Navigation items for the Store Owner area.
// badgeKey tells the sidebar which live count to show next to the item.
const NAV_ITEMS = [
  { label: "Dashboard", to: "/store-owner/dashboard" },
  { label: "Products", to: "/store-owner/products" },
  { label: "Inventory", to: "/store-owner/inventory", badgeKey: "lowStock" },
  { label: "Sell", to: "/store-owner/sell" },
  { label: "Sales History", to: "/store-owner/sales-history" },
  { label: "Procurement", to: "/store-owner/procurement" },
  { label: "Reports", to: "/store-owner/reports" },
  { label: "Staff", to: "/store-owner/staff" },
  { label: "Stores", to: "/store-owner/stores" },
  {
    label: "Notifications",
    to: "/store-owner/notifications",
    badgeKey: "unreadNotifications",
  },
];

// The notificationCount prop is accepted but ignored on purpose:
// the badge always comes from the database, never from a page's old value.
const StoreOwnerSidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [counts, setCounts] = useState({ unreadNotifications: 0, lowStock: 0 });

  // Load the real counts from the backend
  useEffect(() => {
    let cancelled = false;

    const loadCounts = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;

      const storeId = localStorage.getItem("activeStoreId");
      const query = storeId ? `?storeId=${encodeURIComponent(storeId)}` : "";

      try {
        const res = await fetch(`${API_BASE}/owner/sidebar-counts${query}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) return; // keep the last known numbers, show no error in the sidebar
        const data = await res.json();
        if (!cancelled) {
          setCounts({
            unreadNotifications: data.unreadNotifications || 0,
            lowStock: data.lowStock || 0,
          });
        }
      } catch {
        // Network problem: leave the badges as they were
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") loadCounts();
    };

    loadCounts();
    const timer = setInterval(loadCounts, REFRESH_MS);
    window.addEventListener(REFRESH_EVENT, loadCounts);
    window.addEventListener("focus", loadCounts);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener(REFRESH_EVENT, loadCounts);
      window.removeEventListener("focus", loadCounts);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // Reloading on every page change also picks up a newly selected store
  }, [location.pathname]);

  const handleLogout = () => {
    // 1. Clear all authentication data
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("userName");
    localStorage.removeItem("userSurname");
    localStorage.removeItem("activeStoreId");

    // 2. Redirect to the login page
    navigate("/login/store-owner-staff");
  };

  return (
    <aside className="so-sidebar">
      {/* Brand */}
      <div className="so-sidebar-brand">
        <span className="so-sidebar-logo">SpazaNet</span>
        <span className="so-sidebar-role">Store Owner</span>
      </div>

      {/* Navigation links */}
      <nav className="so-sidebar-nav" aria-label="Store owner navigation">
        {NAV_ITEMS.map((item) => {
          const value = item.badgeKey ? counts[item.badgeKey] || 0 : 0;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                isActive ? "so-sidebar-link active" : "so-sidebar-link"
              }
            >
              <span>{item.label}</span>
              {item.badgeKey && value > 0 && (
                <span
                  className="so-sidebar-badge"
                  title={
                    item.badgeKey === "lowStock"
                      ? `${value} product(s) at or below reorder level`
                      : `${value} unread notification(s)`
                  }
                >
                  {value > 99 ? "99+" : value}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Logout Section (Pinned to the bottom) */}
      <div style={{ marginTop: "auto", padding: "20px", borderTop: "1px solid #eee" }}>
        <button
          onClick={handleLogout}
          style={{
            width: "100%",
            padding: "10px",
            backgroundColor: "transparent",
            color: "#cc0000",
            border: "1px solid #cc0000",
            borderRadius: "5px",
            cursor: "pointer",
            fontWeight: "bold",
            transition: "background-color 0.2s",
          }}
          onMouseOver={(e) => (e.target.style.backgroundColor = "#ffebee")}
          onMouseOut={(e) => (e.target.style.backgroundColor = "transparent")}
        >
          Sign Out
        </button>
      </div>
    </aside>
  );
};

export default StoreOwnerSidebar;