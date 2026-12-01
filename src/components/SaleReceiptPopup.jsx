import { useState } from "react";
import { PopupShell } from "./Store Owner/StoreOwner_StockIn_popup";
import formatRand from "../utils/formatRand";
import { STORES, readStoreLogo } from "../data/stores";
import "../Style/SaleReceiptPopup.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const RECEIPT_STORE_PROFILE = {
  name: "Fairview Liquor Store",
  registration: "2015/123456/07",
  address: "12 Main Road, Ixopo, KwaZulu-Natal, 3276, Ferass, North West",
  phone: "0785919246",
  email: "qinisomkhungo66@gmail.com",
};

// REMOVED: RECEIPT_ITEMS hardcoded object (no longer needed)

const formatRecordedAt = (date) => {
  if (!date) return "Date unavailable";
  const recordedAt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(recordedAt.getTime())) return "Date unavailable";
  const day = String(recordedAt.getDate()).padStart(2, "0");
  const month = MONTHS[recordedAt.getMonth()];
  const year = recordedAt.getFullYear();
  const time = `${String(recordedAt.getHours()).padStart(2, "0")}:${String(recordedAt.getMinutes()).padStart(2, "0")}`;
  return `${day} ${month} ${year}, ${time}`;
};

const money = (amount) => formatRand(Number(amount) || 0);
const getInitials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

const imageDataToPng = (imageData) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Unable to prepare the store logo for the receipt."));
        return;
      }
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => reject(new Error("Unable to load the store logo for the receipt."));
    image.src = imageData;
  });

// Normalize backend data into the shape the receipt UI expects
const normalizeSale = (sale) => {
  // Combine date + time from backend into a single Date object
  const recordedAt =
    sale.recordedAt ||
    (sale.date && sale.time ? new Date(`${sale.date}T${sale.time}:00`) : null) ||
    (sale.date ? new Date(sale.date) : new Date());

  // Backend returns items as {productId, name, quantity}
  // Receipt expects {product, qty, price}
  const items = (sale.items || []).map((item) => ({
    productId: item.productId,
    barcode: item.barcode,
    product: item.product || item.name || "Sale item",
    qty: item.qty ?? item.quantity ?? 1,
    price: Number(item.price) || 0,
  }));

  return {
    saleId: sale.saleId || sale.id || "UNKNOWN",
    recordedAt,
    items,
    total: Number(sale.total) || 0,
    payment: sale.payment || "Cash",
    cashier: sale.cashier,
    staffRole: sale.staffRole,
    storeId: sale.storeId,
    storeName: sale.storeName || sale.store?.name || "Store",
    storeAddress: sale.storeAddress,
    storePhone: sale.storePhone,
    storeEmail: sale.storeEmail,
    storeRegistration: sale.storeRegistration,
    cashPaid: Number(sale.cashPaid) || 0,
    cardPaid: Number(sale.cardPaid) || 0,
    cashReceived: Number(sale.cashReceived ?? sale.received) || 0,
    change: Number(sale.change) || 0,
    receiptNote: sale.receiptNote,
  };
};

const displaySaleId = (saleId) => {
  const str = String(saleId);
  return str.startsWith("SAL-") ? str.replace(/^SAL-/, "SALE-") : `SALE-${str}`;
};

