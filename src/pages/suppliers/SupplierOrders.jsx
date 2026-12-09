import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import {
  SupplierConfirmOrderPopup,
  SupplierCantSupplyPopup,
  SupplierOrderDetailsPopup,
} from "../../components/Supplier/SupplierOrderPopups";
import formatRand from "../../utils/formatRand";
import formatOrderDate from "../../utils/formatOrderDate";
import { notifyCountsChanged } from "../../utils/supplierCounts";
import "../../Style/components/Supplier/SupplierDashboard.css";
import "../../Style/components/Supplier/SupplierOrders.css";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "awaiting", label: "Awaiting confirmation" },
  { key: "confirmed", label: "Confirmed" },
  { key: "dispatched", label: "Dispatched" },
  { key: "delivered", label: "Delivered" },
];

const STATUS_LABELS = {
  awaiting: "Awaiting confirmation",
  confirmed: "Confirmed",
  declined: "Can't supply",
  dispatched: "Dispatched",
  delivered: "Delivered",
};

const API_BASE = "http://localhost:5000";

// Database status -> status used by this page and its popups
const PAGE_STATUS = {
  Pending: "awaiting",
  Accepted: "confirmed",
  Declined: "declined",
  Dispatched: "dispatched",
  Delivered: "delivered",
};

const NEXT_STEP = {
  confirmed: { action: "dispatch", label: "Mark dispatched" },
  dispatched: { action: "deliver", label: "Mark delivered" },
};

