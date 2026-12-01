// src/components/Staff/StaffSaleRecordedPopup.jsx
import { useState } from "react";
import { PopupShell } from "../Store Owner/StoreOwner_StockIn_popup";
import formatRand from "../../utils/formatRand";
import { readStoreLogo } from "../../data/stores";
import "../../Style/Staff/StaffSaleRecordedPopup.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const API = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");

const formatRecordedAt = (date) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const StaffSaleRecordedPopup = ({ sale, onClose, onNewSale, onUpdateSale }) => {
  const [logoError, setLogoError] = useState(false);
  const storeId = sale.storeId || localStorage.getItem("activeStoreId") || "";
  const storeName = sale.storeName || "Store";
  const storeLogo = readStoreLogo(storeId) || (
    storeId ? `${API}/stores/${encodeURIComponent(storeId)}/logo` : ""
  );

  return (
    <PopupShell title="Sale recorded" onClose={onClose}>
      <div className="staff-sale-recorded">
        {storeLogo && !logoError && (
          <div className="staff-sale-recorded-logo">
            <img
              src={storeLogo}
              alt={`${storeName} logo`}
              onError={() => setLogoError(true)}
            />
          </div>
        )}

        <div className="staff-sale-recorded-check" aria-label="Sale successful" role="img">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 12 4.5 4.5L19 7" />
          </svg>
        </div>

        <div className="staff-sale-recorded-summary">
          <div>
            <span>Sale ID</span>
            <strong>{sale.saleId}</strong>
          </div>
          <div className="staff-sale-recorded-products">
            <span>Products sold</span>
            <div>
              {sale.items.map((item) => (
                <div className="staff-sale-recorded-product" key={item.productId}>
                  <strong>{item.product}</strong>
                  <strong>{formatRand(item.price * item.qty)}</strong>
                  <span>{item.qty} × {formatRand(item.price)}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <span>Total</span>
            <strong>{formatRand(sale.total)}</strong>
          </div>
          <div>
            <span>Payment method</span>
            <strong>{sale.payment}</strong>
          </div>
          {sale.cashPaid > 0 && (
            <div>
              <span>Cash paid</span>
              <strong>{formatRand(sale.cashPaid)}</strong>
            </div>
          )}
          {sale.cardPaid > 0 && (
            <div>
              <span>Card paid</span>
              <strong>{formatRand(sale.cardPaid)}</strong>
            </div>
          )}
          {sale.cashPaid > 0 && (
            <div>
              <span>Change</span>
              <strong>{formatRand(sale.change)}</strong>
            </div>
          )}
          <div>
            <span>Cashier</span>
            <strong>LN-001</strong>
          </div>
          <div>
            <span>Date and time</span>
            <strong>{formatRecordedAt(sale.recordedAt)}</strong>
          </div>
        </div>
        {sale.cashPaid > 0 && (
          <p className="staff-sale-recorded-note">Change shows only for cash sales.</p>
        )}

        <button type="button" className="staff-sale-recorded-new" onClick={onNewSale}>
          New sale
        </button>
        <button type="button" className="staff-sale-recorded-update" onClick={onUpdateSale}>
          Update sale
        </button>
      </div>
    </PopupShell>
  );
};

export default StaffSaleRecordedPopup;