// src/routes/AppRoutes.jsx
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

// Import your Login page from the auth folder
import AdminLogin from '../pages/auth/AdminLogin';
import AdminDashboard from '../pages/Admin/AdminDashboard';
import AdminStores from '../pages/Admin/AdminStores';
import AdminSuppliers from '../pages/Admin/AdminSuppliers';
import AdminUsers from '../pages/Admin/AdminUsers';
import AdminReports from '../pages/Admin/AdminReports';
import AuditLog from '../pages/Admin/AuditLog';
import AdminAnnouncements from '../pages/Admin/AdminAnnouncements';
import AdminProfile from '../pages/Admin/AdminProfile';
import AdminSettings from '../pages/Admin/AdminSettings';
import LoginStoreOwnerStaff from '../pages/auth/LoginStoreOwnerStaff';
import SignupStoreOwner from '../pages/auth/SignupStoreOwner';
import LoginSupplier from '../pages/auth/LoginSupplier';
import SignupSupplier from '../pages/auth/SignupSupplier';
import StoreOwner_Dashboard from "../pages/Store Owner/StoreOwner_Dashboard";
import Products from "../pages/Store Owner/Products";
import StoreOwnerNotifications from "../pages/Store Owner/StoreOwnerNotifications";
import StoreOwnerStores from "../pages/Store Owner/StoreOwnerStores";
import RegisterStore from "../pages/Store Owner/RegisterStore";
import CompanyInformation from "../pages/Store Owner/CompanyInformation";
import StoreProfile from "../pages/Store Owner/StoreProfile";
import ReviewStore from "../pages/Store Owner/ReviewStore";
import EditStore from "../pages/Store Owner/EditStore";
import Reports from "../pages/Store Owner/Reports";
import StoreOwnerProcument from "../pages/Store Owner/StoreOwnerProcument";
// Store Owner pages
import StoreOwnerInventory from '../pages/Store Owner/StoreOwnerInventory';
import StoreOwner_MovementHistory from '../pages/Store Owner/StoreOwner_MovementHistory';
import StoreOwner_Sell from '../pages/Store Owner/StoreOwner_Sell';
import StoreOwner_SalesHistory from '../pages/Store Owner/StoreOwner_SalesHistory';
import StoreOwner_UpdateSale from '../pages/Store Owner/StoreOwner_UpdateSale';
import StoreOwner_Staff from '../pages/Store Owner/StoreOwner_Staff';
import StoreOwner_Profile from '../pages/Store Owner/StoreOwner_Profile';
import StoreOwner_Settings from '../pages/Store Owner/StoreOwner_Settings';
//Staff pages
import StaffDashboard from '../pages/Staff/StaffDashboard';
import StaffMyAccount from '../pages/Staff/StaffMyAccount';
import StaffSell from '../pages/Staff/StaffSell';
import Staff_Stock from '../pages/Staff/Staff_Stock';
import Staff_Alerts from '../pages/Staff/Staff_Alerts';
import Staff_SalesHistory from '../pages/Staff/Staff_SalesHistory';

// Supplier pages
import SupplierDashboard from '../pages/suppliers/SupplierDashboard';
import SupplierDemandRequests from '../pages/suppliers/SupplierDemandRequests';
import SupplierQuotations from '../pages/suppliers/SupplierQuotations';
import SupplierNotifications from '../pages/suppliers/SupplierNotifications';
import SupplierOrders from '../pages/suppliers/SupplierOrders';
import Supplier_CompanyProfile from '../pages/suppliers/Supplier_CompanyProfile';
import SupplierProfile from '../pages/suppliers/SupplierProfile';
import SupplierSettings from '../pages/suppliers/SupplierSettings';

