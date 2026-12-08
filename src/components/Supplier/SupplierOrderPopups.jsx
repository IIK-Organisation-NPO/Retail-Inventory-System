// src/components/Supplier/SupplierOrderPopups.jsx
// Popups for the supplier Orders page: Confirm order, Can't supply, and order Details
import { useState } from "react";
import { PopupShell } from "../Store Owner/StoreOwner_StockIn_popup";
import formatRand from "../../utils/formatRand";
import formatOrderDate from "../../utils/formatOrderDate";
import "../../Style/components/Supplier/SupplierOrderPopups.css";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

const CANT_SUPPLY_REASONS = [
  "Out of stock",
  "Not enough stock for the full order",
  "Can't deliver by the date",
  "Can't deliver to these stores",
  "Other",
];

/* Shared: order summary shown on the Confirm and Details popups */
const OrderSummary = ({ order }) => {
  // Safeguards to prevent crashes if backend data is missing these fields
  const deliveries = order.deliveries || [];
  const notInOrder = order.notInOrder || [];
  
  const deliveryCount = deliveries.filter((delivery) => delivery.fulfillment === "delivery").length;
  const collectionCount = deliveries.filter((delivery) => delivery.fulfillment === "collection").length;
  const collectionReadyFrom = deliveries.find((delivery) => delivery.collectionReadyFrom)?.collectionReadyFrom;

  return (
    <>
      <span className="sop-chip">
        Accepted by {deliveries.length} of {plural(order.storesInRequest || 1, "store")}
      </span>

      <dl className="sop-rows">
        <div><dt>Order</dt><dd>PO-{order.id}</dd></div>
        <div><dt>Product</dt><dd>{order.product}</dd></div>
        <div><dt>Quantity accepted</dt><dd>{order.quantity} units</dd></div>
        <div><dt>Unit price</dt><dd>{formatRand(order.unitPrice || 0)}</dd></div>
        <div><dt>Total</dt><dd>{formatRand((order.quantity || 0) * (order.unitPrice || 0))}</dd></div>
        <div><dt>Your minimum order</dt><dd>{order.minimumOrder || 0} units</dd></div>
        <div><dt>Deliver by</dt><dd>{formatOrderDate(order.deliverBy)}</dd></div>
        {collectionReadyFrom && (
          <div><dt>Collection ready from</dt><dd>{formatOrderDate(collectionReadyFrom)}</dd></div>
        )}
      </dl>

      <h3 className="sop-subtitle">
        Delivery and collection: {plural(deliveryCount, "delivery")}, {plural(collectionCount, "collection")}
      </h3>
      
      {deliveries.length > 0 ? (
        <ul className="sop-stores">
          {deliveries.map((delivery, index) => (
            <li key={`${delivery.store}-${index}`}>
              <div>
                <strong>{delivery.store}</strong>
                <span>{delivery.fulfillmentDetails ?? delivery.address}</span>
              </div>
              <div className="sop-stores-amount">
                <strong>{delivery.units} units</strong>
                <span>{formatRand(delivery.units * (order.unitPrice || 0))}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sop-note" style={{ fontStyle: "italic" }}>
          Delivery details are not yet available for this order.
        </p>
      )}

      {notInOrder.map((item, index) => (
        <p key={`${item.store}-${index}`} className="sop-excluded">
          {item.store} ({item.units} units) has not accepted and is not part of this order.
        </p>
      ))}
    </>
  );
};

/* Popup 1: Confirm order */
export const SupplierConfirmOrderPopup = ({ order, onClose, onConfirm, onCantSupply }) => {
  const [canSupply, setCanSupply] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleConfirm = async () => {
    setIsSubmitting(true);
    setError("");
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`http://localhost:5000/api/supplier/orders/${order.id}/confirm`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to confirm order");
      
      // Callback to the parent to refresh the list and close
      if (onConfirm) onConfirm();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PopupShell title="Confirm order" onClose={onClose}>
      <div className="sop">
        <OrderSummary order={order} />

        <label className="sop-check">
          <input
            type="checkbox"
            checked={canSupply}
            onChange={(e) => setCanSupply(e.target.checked)}
            disabled={isSubmitting}
          />
          <span>I can supply this order in full by the date above.</span>
        </label>

        <p className="sop-note">Confirming tells the stores that this order is on its way.</p>
        
        {error && <p className="sop-error" style={{ color: "red", fontSize: "14px" }}>{error}</p>}

        <div className="sop-actions">
          <button
            type="button"
            className="sop-button sop-button-primary"
            disabled={!canSupply || isSubmitting}
            onClick={handleConfirm}
          >
            {isSubmitting ? "Confirming..." : "Confirm order"}
          </button>
          <button type="button" className="sop-button sop-button-outline" onClick={onCantSupply} disabled={isSubmitting}>
            Can&apos;t supply
          </button>
        </div>
      </div>
    </PopupShell>
  );
};

/* Popup 2: Can't supply this order */
export const SupplierCantSupplyPopup = ({ order, onClose, onCancel, onDecline }) => {
  const [reason, setReason] = useState(CANT_SUPPLY_REASONS[0]);
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");
    
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`http://localhost:5000/api/supplier/orders/${order.id}/decline`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ reason, note: note.trim() })
      });
      
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to decline order");
      
      if (onDecline) onDecline();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PopupShell title="Can't supply this order" onClose={onClose}>
      <form className="sop" onSubmit={handleSubmit}>
        <p className="sop-intro">Tell the stores why, so they can find another supplier.</p>

        <div className="sp-field">
          <label htmlFor="sop-reason">Reason</label>
          <select
            id="sop-reason"
            className="sp-input sp-select"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
            disabled={isSubmitting}
          >
            {CANT_SUPPLY_REASONS.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>

        <div className="sp-field">
          <label htmlFor="sop-note">Note (optional)</label>
          <textarea
            id="sop-note"
            className="sp-input sop-textarea"
            rows={3}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <p className="sop-info">The stores will be told straight away.</p>
        
        {error && <p className="sop-error" style={{ color: "red", fontSize: "14px" }}>{error}</p>}

        <div className="sop-actions">
          <button type="submit" className="sop-button sop-button-danger" disabled={isSubmitting}>
            {isSubmitting ? "Declining..." : "Decline order"}
          </button>
          <button type="button" className="sop-button sop-button-outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </button>
        </div>
      </form>
    </PopupShell>
  );
};

/* Popup 3: Order details (View) */
export const SupplierOrderDetailsPopup = ({ order, onClose }) => (
  <PopupShell title="Details" onClose={onClose}>
    <div className="sop">
      <OrderSummary order={order} />
    </div>
  </PopupShell>
);