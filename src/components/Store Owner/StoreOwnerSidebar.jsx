// src/components/Store Owner/StoreOwnerSidebar.jsx
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import SidebarActions from "../common/SidebarActions";
import {
  getUnreadStoreOwnerNotificationCount,
  STORE_OWNER_NOTIFICATIONS_CHANGED,
} from "../../data/storeOwnerNotifications";
import "../../Style/Store Owner/StoreOwnerInventory.css";

// Change this if your project keeps the API address in an env variable or helper file
const API_BASE = "http://localhost:5000/api";

// How often the badges refresh while the owner stays on one page (milliseconds)
const REFRESH_MS = 15000;

// Any page can call this after changing notifications or stock, e.g. after "mark all read":
//   window.dispatchEvent(new Event("sidebar-refresh"));
const REFRESH_EVENT = "sidebar-refresh";

// CHANGED: keys this role must clear on sign-out (from HEAD).
// `SidebarActions` handles the common ones; these are the Store-Owner-only extras.
const LOGOUT_EXTRA_KEYS = ["userSurname", "activeStoreId"];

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

// Screen-reader text for each badge
const badgeLabel = (badgeKey, count) =>
  badgeKey === "lowStock"
    ? `${count} low stock ${count === 1 ? "product" : "products"}`
    : `${count} unread ${count === 1 ? "notification" : "notifications"}`;

// A notificationCount prop passed by a page is ignored on purpose:
// the badges always come from the database, never from a page's old value.
const StoreOwnerSidebar = () => {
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
  }, []);

  // CHANGED: `location` no longer needs to be a dependency — the sidebar is
  // not remounted on route change (it's a persistent layout), so the effect
  // above runs once. Store changes should dispatch REFRESH_EVENT, which the
  // listener already handles. If you *want* a reload on every navigation,
  // re-add `useLocation` and `[location.pathname]` — but be aware that's a
  // request on every click.

  // CHANGED: `getUnreadStoreOwnerNotificationCount` and
  // `STORE_OWNER_NOTIFICATIONS_CHANGED` come from origin/kgotso but were
  // unused. Wire them up here (instead of the polling effect above) if you
  // want instant updates when notifications change elsewhere in the app:
  useEffect(() => {
    // If the app dispatches a notification-changed event, bump the count
    // immediately instead of waiting for the next poll.
    const onNotificationsChanged = async () => {
      try {
        const next = await getUnreadStoreOwnerNotificationCount();
        if (typeof next === "number") {
          setCounts((current) => ({ ...current, unreadNotifications: next }));
        }
      } catch {
        // ignore — the next poll will fix it
      }
    };
    window.addEventListener(STORE_OWNER_NOTIFICATIONS_CHANGED, onNotificationsChanged);
    return () =>
      window.removeEventListener(STORE_OWNER_NOTIFICATIONS_CHANGED, onNotificationsChanged);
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
        {NAV_ITEMS.map((item) => {
          const count = item.badgeKey ? counts[item.badgeKey] : 0;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                isActive ? "so-sidebar-link active" : "so-sidebar-link"
              }
            >
              <span>{item.label}</span>
              {count > 0 && (
                <span className="so-sidebar-badge" aria-label={badgeLabel(item.badgeKey, count)}>
                  {count}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <SidebarActions
        signInPath="/login/store-owner-staff"
        extraKeys={LOGOUT_EXTRA_KEYS}
      />
    </aside>
  );
};

export default StoreOwnerSidebar;