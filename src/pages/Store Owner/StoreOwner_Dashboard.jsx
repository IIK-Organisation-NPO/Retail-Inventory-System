import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList } from "recharts";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_AddStaff_popup from "../../components/Store Owner/StoreOwner_AddStaff_popup";
import StoreOwnerProcurementRequestPopup from "../../components/Store Owner/StoreOwnerProcurementRequestPopup";
import { STORES, readSavedStoreId, readStoreLogo } from "../../data/stores";
import {
  readStoreOwnerProcurementRequests,
  saveStoreOwnerProcurementRequest,
} from "../../data/storeOwnerProcurement";
import "../../Style/Store Owner/StoreOwner_Dashboard.css";

// Chart data
const salesData = [
  { day: "Sat", amount: 1420 },
  { day: "Sun", amount: 1690 },
  { day: "Mon", amount: 1250 },
  { day: "Tue", amount: 1980 },
  { day: "Wed", amount: 2210 },
  { day: "Thu", amount: 2640 },
  { day: "Fri", amount: 1842 },
];

const INITIAL_STAFF = [
  { id: 1, name: "Sipho", surname: "Dlamini", mobile: "0820000001", gender: "male", role: "Cashier", storeId: "mseleku", status: "Active" },
  { id: 2, name: "Nomsa", surname: "Zulu", mobile: "0820000002", gender: "female", role: "Stock clerk", storeId: "mseleku", status: "Active" },
  { id: 3, name: "Thabo", surname: "Mkhize", mobile: "0820000003", gender: "male", role: "Cashier", storeId: "mseleku", status: "Disabled" },
];

const PROCUREMENT_NETWORK_ROWS = [
  { id: "request-list-quoted", product: "Product list (3)", myRequest: "3 products", combinedDemand: "Itemized request list", status: "Quoted" },
  { id: "request-list-mixed", product: "Product list (3)", myRequest: "3 products", combinedDemand: "Itemized request list", status: "Mixed status" },
  { id: "request-list-open", product: "Product list (3)", myRequest: "3 products", combinedDemand: "Itemized request list", status: "Open" },
  { id: "apricot-jam", product: "Apricot Jam 300g", myRequest: "70 kg", combinedDemand: "70 kg - 1 store", status: "Cancelled" },
  { id: "apple-juice", product: "Apple Juice 1L", myRequest: "10 L", combinedDemand: "10 L - 1 store", status: "Supplier confirmed" },
  { id: "air-freshener", product: "Air Freshener 300ml", myRequest: "100 unit", combinedDemand: "100 unit - 1 store", status: "Supplier confirmed" },
  { id: "bath-soap", product: "Bath Soap 175g", myRequest: "100 kg", combinedDemand: "100 kg - 1 store", status: "Cancelled" },
];

