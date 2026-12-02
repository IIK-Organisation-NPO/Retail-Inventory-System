import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  getAdminApprovalCounts,
  subscribeToAdminApprovalChanges,
} from "../../data/adminApprovalStatus";
import "../../Style/Admin/AdminSidebar.css";

const ADMIN_NAV_ITEMS = [
  { label: "Dashboard", to: "/admin/dashboard" },
  { label: "Stores", to: "/admin/stores" },
  { label: "Suppliers", to: "/admin/suppliers" },
  { label: "Users", to: "/admin/users" },
  { label: "Procurement", to: "/admin/procurement" },
  { label: "Reports", to: "/admin/reports" },
  { label: "Audit log", to: "/admin/audit-log" },
  { label: "Announcements", to: "/admin/announcements" },
];

const AdminSidebar = () => {
  const [approvalCounts, setApprovalCounts] = useState(getAdminApprovalCounts);

  useEffect(() => {
    let cancelled = false;

    const refreshCounts = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) return;

        const [storesResponse, suppliersResponse] = await Promise.all([
          fetch("http://localhost:5000/api/admin/stores", {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch("http://localhost:5000/api/admin/suppliers", {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        const [stores, suppliers] = await Promise.all([
          storesResponse.json(),
          suppliersResponse.json(),
        ]);
        if (!storesResponse.ok || !suppliersResponse.ok) return;

        const isPending = (item) =>
          ["Pending", "Pending approval"].includes(String(item.status || ""));

        if (!cancelled) {
          setApprovalCounts({
            stores: Array.isArray(stores) ? stores.filter(isPending).length : 0,
            suppliers: Array.isArray(suppliers) ? suppliers.filter(isPending).length : 0,
          });
        }
      } catch {
        if (!cancelled) setApprovalCounts({ stores: 0, suppliers: 0 });
      }
    };

    refreshCounts();
    const intervalId = window.setInterval(refreshCounts, 30_000);
    const unsubscribe = subscribeToAdminApprovalChanges(refreshCounts);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      unsubscribe();
    };
  }, []);

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-brand">
        <span className="admin-sidebar-logo">SpazaNet</span>
        <span className="admin-sidebar-role">Administrator</span>
      </div>
      <nav className="admin-sidebar-nav" aria-label="Administrator navigation">
        {ADMIN_NAV_ITEMS.map((item) => {
          const badge = item.to === "/admin/stores"
            ? approvalCounts.stores
            : item.to === "/admin/suppliers"
              ? approvalCounts.suppliers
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
    </aside>
  );
};

export default AdminSidebar;