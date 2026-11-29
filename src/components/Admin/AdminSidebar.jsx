// src/components/Admin/AdminSidebar.jsx
import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { performLogout } from "../../utils/logout"; // <-- IMPORT THE HELPER
import "../../Style/Admin/AdminSidebar.css";

const ADMIN_NAV_ITEMS = [
  { label: "Dashboard", to: "/admin/dashboard" },
  { label: "Stores", to: "/admin/stores", badgeKey: "pendingStores" },
  { label: "Suppliers", to: "/admin/suppliers" },
  { label: "Users", to: "/admin/users" },
  { label: "Procurement", to: "/admin/procurement" },
  { label: "Reports", to: "/admin/reports" },
  { label: "Audit log", to: "/admin/audit-log" },
  { label: "System health", to: "/admin/system-health" },
  { label: "Announcements", to: "/admin/announcements" },
];

const AdminSidebar = () => {
  const navigate = useNavigate();
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem("adminToken") || localStorage.getItem("token");

    if (!token) {
      console.error("Cannot load admin sidebar counts: authentication token is missing.");
      return () => {
        cancelled = true;
      };
    }

    const loadCounts = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/admin/dashboard/sidebar-counts", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load admin sidebar counts.");
        }

        if (!cancelled) setCounts(data);
      } catch (error) {
        if (!cancelled) console.error("Failed to load admin sidebar counts:", error);
      }
    };

    loadCounts();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <aside className="admin-sidebar" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="admin-sidebar-brand">
        <span className="admin-sidebar-logo">SpazaNet</span>
        <span className="admin-sidebar-role">Administrator</span>
      </div>
      
      <nav className="admin-sidebar-nav" aria-label="Administrator navigation" style={{ flex: 1 }}>
        {ADMIN_NAV_ITEMS.map((item) => {
          const badgeCount = item.badgeKey ? counts?.[item.badgeKey] : 0;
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
              {badgeCount > 0 ? <span className="admin-sidebar-badge">{badgeCount}</span> : null}
            </NavLink>
          );
        })}
      </nav>

      {/* NEW: Sign Out Button at the bottom of the sidebar */}
      <div style={{ padding: '20px', borderTop: '1px solid #e5e7eb', marginTop: 'auto' }}>
        <button
          type="button"
          onClick={() => performLogout(navigate, "/login")}
          style={{
            width: '100%',
            padding: '10px',
            backgroundColor: 'transparent',
            border: '1px solid #dc2626',
            color: '#dc2626',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: 'bold',
            fontSize: '14px'
          }}
        >
          Sign out
        </button>
      </div>
    </aside>
  );
};

export default AdminSidebar;