import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  getAdminApprovalCounts,
  subscribeToAdminApprovalChanges,
} from "../../data/adminApprovalStatus";
import SidebarActions from "../common/SidebarActions";
import "../../Style/Admin/AdminSidebar.css";

const ADMIN_NAV_ITEMS = [
  { label: "Dashboard", to: "/admin/dashboard" },
  { label: "Stores", to: "/admin/stores" },
  { label: "Suppliers", to: "/admin/suppliers" },
  { label: "Users", to: "/admin/users" },
  { label: "Reports", to: "/admin/reports" },
  { label: "Audit log", to: "/admin/audit-log" },
  { label: "Announcements", to: "/admin/announcements" },
];

const AdminSidebar = () => {
  const [approvalCounts, setApprovalCounts] = useState(getAdminApprovalCounts);

  useEffect(
    () => subscribeToAdminApprovalChanges(() => setApprovalCounts(getAdminApprovalCounts())),
    []
  );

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
      <SidebarActions signInPath="/login" />
    </aside>
  );
};

export default AdminSidebar;