const apiRequest = async (path = "", options = {}) => {
  const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
  const res = await fetch(`${API_BASE}/api/supplier/orders${path}`, {
    ...options,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || `Request failed (${res.status}).`);
  return body;
};

// Same shape the page and popups already use
const toViewModel = (o) => ({
  key: o.id,
  id: o.reference,
  product: o.product || "—",
  quantity: o.quantity ?? 0,
  unitPrice: o.unitPrice ?? 0,
  total: o.total ?? 0,
  deliverBy: o.dueDate || o.orderedOn,
  status: PAGE_STATUS[o.status] || "awaiting",
  minimumOrder: o.minimumOrder ?? 0,
  storesInRequest: o.storesInRequest ?? 0,
  // Only stores that accepted this supplier's quote are named
  deliveries: o.deliveries || [],
  notInOrder: o.notInOrder || [],
});

const fetchOrders = async () => {
  const body = await apiRequest();
  return { companyName: body.companyName, orders: body.orders.map(toViewModel) };
};

const SupplierOrders = () => {
  const [data, setData] = useState({ companyName: "", orders: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [activeFilter, setActiveFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  // Which popup is open: { type: "confirm" | "cantSupply" | "details", orderId }
  const [popup, setPopup] = useState(null);

  const { companyName, orders } = data;

  useEffect(() => {
    let cancelled = false;
    fetchOrders()
      .then((result) => { if (!cancelled) setData(result); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const reload = async () => {
    setError("");
    try {
      setData(await fetchOrders());
    } catch (err) {
      setError(err.message);
    }
  };

  const visibleOrders =
    activeFilter === "all" ? orders : orders.filter((order) => order.status === activeFilter);

  // Show the delivery list for the chosen order, or the first one in the current filter
  const selectedOrder =
    visibleOrders.find((order) => order.id === selectedId) ?? visibleOrders[0] ?? null;

  const popupOrder = popup ? orders.find((order) => order.id === popup.orderId) : null;

  const openPopup = (type, orderId) => {
    setSelectedId(orderId);
    setPopup({ type, orderId });
  };

  const closePopup = () => setPopup(null);

  // action is "accept", "decline", "dispatch" or "deliver"
  const updateOrder = async (id, action, details = {}) => {
    const order = orders.find((item) => item.id === id);
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/${order.key}/${action}`, {
        method: "PATCH",
        body: JSON.stringify(details),
      });
      await reload();
      // The order moved on, so the sidebar "Orders" number changes
      notifyCountsChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setPopup(null);
      setSaving(false);
    }
  };

  const handleConfirm = () => updateOrder(popup.orderId, "accept");

  const handleDecline = ({ reason, note }) =>
    updateOrder(popup.orderId, "decline", { reason, note });

  return (
    <div className="supplier-dashboard-layout">
      <SupplierSidebar />

      <main className="supplier-dashboard-main supplier-orders">
        <header className="supplier-dashboard-header">
          <h1>Orders</h1>
          <div className="supplier-dashboard-account">
            <Link
              to="/supplier/company-profile"
              className="supplier-company-pill"
              aria-label="Company profile"
            >
              <span className="supplier-company-initials" aria-hidden="true">{companyName?.[0]?.toUpperCase() || "S"}</span>
              <span>{companyName || "Supplier"}</span>
            </Link>
            <SupplierUserMenu />
          </div>
        </header>

        {loading && <p role="status">Loading orders…</p>}
        {error && (
          <div role="alert" style={{ color: "#b00020" }}>
            <p>{error}</p>
            <button type="button" className="supplier-orders-link" onClick={reload}>Reload orders</button>
          </div>
        )}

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
          <h2 id="supplier-orders-title">Orders from accepted quotations</h2>

          {visibleOrders.length === 0 ? (
            <p className="supplier-orders-empty">No orders here yet.</p>
          ) : (
            <div className="supplier-dashboard-table-wrap">
              <table className="supplier-dashboard-table supplier-orders-list">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Product</th>
                    <th scope="col">Quantity</th>
                    <th scope="col">Unit price</th>
                    <th scope="col">Total</th>
                    <th scope="col">Deliver by</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="supplier-visually-hidden">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleOrders.map((order) => (
                    <tr key={order.id} className={order.id === selectedOrder?.id ? "selected" : ""}>
                      <td>{order.id}</td>
                      <td>{order.product}</td>
                      <td>{order.quantity}</td>
                      <td>{formatRand(order.unitPrice)}</td>
                      <td>{formatRand(order.total)}</td>
                      <td>{formatOrderDate(order.deliverBy, false)}</td>
                      <td>
                        <span className={`supplier-dashboard-status supplier-orders-status ${order.status}`}>
                          {STATUS_LABELS[order.status]}
                        </span>
                      </td>
                      <td className="supplier-orders-action">
                        {order.status === "awaiting" ? (
                          <button
                            type="button"
                            className="supplier-orders-confirm-button"
                            onClick={() => openPopup("confirm", order.id)}
                          >
                            Confirm order
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="supplier-orders-link"
                            onClick={() => openPopup("details", order.id)}
                            aria-label={`View details for ${order.id}`}
                          >
                            View
                          </button>
                        )}
                        {NEXT_STEP[order.status] && (
                          <button
                            type="button"
                            className="supplier-orders-confirm-button"
                            disabled={saving}
                            onClick={() => updateOrder(order.id, NEXT_STEP[order.status].action)}
                          >
                            {NEXT_STEP[order.status].label}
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

        {selectedOrder && (
          <>
            <p className="supplier-orders-summary">
              <span className="supplier-orders-summary-chip">{selectedOrder.id}</span>
              <span>
                {selectedOrder.quantity} units ordered. Your minimum order is {selectedOrder.minimumOrder} units.
              </span>
            </p>

            <section
              className="supplier-dashboard-panel supplier-orders-delivery"
              aria-labelledby="supplier-delivery-title"
            >
              <div className="supplier-dashboard-panel-header">
                <h2 id="supplier-delivery-title">
                  Delivery list for {selectedOrder.id}: {selectedOrder.product}
                </h2>
              </div>

              {selectedOrder.deliveries.length === 0 ? (
                <p className="supplier-orders-empty">No stores have accepted your quotation yet.</p>
              ) : (
                <div className="supplier-dashboard-table-wrap">
                  <table className="supplier-dashboard-table">
                    <thead>
                      <tr>
                        <th scope="col">Store</th>
                        <th scope="col">Delivery or collection</th>
                        <th scope="col">Address</th>
                        <th scope="col">Contact</th>
                        <th scope="col">Units</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedOrder.deliveries.map((delivery) => (
                        <tr key={`${delivery.store}-${delivery.address}`}>
                          <td>{delivery.store}</td>
                          <td>{delivery.fulfillment === "collection" ? "Collection" : "Delivery"}</td>
                          <td>{delivery.address || "—"}</td>
                          <td>
                            {delivery.contact || "—"}
                            {delivery.phone ? ` · ${delivery.phone}` : ""}
                          </td>
                          <td>{delivery.units}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedOrder.notInOrder.length > 0 && (
                <p className="supplier-orders-empty">
                  Not in this order:{" "}
                  {selectedOrder.notInOrder
                    .map((item) => `${item.store} (${item.units} units)`)
                    .join(", ")}
                </p>
              )}
            </section>
          </>
        )}

        <p className="supplier-orders-footnote">
          Confirm each order to show you can supply it. If you cannot, choose Can&apos;t supply on the
          confirmation card.
        </p>
      </main>

      {popupOrder && popup.type === "confirm" && (
        <SupplierConfirmOrderPopup
          order={popupOrder}
          onClose={closePopup}
          onConfirm={handleConfirm}
          onCantSupply={() => setPopup({ type: "cantSupply", orderId: popupOrder.id })}
        />
      )}

      {popupOrder && popup.type === "cantSupply" && (
        <SupplierCantSupplyPopup
          onClose={closePopup}
          onCancel={() => setPopup({ type: "confirm", orderId: popupOrder.id })}
          onDecline={handleDecline}
        />
      )}

      {popupOrder && popup.type === "details" && (
        <SupplierOrderDetailsPopup order={popupOrder} onClose={closePopup} />
      )}
    </div>
  );
};

export default SupplierOrders;