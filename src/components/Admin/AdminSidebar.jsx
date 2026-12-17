// src/components/Admin/AdminSidebar.jsx
import { useCallback, useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { subscribeToAdminCountsChanged } from "../../utils/adminCounts";
import SidebarActions from "../common/SidebarActions";
import "../../Style/Admin/AdminSidebar.css";

const API_BASE = "http://localhost:5000";

const ADMIN_NAV_ITEMS = [
  { label: "Dashboard", to: "/admin/dashboard" },
  { label: "Stores", to: "/admin/stores" },
  { label: "Suppliers", to: "/admin/suppliers" },
  { label: "Users", to: "/admin/users" },
  { label: "Reports", to: "/admin/reports" },
  { label: "Audit log", to: "/admin/audit-log" },
  { label: "Announcements", to: "/admin/announcements" },
];

const getAuthToken = () =>
  localStorage.getItem("adminToken") || localStorage.getItem("token");

const AdminSidebar = () => {
  // Number of applications waiting for review.
  const [counts, setCounts] = useState({ stores: 0, suppliers: 0 });

  const loadCounts = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;

    try {
      const res = await fetch(`${API_BASE}/api/admin/sidebar-counts`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const body = await res.json();
      setCounts({
        stores: Number(body.stores) || 0,
        suppliers: Number(body.suppliers) || 0,
      });
    } catch {
      // Keep the last known numbers if the server cannot be reached.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      await loadCounts();
    };
    run();

    // Refresh after an approve / reject / suspend, and when the tab regains focus.
    const unsubscribe = subscribeToAdminCountsChanged(loadCounts);
    window.addEventListener("focus", loadCounts);

    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener("focus", loadCounts);
    };
  }, [loadCounts]);

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-brand">
        <span className="admin-sidebar-logo">SpazaNet</span>
        <span className="admin-sidebar-role">Administrator</span>
      </div>
      <nav className="admin-sidebar-nav" aria-label="Administrator navigation">
        {ADMIN_NAV_ITEMS.map((item) => {
          const badge = item.to === "/admin/stores"
            ? counts.stores
            : item.to === "/admin/suppliers"
              ? counts.suppliers
              : 0;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/admin/dashboard"}
              className={({ isActive }) => (
                isActive ? "admin-sidebar-link active" : "admin-sidebar-link"
              )}
            >
              <span>{item.label}</span>
              {badge > 0 ? <span className="admin-sidebar-badge">{badge}</span> : null}
            </NavLink>
          );
        })}
      </nav>
      <SidebarActions signInPath="/login" />
    </aside>
  );
};

export default AdminSidebar;