// src/components/Store Owner/StoreOwnerSidebar.jsx
import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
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

const StoreOwnerSidebar = ({ notificationCount }) => {
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem("token");

    if (!token) {
      console.error("Cannot load notification count: authentication token is missing.");
      return () => {
        cancelled = true;
      };
    }

    const loadUnreadCount = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/notifications", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load notifications.");
        }
        if (!Array.isArray(data)) {
          throw new Error("The notifications response was invalid.");
        }

        if (!cancelled) {
          setUnreadCount(data.filter((notification) => !notification.IsRead).length);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load store owner notification count:", error);
        }
      }
    };

    loadUnreadCount();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = () => {
    // 1. Clear all authentication data
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("userName");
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
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              isActive ? "so-sidebar-link active" : "so-sidebar-link"
            }
          >
            <span>{item.label}</span>
            {item.showBadge && (notificationCount ?? unreadCount) > 0 && (
              <span className="so-sidebar-badge">{notificationCount ?? unreadCount}</span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Logout Section (Pinned to the bottom) */}
      <div style={{ marginTop: 'auto', padding: '20px', borderTop: '1px solid #eee' }}>
        <button 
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