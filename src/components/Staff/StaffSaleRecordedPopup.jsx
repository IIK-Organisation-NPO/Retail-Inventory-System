// src/components/Staff/StaffSaleRecordedPopup.jsx
import { PopupShell } from "../Store Owner/StoreOwner_StockIn_popup";
import formatRand from "../../utils/formatRand";
import "../../Style/Staff/StaffSaleRecordedPopup.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const formatRecordedAt = (date) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const StaffSaleRecordedPopup = ({
  sale,
  receiptError,
  receiptPdfUrl,
  isPreparingReceipt,
  onPrepareReceipt,
  onClose,
  onNewSale,
}) => (
  <PopupShell title={sale.pendingSync ? "Sale saved offline" : "Sale recorded"} onClose={onClose}>
      <div className="staff-sale-recorded">
        <div
          className="staff-sale-recorded-check"
          aria-label={sale.pendingSync ? "Sale queued for sync" : "Sale successful"}
          role="img"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 12 4.5 4.5L19 7" />
          </svg>
        </div>

        <p className="staff-sale-recorded-date">{formatRecordedAt(sale.recordedAt)}</p>
        <p className="staff-sale-recorded-reference">
          Receipt / Sale ID: {sale.saleId}
        </p>
        {sale.pendingSync && (
          <p className="staff-sale-recorded-stock" role="status">
            Saved on this device. The sale will sync when internet returns; this receipt is provisional until then.
          </p>
        )}

        {receiptPdfUrl ? (
          <a
            className="staff-sale-recorded-receipt"
            href={receiptPdfUrl}
            download={`receipt-${sale.saleId}.pdf`}
          >
            Download / Print PDF Receipt
          </a>
        ) : (
          <button
            type="button"
            className="staff-sale-recorded-receipt"
            onClick={onPrepareReceipt}
            disabled={isPreparingReceipt}
          >
            {isPreparingReceipt ? "Preparing PDF..." : "Prepare PDF receipt"}
          </button>
        )}
        {receiptError && <p className="staff-sale-receipt-error" role="alert">{receiptError}</p>}

        <div className="staff-sale-recorded-summary">
          <div>
            <span>Total</span>
            <strong>{formatRand(sale.total)}</strong>
          </div>
          {sale.payment === "Cash" ? (
            <>
              <div>
                <span>Cash received</span>
                <strong>{formatRand(sale.received)}</strong>
              </div>
              <div>
                <span>Change</span>
                <strong>{formatRand(sale.change)}</strong>
              </div>
            </>
          ) : (
            <div>
              <span>Payment</span>
              <strong>{sale.payment}</strong>
            </div>
          )}
        </div>

        {sale.stockUpdated && sale.stockUpdated.length > 0 && (
          <p className="staff-sale-recorded-stock">
            Stock updated: {sale.stockUpdated.map(({ product, onHand }) => `${product} ${onHand}`).join(", ")}.
          </p>
        )}

        <button type="button" className="staff-sale-recorded-new" onClick={onNewSale}>
          New sale
        </button>
      </div>
  </PopupShell>
);

export default StaffSaleRecordedPopup;