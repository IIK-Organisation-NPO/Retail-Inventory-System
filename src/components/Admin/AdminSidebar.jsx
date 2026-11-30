import { useState, useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { performLogout } from "../../utils/logout";
import "../../Style/Admin/AdminSidebar.css";

const AdminSidebar = () => {
  const navigate = useNavigate();
  
  // State for the dynamic badges
  const [badges, setBadges] = useState({ pendingStores: 0, pendingSuppliers: 0 });
  const token = localStorage.getItem("token");

  // Fetch real counts from the backend
  useEffect(() => {
    const fetchBadges = async () => {
      if (!token) return;
      
      try {
        const response = await fetch("http://localhost:5000/api/admin/stores/sidebar-badges", {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        if (response.ok) {
          const data = await response.json();
          setBadges(data);
        }
      } catch (err) {
        console.error("Failed to load sidebar badges", err);
      }
    };

    fetchBadges();
  }, [token]);

  // Navigation items (now inside the component to use the fetched badges)
  const ADMIN_NAV_ITEMS = [
    { label: "Dashboard", to: "/admin/dashboard" },
    { label: "Stores", to: "/admin/stores", badge: badges.pendingStores },
    { label: "Suppliers", to: "/admin/suppliers", badge: badges.pendingSuppliers },
    { label: "Users", to: "/admin/users" },
    { label: "Procurement", to: "/admin/procurement" },
    { label: "Reports", to: "/admin/reports" },
    { label: "Audit log", to: "/admin/audit-log" },
    { label: "Announcements", to: "/admin/announcements" },
  ];

  const handleLogout = () => {
    void performLogout(navigate, "/login");
  };

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-brand">
        <span className="admin-sidebar-logo">SpazaNet</span>
        <span className="admin-sidebar-role">Administrator</span>
      </div>
      
      <nav className="admin-sidebar-nav" aria-label="Administrator navigation">
        {ADMIN_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/admin/dashboard"}
            className={({ isActive }) => (
              isActive ? "admin-sidebar-link active" : "admin-sidebar-link"
            )}
          >
            <span>{item.label}</span>
            {/* Only show the badge if the number is greater than 0 */}
            {item.badge > 0 ? <span className="admin-sidebar-badge">{item.badge}</span> : null}
          </NavLink>
        ))}
      </nav>

      {/* Sign Out Button */}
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

export default AdminSidebar;