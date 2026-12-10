// src/components/Supplier/SupplierSidebar.jsx
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { COUNTS_EVENT } from "../../utils/supplierCounts";
import SidebarActions from "../common/SidebarActions";
import "../../Style/components/Supplier/SupplierSidebar.css";

// ---- MATCH THESE TWO LINES TO SupplierNotifications.jsx ----
const API_URL = "http://localhost:5000";
const getToken = () => localStorage.getItem("token");
// ------------------------------------------------------------

const NAV_ITEMS = [
  { label: "Dashboard", to: "/supplier/dashboard", needsApproval: false },
  {
    label: "Demand requests",
    to: "/supplier/demand-requests",
    needsApproval: true,
    countKey: "openDemandRequests",
    countLabel: "open requests",
  },
  { label: "My quotations", to: "/supplier/quotations", needsApproval: true },
  {
    label: "Orders",
    to: "/supplier/orders",
    needsApproval: true,
    countKey: "ordersNeedingAction",
    countLabel: "orders need action",
  },
  {
    label: "Notifications",
    to: "/supplier/notifications",
    needsApproval: false,
    countKey: "unreadNotifications",
    countLabel: "unread",
  },
];

const STATUS_KEY = "supplierApprovalStatus";
const STATUS_EVENT = "supplier-status-changed";
const REFRESH_MS = 60000; // pick up new notifications and requests every minute

// CHANGED: supplier-specific keys that must be cleared on sign-out.
const LOGOUT_EXTRA_KEYS = ["supplierApprovalStatus"];

const readStatus = () => localStorage.getItem(STATUS_KEY);

const fetchCounts = async () => {
  const response = await fetch(`${API_URL}/api/supplier/sidebar-counts`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!response.ok) throw new Error("Could not load counts.");
  return response.json();
};

const SupplierSidebar = () => {
  const [status, setStatus] = useState(readStatus);
  const [counts, setCounts] = useState({});

  useEffect(() => {
    const sync = () => setStatus(readStatus());
    window.addEventListener(STATUS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(STATUS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    let ignore = false;

    const load = () => {
      fetchCounts()
        .then((data) => {
          if (!ignore) setCounts(data);
        })
        .catch(() => {
          // Keep the last numbers; a failed refresh should not break the sidebar.
        });
    };

    load();
    window.addEventListener(COUNTS_EVENT, load);
    const timer = setInterval(load, REFRESH_MS);

    return () => {
      ignore = true;
      window.removeEventListener(COUNTS_EVENT, load);
      clearInterval(timer);
    };
  }, []);

  // status is null until the dashboard has loaded once, so don't lock yet.
  const locked = Boolean(status) && status !== "APPROVED";

  const renderBadge = (item) => {
    const count = item.countKey ? counts[item.countKey] : 0;
    if (!count) return null;
    return (
      <span className="supplier-sidebar-badge">
        {count > 99 ? "99+" : count}
        <span className="supplier-visually-hidden"> {item.countLabel}</span>
      </span>
    );
  };

  return (
    <aside className="supplier-sidebar">
      <div className="supplier-sidebar-brand">
        <span className="supplier-sidebar-logo">SpazaNet</span>
        <span className="supplier-sidebar-role">Supplier</span>
      </div>

      <nav className="supplier-sidebar-nav" aria-label="Supplier navigation">
        {NAV_ITEMS.map((item) =>
          item.needsApproval && locked ? (
            <span
              key={item.to}
              className="supplier-sidebar-link"
              aria-disabled="true"
              title="Available after IIK approves your company"
              style={{ opacity: 0.45, cursor: "not-allowed" }}
            >
              <span>{item.label}</span>
            </span>
          ) : (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/supplier/dashboard"}
              className={({ isActive }) =>
                isActive
                  ? "supplier-sidebar-link active"
                  : "supplier-sidebar-link"
              }
            >
              <span>{item.label}</span>
              {renderBadge(item)}
            </NavLink>
          )
        )}
      </nav>

      <SidebarActions
        signInPath="/login/supplier"
        extraKeys={LOGOUT_EXTRA_KEYS}
      />
    </aside>
  );
};

export default SupplierSidebar;