const AppRoutes = () => {
  return (
    <Router>
      <Routes>
        {/* Set the Login page as the default home page for now */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<AdminLogin />} />
        
        {/* Auth Routes */}
        <Route path="/login/store-owner-staff" element={<LoginStoreOwnerStaff />} />
        <Route path="/login/staff" element={<LoginStoreOwnerStaff />} /> 
        <Route path="/login/supplier" element={<LoginSupplier />} />
        <Route path="/signupstoreowner" element={<SignupStoreOwner />} />
        <Route path="/signupsupplier" element={<SignupSupplier />} />

        {/* Admin Routes */}
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/stores" element={<AdminStores />} />
        <Route path="/admin/suppliers" element={<AdminSuppliers />} />
        <Route path="/admin/users" element={<AdminUsers />} />
        <Route path="/admin/reports" element={<AdminReports />} />
        <Route path="/admin/audit-log" element={<AuditLog />} />
        <Route path="/admin/announcements" element={<AdminAnnouncements />} />
        <Route path="/admin/profile" element={<AdminProfile />} />
        <Route path="/admin/settings" element={<AdminSettings />} />
        
        {/* Supplier Routes */}
        <Route path="/supplier/dashboard" element={<SupplierDashboard />} />
        <Route path="/supplier/demand-requests" element={<SupplierDemandRequests />} />
        <Route path="/supplier/quotations" element={<SupplierQuotations />} />
        <Route path="/supplier/orders" element={<SupplierOrders />} />
        <Route path="/supplier/notifications" element={<SupplierNotifications />} />
        <Route path="/supplier/company-profile" element={<Supplier_CompanyProfile />} />
        <Route path="/supplier/profile" element={<SupplierProfile />} />
        <Route path="/supplier/account" element={<SupplierProfile />} />
        <Route path="/supplier/settings" element={<SupplierSettings />} />

        {/* Store Owner */}
        <Route path="/dashboard" element={<StoreOwner_Dashboard />} />
        <Route path="/store-owner/dashboard" element={<StoreOwner_Dashboard />} />
        <Route path="/store-owner/products" element={<Products />} />
        <Route path="/store-owner/inventory" element={<StoreOwnerInventory />} />
        <Route path="/store-owner/inventory/movement-history" element={<StoreOwner_MovementHistory />} />
        <Route path="/store-owner/stores" element={<StoreOwnerStores />} />
        <Route path="/store-owner/notifications" element={<StoreOwnerNotifications />} />
        <Route path="/store-owner/stores/register" element={<RegisterStore />} />
        <Route path="/store-owner/stores/register/company-information" element={<CompanyInformation />} />
        <Route path="/store-owner/stores/register/store-profile" element={<StoreProfile />} />
        <Route path="/store-owner/stores/register/review" element={<ReviewStore />} />
        <Route path="/store-owner/stores/edit/:storeId" element={<EditStore />} />
        <Route path="/store-owner/sell" element={<StoreOwner_Sell />} />
        <Route path="/store-owner/sales-history" element={<StoreOwner_SalesHistory />} />
        <Route path="/store-owner/sales-history/:saleId/update" element={<StoreOwner_UpdateSale />} />
        <Route path="/store-owner/staff" element={<StoreOwner_Staff />} />
        <Route path="/store-owner/profile" element={<StoreOwner_Profile />} />
        <Route path="/store-owner/settings" element={<StoreOwner_Settings />} />
        <Route path="/store-owner/reports" element={<Reports />} />
        <Route path="/store-owner/procurement" element={<StoreOwnerProcument />} />
     
        {/* Staff Routes */}
        <Route path="/staff" element={<StaffDashboard />} />
        <Route path="/staff/dashboard" element={<StaffDashboard />} />
        <Route path="/staff/account" element={<StaffMyAccount />} />
        <Route path="/staff/sell" element={<StaffSell />} />
        <Route path="/staff/stock" element={<Staff_Stock />} />
        <Route path="/staff/sales-history" element={<Staff_SalesHistory />} />
        <Route path="/staff/alerts" element={<Staff_Alerts />} />
        
        {/* Catch-all for 404 - shows a real error page instead of redirecting */}
        <Route 
          path="*" 
          element={
            <div style={{ padding: "60px", textAlign: "center", fontFamily: "system-ui" }}>
              <h1 style={{ color: "#c62828", fontSize: "48px", margin: "0 0 20px 0" }}>404</h1>
              <h2>Page not found</h2>
              <p style={{ color: "#666" }}>
                The URL you tried to open does not exist:<br />
                <code style={{ background: "#eee", padding: "4px 8px", borderRadius: "4px", display: "inline-block", marginTop: "10px" }}>
                  {window.location.pathname}
                </code>
              </p>
              <a
                href="/login"
                style={{ display: "inline-block", marginTop: "24px", padding: "12px 28px", background: "#111", color: "#fff", borderRadius: "6px", textDecoration: "none" }}
              >
                Go to Login
              </a>
            </div>
          } 
        />
      </Routes>
    </Router>
  );
};

export default AppRoutes;