const SaleReceiptPopup = ({ sale, onClose, onUpdateSale }) => {
  const [downloadError, setDownloadError] = useState("");
  let items;
  if (sale.items?.length) {
    items = sale.items.map((item) => ({
        ...item,
        product: item.product || item.name || "Sale item",
    }));
  } else {
    const savedItems = RECEIPT_ITEMS[sale.saleId];
    const savedItemsTotal = savedItems?.reduce((sum, item) => sum + item.price * item.qty, 0);
    items = savedItems && Math.abs(savedItemsTotal - Number(sale.total)) < 0.01
      ? savedItems
      : [{ productId: null, product: "Sale items", qty: 1, price: Number(sale.total) }];
  }
  const storeName = sale.storeName || sale.store?.name || RECEIPT_STORE_PROFILE.name;
  const matchingStore = STORES.find(
    (store) =>
      String(store.id) === String(sale.storeId) ||
      store.name === sale.storeName
  );
  const storeLogo = readStoreLogo(matchingStore?.id ?? sale.storeId);
  const storeDetails = [
    `Registration: ${sale.storeRegistration || RECEIPT_STORE_PROFILE.registration}`,
    sale.storeAddress || RECEIPT_STORE_PROFILE.address,
    `Tel: ${sale.storePhone || RECEIPT_STORE_PROFILE.phone}`,
    sale.storeEmail || RECEIPT_STORE_PROFILE.email,
  ];
  const cashReceived = Number(sale.cashReceived ?? sale.received ?? sale.cashPaid ?? 0);
  const cardPaid = Number(sale.cardPaid ?? 0);
  const amountPaid = sale.cashReceived != null || sale.received != null
    ? cashReceived + cardPaid
    : sale.cashPaid != null || sale.cardPaid != null
      ? Number(sale.cashPaid ?? 0) + cardPaid
      : Number(sale.total);

  const downloadReceipt = async () => {
    setDownloadError("");
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a5", orientation: "portrait" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 12;
      const columns = { product: margin, quantity: 78, unitPrice: 104, amount: pageWidth - margin };

      const addRule = (y) => {
        pdf.setDrawColor(205, 205, 205);
        pdf.line(margin, y, pageWidth - margin, y);
      };
      const addWrapped = (text, x, y, width, lineHeight = 4) => {
        const lines = pdf.splitTextToSize(String(text), width);
        pdf.text(lines, x, y);
        return y + lines.length * lineHeight;
      };
      const addTableHeader = (y) => {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.text("PRODUCT", columns.product, y);
        pdf.text("QTY", columns.quantity, y, { align: "right" });
        pdf.text("UNIT PRICE", columns.unitPrice, y, { align: "right" });
        pdf.text("AMOUNT", columns.amount, y, { align: "right" });
        addRule(y + 2);
        return y + 8;
      };
      const addFooter = () => {
        const pageCount = pdf.internal.getNumberOfPages();
        for (let page = 1; page <= pageCount; page += 1) {
          pdf.setPage(page);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8);
          pdf.setTextColor(95, 95, 95);
          pdf.text(`Sale #${displaySaleId(saleId)} | Page ${page} of ${pageCount}`, pageWidth / 2, pageHeight - 7, { align: "center" });
        }
      };

      let y = 17;
      pdf.setTextColor(20, 20, 20);
      const brandX = margin + 29;
      if (storeLogo) {
        const logoPng = await imageDataToPng(storeLogo);
        const logoSize = pdf.getImageProperties(logoPng);
        const logoScale = Math.min(24 / logoSize.width, 22 / logoSize.height);
        const logoWidth = logoSize.width * logoScale;
        const logoHeight = logoSize.height * logoScale;
        pdf.addImage(
          logoPng,
          "PNG",
          margin,
          y - 10 + (22 - logoHeight) / 2,
          logoWidth,
          logoHeight
        );
      } else {
        pdf.setFillColor(232, 240, 254);
        pdf.roundedRect(margin, y - 5, 24, 20, 2, 2, "F");
        pdf.setTextColor(35, 75, 135);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(11);
        pdf.text(getInitials(storeName), margin + 12, y + 7, { align: "center" });
      }
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(15);
      pdf.text(storeName, brandX, y);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text("SALES RECEIPT", pageWidth - margin, y, { align: "right" });
      y += 5;
      storeDetails.forEach((detail) => {
        y = addWrapped(detail, brandX, y, pageWidth - margin - brandX);
      });

      y += 3;
      addRule(y);
      y += 7;
      pdf.setFontSize(9);
      const leftDetails = [
        [`Receipt ID: ${displaySaleId(saleId)}`, `Date: ${formatRecordedAt(recordedAt)}`],
        [`Payment: ${payment}`, storeId && `Store ID: ${storeId}`],
        cashier && [`Recorded by: ${cashier}`, staffRole && `Staff role: ${staffRole}`],
      ].filter(Boolean);
      leftDetails.forEach(([left, right]) => {
        pdf.setFont("helvetica", "normal");
        pdf.text(left, margin, y);
        if (right) pdf.text(right, pageWidth - margin, y, { align: "right" });
        y += 5;
      });

      y += 2;
      addRule(y);
      y += 7;
      y = addTableHeader(y);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      items.forEach((item) => {
        const productLines = pdf.splitTextToSize(item.product, columns.quantity - columns.product - 4);
        const detailParts = [
          item.productId != null && `Product ID: ${item.productId}`,
          item.barcode && `Barcode: ${item.barcode}`,
        ].filter(Boolean);
        const detailLines = detailParts.flatMap((d) => pdf.splitTextToSize(d, columns.quantity - columns.product - 4));
        const rowHeight = Math.max(6, (productLines.length + detailLines.length) * 3.5 + 2);
        if (y + rowHeight > pageHeight - 18) {
          pdf.addPage();
          y = addTableHeader(margin + 2);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8);
        }
        pdf.setTextColor(35, 35, 35);
        pdf.text(productLines, columns.product, y);
        pdf.text(String(item.qty), columns.quantity, y, { align: "right" });
        pdf.text(money(item.price), columns.unitPrice, y, { align: "right" });
        pdf.text(money(item.price * item.qty), columns.amount, y, { align: "right" });
        if (detailLines.length) {
          pdf.setTextColor(105, 105, 105);
          pdf.setFontSize(7);
          pdf.text(detailLines, columns.product, y + productLines.length * 3.5);
          pdf.setFontSize(8);
        }
        y += rowHeight;
      });

      y += 1;
      if (y + 45 > pageHeight - 18) {
        pdf.addPage();
        y = margin + 2;
      }
      addRule(y);
      y += 7;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.text("TOTAL", margin, y);
      pdf.text(money(total), pageWidth - margin, y, { align: "right" });
      y += 7;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      if (cashReceived > 0 || cardPaid > 0) {
        pdf.text("Amount paid", margin, y);
        pdf.text(money(amountPaid), pageWidth - margin, y, { align: "right" });
        y += 6;
      }
      if (payment === "Cash" || change > 0) {
        pdf.text("Change", margin, y);
        pdf.text(money(change), pageWidth - margin, y, { align: "right" });
        y += 6;
      }
      if (cashPaid > 0 && cardPaid > 0) {
        pdf.setFontSize(8);
        pdf.text(`Cash: ${money(cashPaid)}   Card: ${money(cardPaid)}`, margin, y);
        y += 6;
      }
      y += 4;
      addRule(y);
      y += 7;
      pdf.setFontSize(8);
      pdf.setTextColor(75, 75, 75);
      if (y + 10 > pageHeight - 18) {
        pdf.addPage();
        y = margin + 2;
      }
      addWrapped(receiptNote || "Thank you for shopping with us. Please keep this receipt for enquiries.", margin, y, pageWidth - margin * 2);
      addFooter();
      pdf.save(`${displaySaleId(saleId)}-receipt.pdf`);
    } catch (error) {
      console.error("Receipt download failed:", error);
      setDownloadError("Unable to download the receipt. Please try again.");
    }
  };

  return (
    <PopupShell
      title="Sales receipt"
      onClose={onClose}
      modalClassName="sale-receipt-modal"
      headerAction={
        <button type="button" className="sale-receipt-download-icon" aria-label="Download receipt" title="Download receipt" onClick={downloadReceipt}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      }
    >
      <div className="sale-receipt">
        <header className="sale-receipt-header">
          <div className="sale-receipt-brand">
            <div className="sale-receipt-logo">
              {storeLogo ? (
                <img src={storeLogo} alt={`${storeName} logo`} />
              ) : (
                <span role="img" aria-label={`${storeName} initials`}>
                  {getInitials(storeName)}
                </span>
              )}
            </div>
            <div className="sale-receipt-brand-details">
              <strong>{storeName}</strong>
              {storeDetails.map((detail) => <span key={detail}>{detail}</span>)}
            </div>
          </div>
          <div className="sale-receipt-title">
            <span>SALES RECEIPT</span>
            <strong>{displaySaleId(saleId)}</strong>
          </div>
        </header>
        <div className="sale-receipt-meta">
          <div><span>Date &amp; time</span><strong>{formatRecordedAt(recordedAt)}</strong></div>
          {cashier && <div><span>Recorded by</span><strong>{cashier}</strong></div>}
          {staffRole && <div><span>Staff role</span><strong>{staffRole}</strong></div>}
          {storeId && <div><span>Store ID</span><strong>{storeId}</strong></div>}
          <div><span>Payment method</span><strong>{payment}</strong></div>
        </div>
        <div className="sale-receipt-table-wrap">
          <table className="sale-receipt-table">
            <thead>
              <tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: "center" }}>No items recorded for this sale.</td></tr>
              ) : (
                items.map((item, index) => (
                  <tr key={`${item.productId ?? item.product}-${index}`}>
                    <td>
                      <strong>{item.product}</strong>
                      {(item.productId != null || item.barcode) && (
                        <small>
                          {item.productId != null && `Product ID: ${item.productId}`}
                          {item.productId != null && item.barcode && " · "}
                          {item.barcode && `Barcode: ${item.barcode}`}
                        </small>
                      )}
                    </td>
                    <td>{item.qty}</td>
                    <td>{money(item.price)}</td>
                    <td>{money(item.price * item.qty)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="sale-receipt-totals">
          <div className="sale-receipt-total"><span>Total</span><strong>{money(total)}</strong></div>
          {(cashReceived > 0 || cardPaid > 0) && (
            <div><span>Amount paid</span><strong>{money(amountPaid)}</strong></div>
          )}
          {(payment === "Cash" || change > 0) && (
            <div><span>Change</span><strong>{money(change)}</strong></div>
          )}
          {cashPaid > 0 && cardPaid > 0 && (
            <small>Cash {money(cashPaid)} · Card {money(cardPaid)}</small>
          )}
        </div>
        <p className="sale-receipt-note">
          {receiptNote || "Thank you for shopping with us. Please keep this receipt for enquiries."}
        </p>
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