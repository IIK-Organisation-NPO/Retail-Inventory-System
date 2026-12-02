// src/components/Store Owner/StoreOwnerSidebar.jsx
import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  STORE_OWNER_NOTIFICATIONS_CHANGED,
} from "../../data/storeOwnerNotifications";
import "../../Style/Store Owner/StoreOwnerInventory.css";

// Navigation items for the Store Owner area
const NAV_ITEMS = [
  { label: "Dashboard", to: "/store-owner/dashboard" },
  { label: "Products", to: "/store-owner/products" },
  { label: "Inventory", to: "/store-owner/inventory" },
  { label: "Sell", to: "/store-owner/sell" },
  { label: "Sales History", to: "/store-owner/sales-history" },
  { label: "Procurement", to: "/store-owner/procurement" },
  { label: "Reports", to: "/store-owner/reports" },
  { label: "Staff", to: "/store-owner/staff" },
  { label: "Stores", to: "/store-owner/stores" },
  { label: "Notifications", to: "/store-owner/notifications", showBadge: true },
];

const StoreOwnerSidebar = () => {
  const navigate = useNavigate();
  const [notificationCount, setNotificationCount] = useState(0);

  const handleLogout = async () => {
    const token = localStorage.getItem("token");
    try {
      if (token) {
        const response = await fetch("http://localhost:5000/api/auth/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          console.error("Logout request failed:", data.message || response.statusText);
        }
      }
    } catch (error) {
      console.error("Could not revoke the session during logout:", error);
    } finally {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
      localStorage.removeItem("userName");
      localStorage.removeItem("userSurname");
      localStorage.removeItem("activeStoreId");
      localStorage.removeItem("spazanet.selectedStoreId");
      navigate("/login/store-owner-staff");
    }
  };

  useEffect(() => {
    let cancelled = false;
    let fetching = false;

    const updateNotificationCount = async () => {
      if (fetching) return;
      fetching = true;
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          if (!cancelled) setNotificationCount(0);
          return;
        }
        const response = await fetch("http://localhost:5000/api/notifications", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const notifications = await response.json();
        if (!response.ok || !Array.isArray(notifications)) return;
        if (!cancelled) {
          setNotificationCount(notifications.filter((item) => !item.IsRead).length);
        }
      } catch {
        if (!cancelled) setNotificationCount(0);
      } finally {
        fetching = false;
      }
    };

    updateNotificationCount();
    const intervalId = window.setInterval(updateNotificationCount, 30_000);
    window.addEventListener(STORE_OWNER_NOTIFICATIONS_CHANGED, updateNotificationCount);
    window.addEventListener("storage", updateNotificationCount);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener(STORE_OWNER_NOTIFICATIONS_CHANGED, updateNotificationCount);
      window.removeEventListener("storage", updateNotificationCount);
    };
  }, []);

  return (
    <aside className="so-sidebar">
      {/* Brand */}
      <div className="so-sidebar-brand">
        <span className="so-sidebar-logo">SpazaNet</span>
        <span className="so-sidebar-role">Store Owner</span>
      </div>

      {/* Navigation links */}
      <nav className="so-sidebar-nav" aria-label="Store owner navigation">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              isActive ? "so-sidebar-link active" : "so-sidebar-link"
            }
          >
            <span>{item.label}</span>
            {item.showBadge && notificationCount > 0 && (
              <span className="so-sidebar-badge" aria-label={`${notificationCount} unread notifications`}>
                {notificationCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Logout Section (Pinned to the bottom) */}
      <div style={{ marginTop: 'auto', padding: '20px', borderTop: '1px solid #eee' }}>
        <button
          type="button"
          onClick={handleLogout}
          style={{ 
            width: '100%', 
            padding: '10px', 
            backgroundColor: 'transparent', 
            color: '#cc0000', 
            border: '1px solid #cc0000', 
            borderRadius: '5px', 
            cursor: 'pointer',
            fontWeight: 'bold',
            transition: 'background-color 0.2s'
          }}
          onMouseOver={(e) => e.target.style.backgroundColor = '#ffebee'}
          onMouseOut={(e) => e.target.style.backgroundColor = 'transparent'}
        >
          Sign Out
        </button>
      </div>
    </aside>
  );
};

export default StoreOwnerSidebar;