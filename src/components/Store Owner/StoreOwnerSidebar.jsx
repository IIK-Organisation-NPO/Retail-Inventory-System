// src/components/Store Owner/StoreOwnerSidebar.jsx
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import SidebarActions from "../common/SidebarActions";
import {
  getUnreadStoreOwnerNotificationCount,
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
  const [notificationCount, setNotificationCount] = useState(getUnreadStoreOwnerNotificationCount);

  useEffect(() => {
    const updateNotificationCount = () => {
      setNotificationCount(getUnreadStoreOwnerNotificationCount());
    };

    window.addEventListener(STORE_OWNER_NOTIFICATIONS_CHANGED, updateNotificationCount);
    window.addEventListener("storage", updateNotificationCount);
    return () => {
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
      <SidebarActions signInPath="/login/store-owner-staff" />
    </aside>
  );
};

export default StoreOwnerSidebar;
