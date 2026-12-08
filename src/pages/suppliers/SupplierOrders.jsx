import { useEffect, useState } from "react";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierCompanyPill from "../../components/Supplier/SupplierCompanyPill";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import {
  SupplierCantSupplyPopup,
  SupplierConfirmOrderPopup,
  SupplierOrderDetailsPopup,
} from "../../components/Supplier/SupplierOrderPopups";
import formatOrderDate from "../../utils/formatOrderDate";
import "../../Style/components/Supplier/SupplierDashboard.css";
import "../../Style/components/Supplier/SupplierOrders.css";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "awaiting", label: "Awaiting confirmation" },
  { key: "confirmed", label: "Confirmed" },
];

const getStatus = (status) => {
  const normalized = String(status || "").trim().toLowerCase();
  if (["pending", "awaiting", "awaiting confirmation"].includes(normalized)) return "awaiting";
  if (["confirmed", "accepted"].includes(normalized)) return "confirmed";
  if (["declined", "cancelled", "can't supply"].includes(normalized)) return "declined";
  return normalized.replace(/[^a-z0-9-]/g, "-") || "unknown";
};

const getStatusLabel = (status) => ({
  awaiting: "Awaiting confirmation",
  confirmed: "Confirmed",
  declined: "Can't supply",
}[status] || status.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));

const formatDueDate = (value) => {
  if (!value) return "—";
  const date = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? formatOrderDate(date, false) : "—";
};

const SupplierOrders = () => {
  const [orders, setOrders] = useState([]);
  const [activeFilter, setActiveFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [popupMode, setPopupMode] = useState(null);
  const token = localStorage.getItem("token");
  useEffect(() => {
    let cancelled = false;
    const fetchOrders = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/supplier/orders", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to load orders.");
        if (!Array.isArray(data)) throw new Error("The orders response was invalid.");
        if (cancelled) return;

        setOrders(data.map((order) => ({
          ...order,
          id: String(order.id),
          status: getStatus(order.status),
        })));
        setError("");
      } catch (err) {
        if (!cancelled) setError(err.message || "Failed to load orders.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchOrders();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, token]);

  const visibleOrders = activeFilter === "all"
    ? orders
    : orders.filter((order) => order.status === activeFilter);

  const retryLoadOrders = () => {
    setLoading(true);
    setError("");
    setReloadKey((key) => key + 1);
  };
  const closeOrderPopup = () => {
    setSelectedOrder(null);
    setPopupMode(null);
  };

  return (
    <div className="supplier-dashboard-layout">
      <SupplierSidebar />

      <main className="supplier-dashboard-main supplier-orders">
        <header className="supplier-dashboard-header">
          <h1>Orders</h1>
          <div className="supplier-dashboard-account">
            <SupplierCompanyPill />
            <SupplierUserMenu />
          </div>
        </header>

        <div className="supplier-orders-filters" role="tablist" aria-label="Filter orders">
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={activeFilter === filter.key}
              className={`supplier-orders-filter${activeFilter === filter.key ? " active" : ""}`}
              onClick={() => setActiveFilter(filter.key)}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <section className="supplier-dashboard-panel supplier-orders-panel" aria-labelledby="supplier-orders-title">
          <h2 id="supplier-orders-title">Orders</h2>

          {error && (
            <p className="supplier-orders-empty" role="alert">
              {error}{" "}
              <button type="button" className="supplier-orders-link" onClick={retryLoadOrders}>
                Retry
              </button>
            </p>
          )}

          {loading ? (
            <p className="supplier-orders-empty" role="status">Loading orders…</p>
          ) : !error && visibleOrders.length === 0 ? (
            <p className="supplier-orders-empty">
              {orders.length === 0 ? "No orders have been recorded for this supplier." : "No orders match this filter."}
            </p>
          ) : !error && (
            <div className="supplier-dashboard-table-wrap">
              <table className="supplier-dashboard-table supplier-orders-list">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Product</th>
                    <th scope="col">Quantity</th>
                    <th scope="col">Deliver by</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleOrders.map((order) => (
                    <tr key={order.id}>
                      <td>PO-{order.id}</td>
                      <td>{order.product || "Product unavailable"}</td>
                      <td>{order.quantity ?? "—"} {order.unitOfMeasure || ""}</td>
                      <td>{formatDueDate(order.deliverBy)}</td>
                      <td>
                        <span className={`supplier-dashboard-status supplier-orders-status ${order.status}`}>
                          {getStatusLabel(order.status)}
                        </span>
                      </td>
                      <td className="supplier-orders-action">
                        <button
                          type="button"
                          className="supplier-orders-link"
                          onClick={() => {
                            setSelectedOrder(order);
                            setPopupMode("details");
                          }}
                        >
                          View
                        </button>
                        {order.status === "awaiting" && (
                          <button
                            type="button"
                            className="supplier-orders-confirm-button"
                            onClick={() => {
                              setSelectedOrder(order);
                              setPopupMode("confirm");
                            }}
                          >
                            Confirm
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
      {selectedOrder && popupMode === "confirm" && (
        <SupplierConfirmOrderPopup
          order={selectedOrder}
          onClose={closeOrderPopup}
          onConfirm={retryLoadOrders}
          onCantSupply={() => setPopupMode("decline")}
        />
      )}
      {selectedOrder && popupMode === "decline" && (
        <SupplierCantSupplyPopup
          order={selectedOrder}
          onClose={closeOrderPopup}
          onCancel={() => setPopupMode("confirm")}
          onDecline={retryLoadOrders}
        />
      )}
      {selectedOrder && popupMode === "details" && (
        <SupplierOrderDetailsPopup
          order={selectedOrder}
          onClose={closeOrderPopup}
        />
      )}
    </div>
  );
};

export default SupplierOrders;