const Dashboard = () => {
  const navigate = useNavigate();
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [showProcurementRequest, setShowProcurementRequest] = useState(false);
  const [staff, setStaff] = useState(INITIAL_STAFF);
  const [savedProcurementRequests, setSavedProcurementRequests] = useState(readStoreOwnerProcurementRequests);
  const [storeId, setStoreId] = useState(() => readSavedStoreId(STORES));
  const [storeLogo, setStoreLogo] = useState(() => readStoreLogo(readSavedStoreId(STORES)));
  const selectedStore = STORES.find((store) => String(store.id) === String(storeId)) ?? STORES[0];
  const storeInitials = selectedStore.name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isMobileTaken = (mobile) => staff.some((member) => member.mobile === mobile);
  const procurementRows = [
    ...savedProcurementRequests.map((request) => ({
      id: `saved-${request.id}`,
      product: request.product,
      myRequest: request.quantityLabel ?? `${request.quantity} ${request.unit ?? "units"}`,
      combinedDemand: request.products?.length
        ? "Itemized request list"
        : `${request.quantity} ${request.unit ?? "units"} - 1 store`,
      status: request.status === "Pending" ? "Open" : request.status,
    })),
    ...PROCUREMENT_NETWORK_ROWS,
  ];

  return (
    <div className="app-layout">
      {/* Sidebar Component */}
      <StoreOwnerSidebar />

      {/* Main Content Area */}
      <main className="main-content">
        
        {/* Top Header */}
        <header className="dashboard-header">
          <div className="header-left">
            <div className="brand-logo-wrap">
              {storeLogo ? (
                <img src={storeLogo} alt={`${selectedStore.name} logo`} className="brand-logo" />
              ) : (
                <span className="brand-store-initials" role="img" aria-label={`${selectedStore.name} logo`}>
                  {storeInitials}
                </span>
              )}
            </div>
            <div className="header-title">
              <h2>Dashboard</h2>
              <p>{selectedStore.name} • Friday 13 November 2026</p>
            </div>
          </div>
          
          <div className="header-right">
            <StoreOwner_StoreSwitcher
              onChange={(store) => {
                setStoreId(String(store.id));
                setStoreLogo(readStoreLogo(store.id));
              }}
            />
            <span className="sync-status">Synced 2 min ago</span>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/store-owner/sell", { state: { storeId } })}
            >
              Record sale
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => navigate("/store-owner/inventory", { state: { openPopup: "in" } })}
            >
              Stock in
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowProcurementRequest(true)}
            >
              Request stock
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        {/* Alert Banners */}
        <div className="alert-banners">
          <div className="alert alert-danger">
            3 products are below their reorder level. Review stock
          </div>
          <div className="alert alert-info">
            New supplier quote received for Rice, 100 kg
          </div>
        </div>

        {/* Stat Cards Row */}
        <div className="stat-cards-grid">
          <div className="stat-card">
            <span className="stat-label">Sales today</span>
            <h3 className="stat-value">R1,842.50</h3>
            <span className="stat-sub">Sample data</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Transactions today</span>
            <h3 className="stat-value">37</h3>
            <span className="stat-sub">Avg R49.80</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Inventory value</span>
            <h3 className="stat-value">R74,517</h3>
            <span className="stat-sub">52 products</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Low stock</span>
            <h3 className="stat-value text-danger">3</h3>
            <span className="stat-sub">Below reorder level</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Open requests</span>
            <h3 className="stat-value">2</h3>
            <span className="stat-sub">1 with new quote</span>
          </div>
        </div>

        {/* Middle Row: Chart & Top Selling */}
        <div className="dashboard-row">
          {/* Sales Chart */}
          <div className="card chart-card">
            <div className="card-header">
              <h3>Sales, last 7 days</h3>
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate("/store-owner/sell")}
              >
                View sales report
              </button>
            </div>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesData} margin={{ top: 25, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} dy={10} />
                  <YAxis hide />
                  <Bar dataKey="amount" radius={[4, 4, 0, 0]} barSize={40}>
                    {salesData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === 6 ? "#000" : "#d1d5db"} />
                    ))}
                    <LabelList
                      dataKey="amount"
                      position="top"
                      formatter={(value) => `R${Number(value).toLocaleString()}`}
                      fill="#111827"
                      fontSize={10}
                      fontWeight={600}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top Selling */}
          <div className="card top-selling-card">
            <div className="card-header">
              <h3>Top-selling today</h3>
            </div>
            <ul className="top-selling-list">
              <li>
                <span>Coca-Cola 500ml</span>
                <strong>48 sold</strong>
              </li>
              <li>
                <span>Simba Chips Original</span>
                <strong>35 sold</strong>
              </li>
              <li>
                <span>White Star Maize Meal 2.5kg</span>
                <strong>21 sold</strong>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Row: Low Stock & Staff */}
        <div className="dashboard-row">
          {/* Low Stock */}
          <div className="card">
            <div className="card-header">
              <h3>Low stock</h3>
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate("/store-owner/inventory")}
              >
                Open inventory
              </button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>In stock</th>
                  <th>Reorder</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Rama Margarine 500g</td>
                  <td>0</td>
                  <td>6</td>
                  <td><span className="status-pill status-danger">Out of stock</span></td>
                </tr>
                <tr>
                  <td>Clover Fresh Milk 1L</td>
                  <td>9</td>
                  <td>15</td>
                  <td><span className="status-pill status-warning">Low</span></td>
                </tr>
                <tr>
                  <td>Sasko Premium Bread</td>
                  <td>12</td>
                  <td>15</td>
                  <td><span className="status-pill status-warning">Low</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Staff */}
          <div className="card">
            <div className="card-header">
              <h3>Staff</h3>
              <button type="button" className="btn-outline" onClick={() => setShowAddStaff(true)}>
                Add staff
              </button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => (
                  <tr key={member.id}>
                    <td>{member.name} {member.surname}</td>
                    <td>{member.role}</td>
                    <td>
                      <span className={`status-pill ${member.status === "Active" ? "status-neutral" : "status-danger"}`}>
                        {member.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Procurement Network */}
        <div className="card procurement-network-card">
          <div className="card-header procurement-network-header">
            <h3>Procurement network</h3>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setShowProcurementRequest(true)}
            >
              New Request
            </button>
          </div>
          <div className="procurement-network-table-scroll">
            <table className="data-table procurement-network-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>My request</th>
                  <th>Combined demand</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {procurementRows.map((request) => (
                  <tr key={request.id}>
                    <td>
                      <button
                        type="button"
                        className="procurement-network-product"
                        onClick={() => navigate("/store-owner/procurement")}
                      >
                        {request.product}
                      </button>
                    </td>
                    <td>{request.myRequest}</td>
                    <td>{request.combinedDemand}</td>
                    <td>
                      <span className={`status-pill procurement-network-status status-${request.status.toLowerCase().replace(/\s+/g, "-")}`}>
                        {request.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </main>
      {showAddStaff && (
        <StoreOwner_AddStaff_popup
          stores={STORES}
          defaultStoreId={storeId}
          isMobileTaken={isMobileTaken}
          onSave={(member) => setStaff((current) => [
            ...current,
            { ...member, id: Date.now(), status: "Active" },
          ])}
          onClose={() => setShowAddStaff(false)}
        />
      )}
      {showProcurementRequest && (
        <StoreOwnerProcurementRequestPopup
          onClose={() => setShowProcurementRequest(false)}
          onSave={(request) => {
            const saved = saveStoreOwnerProcurementRequest(request);
            if (saved) {
              setSavedProcurementRequests((current) => [request, ...current]);
            }
            return saved;
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;
