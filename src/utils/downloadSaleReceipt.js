import { apiFetch, apiUrl } from "./apiClient.js";
const API_BASE_URL = apiUrl("/api");
const PAGE_MARGIN = 14;

const formatMoney = (value) => `R ${Number(value || 0).toFixed(2)}`;

const formatDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const createFallbackSaleReceipt = ({
  response,
  storeId,
  storeName,
  recorderName,
  paymentMethod,
  amountPaid,
  items,
}) => {
  const total = Number(response.total);
  const paid = Number(amountPaid);
  if (!response.saleId || !Number.isFinite(total) || !Number.isFinite(paid)) {
    throw new Error("Receipt details are missing from the recorded sale.");
  }

  return {
    saleId: response.saleId,
    recordedAt: new Date().toISOString(),
    paymentMethod,
    total,
    amountPaid: paid,
    change: Number(response.change ?? Math.max(0, paid - total)),
    store: {
      id: Number(storeId),
      name: storeName || `Store ${storeId}`,
      logoFileName: "store-logo",
    },
    recordedBy: { name: recorderName || "Staff Member", role: "Staff" },
    items: items.map((item) => ({
      ...item,
      lineTotal: Math.round(Number(item.unitPrice) * Number(item.quantity) * 100) / 100,
    })),
  };
};

