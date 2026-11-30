import { useState } from "react";
import { PopupShell } from "./Store Owner/StoreOwner_StockIn_popup";
import formatRand from "../utils/formatRand";
import "../Style/SaleReceiptPopup.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const RECEIPT_ITEMS = {
  "SAL-016": [
    { productId: 1, product: "Coca-Cola 500ml", qty: 2, price: 26.5 },
    { productId: 2, product: "Simba Chips Original", qty: 1, price: 14.63 },
  ],
  "SAL-013": [
    { productId: 5, product: "Fanta Orange 500ml", qty: 1, price: 20.55 },
  ],
  "SAL-009": [
    { productId: 6, product: "Sprite 500ml", qty: 3, price: 21.45 },
  ],
  "SAL-008": [
    { productId: 3, product: "NikNaks Cheese", qty: 2, price: 15 },
  ],
  "SAL-005": [
    { productId: 5, product: "Fanta Orange 500ml", qty: 2, price: 20.55 },
  ],
  "SAL-001": [
    { productId: 5, product: "Fanta Orange 500ml", qty: 2, price: 20.55 },
  ],
};

const formatRecordedAt = (date) => {
  const day = String(date.getDate()).padStart(2, "0");
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${day} ${month} ${year}, ${time}`;
};

const displaySaleId = (saleId) => saleId.replace(/^SAL-/, "SALE-");

const SaleReceiptPopup = ({ sale, onClose, onUpdateSale }) => {
  const [downloadError, setDownloadError] = useState("");
  const items = RECEIPT_ITEMS[sale.saleId] || [
    { productId: sale.saleId, product: "Sale items", qty: 1, price: sale.total },
  ];

  const downloadReceipt = async () => {
    setDownloadError("");
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a5" });
      let y = 18;
      const addText = (text, x, positionY, options) => {
        pdf.text(String(text), x, positionY, options);
      };

      addText("SpazaNet Receipt", 14, y);
      y += 10;
      addText(`Sale ID: ${displaySaleId(sale.saleId)}`, 14, y);
      y += 8;
      addText("Products sold", 14, y);
      y += 7;

      items.forEach((item) => {
        addText(item.product, 14, y);
        addText(formatRand(item.price * item.qty), 130, y, { align: "right" });
        y += 6;
        addText(`${item.qty} x ${formatRand(item.price)}`, 14, y);
        y += 8;
      });

      y += 2;
      addText(`Total: ${formatRand(sale.total)}`, 14, y);
      y += 8;
      addText(`Payment method: ${sale.payment}`, 14, y);
      y += 8;
      if (sale.payment === "Cash") {
        addText(`Change: ${formatRand(sale.change)}`, 14, y);
        y += 8;
      }
      addText(`Cashier: ${sale.cashier || "LN-001"}`, 14, y);
      y += 8;
      addText(`Date and time: ${formatRecordedAt(sale.recordedAt)}`, 14, y);
      pdf.save(`${displaySaleId(sale.saleId)}-receipt.pdf`);
    } catch (error) {
      console.error("Receipt download failed:", error);
      setDownloadError("Unable to download the receipt. Please try again.");
    }
  };

  return (
    <PopupShell
      title="Receipt"
      onClose={onClose}
      headerAction={
        <button
          type="button"
          className="sale-receipt-download-icon"
          aria-label="Download receipt"
          title="Download receipt"
          onClick={downloadReceipt}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      }
    >
      <div className="sale-receipt">
        <div className="sale-receipt-row">
          <span>Sale ID</span>
          <strong>{displaySaleId(sale.saleId)}</strong>
        </div>
        <div className="sale-receipt-products">
          <span>Products sold</span>
          <div>
            {items.map((item) => (
              <div className="sale-receipt-product" key={item.productId}>
                <strong>{item.product}</strong>
                <strong>{formatRand(item.price * item.qty)}</strong>
                <small>{item.qty} × {formatRand(item.price)}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="sale-receipt-row">
          <span>Total</span>
          <strong>{formatRand(sale.total)}</strong>
        </div>
        <div className="sale-receipt-row">
          <span>Payment method</span>
          <strong>{sale.payment}</strong>
        </div>
        {sale.payment === "Cash" && (
          <div className="sale-receipt-row">
            <span>Change</span>
            <strong>{formatRand(sale.change)}</strong>
          </div>
        )}
        <div className="sale-receipt-row">
          <span>Cashier</span>
          <strong>{sale.cashier || "LN-001"}</strong>
        </div>
        <div className="sale-receipt-row">
          <span>Date and time</span>
          <strong>{formatRecordedAt(sale.recordedAt)}</strong>
        </div>
        {sale.payment === "Cash" && (
          <p className="sale-receipt-note">Change shows only for cash sales.</p>
        )}
        {downloadError && <p className="sale-receipt-error" role="alert">{downloadError}</p>}
        <button type="button" className="sale-receipt-update" onClick={onUpdateSale}>
          Update sale
        </button>
        <button type="button" className="sale-receipt-close" onClick={onClose}>
          Close
        </button>
      </div>
    </PopupShell>
  );
};

export default SaleReceiptPopup;