const loadStoreLogo = async (store) => {
  if (!store?.logoFileName || !store.id) {
    return { dataUrl: null, aspectRatio: 1, warning: "No store logo is saved for this store." };
  }

  const response = await apiFetch(`${API_BASE_URL}/stores/${store.id}/logo`);
  if (response.status === 404) {
    return { dataUrl: null, aspectRatio: 1, warning: "The store logo could not be found." };
  }
  if (!response.ok) {
    return { dataUrl: null, aspectRatio: 1, warning: "The store logo could not be loaded." };
  }

  const objectUrl = URL.createObjectURL(await response.blob());
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("The store logo image is invalid."));
      element.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the store logo for the receipt.");
    context.drawImage(image, 0, 0);
    return {
      dataUrl: canvas.toDataURL("image/png"),
      aspectRatio: image.naturalWidth / image.naturalHeight,
      warning: "",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

export const createSaleReceiptPdf = async (receipt) => {
  if (!receipt?.saleId || !Array.isArray(receipt.items)) {
    throw new Error("Receipt details are unavailable.");
  }

  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  let logo = { dataUrl: null, aspectRatio: 1, warning: "" };
  try {
    logo = await loadStoreLogo(receipt.store);
  } catch (error) {
    logo.warning = error.message || "The store logo could not be loaded.";
  }

  let y = 16;
  const storeNameX = logo.dataUrl ? 43 : PAGE_MARGIN;
  if (logo.dataUrl) {
    const logoBoxSize = 24;
    const logoWidth = logo.aspectRatio >= 1 ? logoBoxSize : logoBoxSize * logo.aspectRatio;
    const logoHeight = logo.aspectRatio >= 1 ? logoBoxSize / logo.aspectRatio : logoBoxSize;
    pdf.addImage(
      logo.dataUrl,
      "PNG",
      PAGE_MARGIN + (logoBoxSize - logoWidth) / 2,
      14 + (logoBoxSize - logoHeight) / 2,
      logoWidth,
      logoHeight
    );
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  const storeNameLines = pdf.splitTextToSize(receipt.store?.name || "Store", pageWidth - storeNameX - PAGE_MARGIN);
  pdf.text(storeNameLines, storeNameX, y);
  y += storeNameLines.length * 7 + 1;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  const storeDetails = [
    receipt.store?.registrationNumber && `Registration: ${receipt.store.registrationNumber}`,
    receipt.store?.address,
    receipt.store?.contactNumber && `Tel: ${receipt.store.contactNumber}`,
    receipt.store?.email,
  ].filter(Boolean);
  storeDetails.forEach((detail) => {
    const detailLines = pdf.splitTextToSize(String(detail), pageWidth - storeNameX - PAGE_MARGIN);
    pdf.text(detailLines, storeNameX, y);
    y += detailLines.length * 4.5;
  });

  y = Math.max(y, 43);
  pdf.setDrawColor(210, 210, 210);
  pdf.line(PAGE_MARGIN, y, pageWidth - PAGE_MARGIN, y);
  y += 8;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("SALES RECEIPT", PAGE_MARGIN, y);
  y += 8;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(`Receipt / Sale ID: ${receipt.saleId}`, PAGE_MARGIN, y);
  y += 5;
  pdf.text(`Date and time: ${formatDateTime(receipt.recordedAt)}`, PAGE_MARGIN, y);
  y += 5;
  pdf.text(`Recorded by: ${receipt.recordedBy?.name || "Unknown"}`, PAGE_MARGIN, y);
  y += 5;
  const recorderRole = [receipt.recordedBy?.role, receipt.recordedBy?.subRole].filter(Boolean).join(" - ");
  if (recorderRole) {
    pdf.text(`Staff role: ${recorderRole}`, PAGE_MARGIN, y);
    y += 5;
  }
  if (receipt.recordedBy?.id) {
    pdf.text(`Recorder ID: ${receipt.recordedBy.id}`, PAGE_MARGIN, y);
    y += 5;
  }
  pdf.text(`Payment method: ${receipt.paymentMethod}`, PAGE_MARGIN, y);
  y += 9;

  const drawItemsHeader = () => {
    pdf.setFillColor(242, 243, 245);
    pdf.rect(PAGE_MARGIN, y - 4, pageWidth - PAGE_MARGIN * 2, 8, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text("Item", PAGE_MARGIN + 2, y + 1);
    pdf.text("Qty", 123, y + 1, { align: "right" });
    pdf.text("Unit price", 159, y + 1, { align: "right" });
    pdf.text("Amount", pageWidth - PAGE_MARGIN - 2, y + 1, { align: "right" });
    y += 9;
  };

  drawItemsHeader();
  receipt.items.forEach((item) => {
    const itemNameLines = pdf.splitTextToSize(String(item.name || "Item"), 82);
    const identifiers = [
      item.productId && `Product ID: ${item.productId}`,
      item.barcode && `Barcode: ${item.barcode}`,
    ].filter(Boolean);
    const detailLines = identifiers.length ? pdf.splitTextToSize(identifiers.join(" | "), 82) : [];
    const rowHeight = Math.max(7, itemNameLines.length * 4.5 + detailLines.length * 4);

    if (y + rowHeight > pageHeight - 22) {
      pdf.addPage();
      y = 17;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text(`Sale #${receipt.saleId} (continued)`, PAGE_MARGIN, y);
      y += 8;
      drawItemsHeader();
    }

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(itemNameLines, PAGE_MARGIN + 2, y);
    if (detailLines.length) {
      pdf.setFontSize(7);
      pdf.setTextColor(100, 100, 100);
      pdf.text(detailLines, PAGE_MARGIN + 2, y + itemNameLines.length * 4.5);
      pdf.setTextColor(0, 0, 0);
    }
    pdf.setFontSize(9);
    pdf.text(String(item.quantity), 123, y, { align: "right" });
    pdf.text(formatMoney(item.unitPrice), 159, y, { align: "right" });
    pdf.text(formatMoney(item.lineTotal), pageWidth - PAGE_MARGIN - 2, y, { align: "right" });
    y += rowHeight;
    pdf.setDrawColor(225, 225, 225);
    pdf.line(PAGE_MARGIN, y, pageWidth - PAGE_MARGIN, y);
    y += 5;
  });

  if (y + 36 > pageHeight - 18) {
    pdf.addPage();
    y = 20;
  }

  const summaryX = pageWidth - PAGE_MARGIN - 2;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("Total", 125, y);
  pdf.text(formatMoney(receipt.total), summaryX, y, { align: "right" });
  y += 7;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("Amount paid", 125, y);
  pdf.text(formatMoney(receipt.amountPaid), summaryX, y, { align: "right" });
  y += 5;
  pdf.text("Change", 125, y);
  pdf.text(formatMoney(receipt.change), summaryX, y, { align: "right" });
  y += 13;

  pdf.setFontSize(8);
  pdf.setTextColor(90, 90, 90);
  pdf.text("Please keep this receipt and quote the Sale ID for any return or enquiry.", PAGE_MARGIN, y);
  if (logo.warning) {
    y += 5;
    pdf.text(logo.warning, PAGE_MARGIN, y);
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.setTextColor(120, 120, 120);
    pdf.text(`Sale #${receipt.saleId} | Page ${page} of ${pageCount}`, pageWidth / 2, pageHeight - 8, {
      align: "center",
    });
  }

  return { blob: pdf.output("blob"), warning: logo.warning };
};
