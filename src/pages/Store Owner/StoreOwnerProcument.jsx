import { useState } from "react";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import StoreOwnerProcurementRequestPopup from "../../components/Store Owner/StoreOwnerProcurementRequestPopup";
import {
  readStoreOwnerProcurementRequests,
  saveStoreOwnerProcurementRequest,
} from "../../data/storeOwnerProcurement";
import "../../Style/Store Owner/StoreOwnerProcument.css";

const INITIAL_REQUESTS = [
  {
    id: "RL-3",
    product: "Product list (3)",
    products: ["Apple Juice 1L", "Bread Flour 2.5kg", "Cake Flour 1kg"],
    items: [
      { product: "Apple Juice 1L", category: "Beverages", quantity: "95 l", responses: 0, status: "Quoted" },
      { product: "Bread Flour 2.5kg", category: "Groceries", quantity: "41 kg", responses: 0, status: "Quoted" },
      { product: "Cake Flour 1kg", category: "Groceries", quantity: "40 kg", responses: 0, status: "Quoted" },
    ],
    quantity: 3,
    quantityLabel: "3 line items",
    closes: "14 Dec 2026",
    status: "Quoted",
    supplierResponses: 0,
  },
  {
    id: "RL-2",
    product: "Product list (3)",
    products: ["AA Batteries 2 Pack", "Toothpaste 100ml", "Washing Powder 2kg"],
    items: [
      { product: "AA Batteries 2 Pack", category: "Other", quantity: "20 unit", responses: 0, status: "Supplier confirmed" },
      { product: "Toothpaste 100ml", category: "Personal Care", quantity: "12 ml", responses: 0, status: "Supplier confirmed" },
      { product: "Washing Powder 2kg", category: "Household", quantity: "30 unit", responses: 0, status: "Supplier declined" },
    ],
    quantity: 3,
    quantityLabel: "3 line items",
    closes: "14 Dec 2026",
    status: "Mixed status",
    supplierResponses: 0,
  },
  {
    id: "RL-1",
    product: "Product list (3)",
    products: ["Blue Ballpoint Pen", "Body Spray 150ml", "Cake Flour 1kg"],
    items: [
      { product: "Blue Ballpoint Pen", category: "Stationery", quantity: "20 unit", responses: 0, status: "Open" },
      { product: "Body Spray 150ml", category: "Personal Care", quantity: "30 unit", responses: 0, status: "Open" },
      { product: "Cake Flour 1kg", category: "Groceries", quantity: "20 kg", responses: 0, status: "Open" },
    ],
    quantity: 3,
    quantityLabel: "3 line items",
    closes: "14 Dec 2026",
    status: "Open",
    supplierResponses: 0,
  },
  { id: 4, product: "Apricot Jam 900g", quantity: 70, unit: "kg", category: "Groceries", closes: "14 Dec 2026", status: "Cancelled", supplierResponses: 0 },
  { id: 3, product: "Apple Juice 1L", quantity: 10, unit: "l", category: "Beverages", closes: "14 Dec 2026", status: "Supplier confirmed", supplierResponses: 0 },
  { id: 2, product: "Air Freshener 300ml", quantity: 100, unit: "unit", category: "Household", closes: "11 Dec 2026", status: "Supplier confirmed", supplierResponses: 0 },
  { id: 1, product: "Bath Soap 175g", quantity: 100, unit: "kg", category: "Personal Care", closes: "11 Dec 2026", status: "Cancelled", supplierResponses: 0 },
];

const INITIAL_QUOTES = [
  {
    id: "quote-apple-juice",
    requestId: 3,
    product: "Apple Juice 1L",
    supplier: "KwaZulu Fresh Supplies (Pty) Ltd",
    quantity: 10,
    quantityLabel: "10",
    unitPrice: 8,
    delivery: "07 Dec 2026",
    deliveryDate: "07 Dec 2026",
    collectionDate: "07 Dec 2026",
    depot: "durban depot",
    minimumOrder: 1,
    status: "Supplier confirmed",
  },
  {
    id: "quote-air-freshener",
    requestId: 2,
    product: "Air Freshener 300ml",
    supplier: "KwaZulu Fresh Supplies (Pty) Ltd",
    quantity: 100,
    quantityLabel: "100",
    unitPrice: 32,
    delivery: "07 Dec 2026",
    deliveryDate: "07 Dec 2026",
    collectionDate: "07 Dec 2026",
    depot: "Pietermaritzburg depot, 1 Depot Road, Pietermaritzburg, 3201",
    status: "Supplier confirmed",
  },
  {
    id: "quote-list-submitted",
    requestId: "RL-3",
    product: "Product list (3)",
    products: ["Apple Juice 1L", "Bread Flour 2.5kg", "Cake Flour 1kg"],
    quantity: 3,
    quantityLabel: "3 products",
    supplier: "KwaZulu Fresh Supplies (Pty) Ltd",
    unitPrice: 4759,
    delivery: "16 Dec 2026",
    deliveryDate: "16 Dec 2026",
    collectionDate: "16 Dec 2026",
    depot: "Pietermaritzburg depot, 1 Depot Road, Pietermaritzburg, 3201",
    status: "Submitted",
  },
  {
    id: "quote-list-ordered",
    requestId: "RL-2",
    product: "Product list (3)",
    products: ["AA Batteries 2 Pack", "Toothpaste 100ml", "Washing Powder 2kg"],
    quantity: 3,
    quantityLabel: "3 products",
    supplier: "KwaZulu Fresh Supplies (Pty) Ltd",
    unitPrice: 1236,
    delivery: "10 Dec 2026",
    deliveryDate: "10 Dec 2026",
    collectionDate: "10 Dec 2026",
    depot: "Pietermaritzburg depot, 1 Depot Road, Pietermaritzburg, 3201",
    status: "Ordered",
  },
];

const formatRand = (amount) =>
  `R${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const isActiveProcurementRequest = (request) =>
  !["Cancelled", "Closed", "Ordered", "Supplier confirmed"].includes(request.status);

const getCombinedDemand = (requests, quotes) => {
  const activeRequests = requests.filter(isActiveProcurementRequest);
  const activeRequestIds = new Set(activeRequests.map((request) => String(request.id)));
  const demandByProduct = new Map();
  const responsesByProduct = new Map();

  quotes.forEach((quote) => {
    if (!activeRequestIds.has(String(quote.requestId))) return;
    const products = quote.products ?? [quote.product];
    [...new Set(products.filter(Boolean).map((product) => product.trim().toLowerCase()))]
      .forEach((product) => responsesByProduct.set(
        product,
        (responsesByProduct.get(product) ?? 0) + 1
      ));
  });

  activeRequests.forEach((request) => {
    const requestItems = request.items?.length ? request.items : [request];

    requestItems.forEach((item) => {
      if (!item.product) return;

      const quantityValue = item.quantity ?? request.quantity;
      const quantityText = typeof quantityValue === "number"
        ? `${quantityValue} ${item.unit ?? request.unit ?? "unit"}`
        : String(quantityValue ?? "");
      const quantityMatch = quantityText.match(/^([\d,.]+)\s*(.*)$/);
      const quantity = quantityMatch
        ? Number(quantityMatch[1].replace(/,/g, ""))
        : 0;
      const unit = quantityMatch?.[2] || item.unit || request.unit || "unit";
      const productKey = `${item.product.trim().toLowerCase()}|${unit.toLowerCase()}`;
      const existing = demandByProduct.get(productKey) ?? {
        product: item.product.trim(),
        quantity: 0,
        unit,
        stores: new Set(),
        statuses: new Set(),
      };
      const status = (item.status ?? request.status ?? "Open") === "Pending"
        ? "Open"
        : item.status ?? request.status ?? "Open";

      existing.quantity += quantity;
      existing.stores.add(request.storeId ?? request.storeName ?? "current-store");
      existing.statuses.add(status);
      demandByProduct.set(productKey, existing);
    });
  });

  return [...demandByProduct.values()]
    .map((demand) => ({
      ...demand,
      stores: demand.stores.size,
      status: demand.statuses.size === 1 ? [...demand.statuses][0] : "Mixed status",
      supplierResponses: responsesByProduct.get(demand.product.toLowerCase()) ?? 0,
    }))
    .sort((first, second) => first.product.localeCompare(second.product));
};

const ProcurementModal = ({ children, labelledBy, onClose, className = "", backdropClassName = "" }) => (
  <div
    className={["procurement-modal-backdrop", backdropClassName].filter(Boolean).join(" ")}
    onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}
  >
    <section
      className={`procurement-modal ${className}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
    >
      {children}
    </section>
  </div>
);

const StoreOwnerProcument = () => {
  const confirm = useConfirmation();
  const [demandPage, setDemandPage] = useState(0);
  const [requests, setRequests] = useState(() => [
    ...readStoreOwnerProcurementRequests(),
    ...INITIAL_REQUESTS,
  ]);
  const [quotes, setQuotes] = useState(INITIAL_QUOTES);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestDetails, setRequestDetails] = useState(null);
  const [quoteDetails, setQuoteDetails] = useState(null);
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [confirmedQuote, setConfirmedQuote] = useState(null);
  const [deliveryMethod, setDeliveryMethod] = useState("delivery");
  const [confirmationChecked, setConfirmationChecked] = useState(false);

  const selectedRequest = selectedQuote
    ? requests.find((request) => request.id === selectedQuote.requestId)
    : null;
  const quoteDetailsRequest = quoteDetails
    ? requests.find((request) => request.id === quoteDetails.requestId)
    : null;
  const quoteTotal = selectedQuote && selectedRequest
    ? selectedQuote.products
      ? selectedQuote.unitPrice
      : selectedQuote.unitPrice * selectedRequest.quantity
    : 0;
  const requestDetailItems = requestDetails
    ? requestDetails.items ?? [{
        product: requestDetails.product,
        category: requestDetails.category ?? "Other",
        quantity: `${requestDetails.quantity} ${requestDetails.unit ?? "units"}`,
        responses: requestDetails.supplierResponses ?? 0,
        status: requestDetails.status,
      }]
    : [];
  const requestDetailStatus = requestDetails?.status === "Pending" ? "Open" : requestDetails?.status;
  const combinedDemand = getCombinedDemand(requests, quotes);
  const demandPageSize = 7;
  const demandPageCount = Math.max(1, Math.ceil(combinedDemand.length / demandPageSize));
  const currentDemandPage = Math.min(demandPage, demandPageCount - 1);
  const visibleDemand = combinedDemand.slice(
    currentDemandPage * demandPageSize,
    (currentDemandPage + 1) * demandPageSize
  );
  const firstDemandRow = combinedDemand.length === 0
    ? 0
    : currentDemandPage * demandPageSize + 1;
  const lastDemandRow = Math.min((currentDemandPage + 1) * demandPageSize, combinedDemand.length);
  const pendingRequestCount = requests.filter(isActiveProcurementRequest).length;

  const openNewRequest = () => setRequestModalOpen(true);

  const submitRequest = (nextRequest) => {
    if (!saveStoreOwnerProcurementRequest(nextRequest)) return false;
    setRequests((current) => [nextRequest, ...current]);
    return true;
  };

  const refreshRequests = () => {
    setRequests([...readStoreOwnerProcurementRequests(), ...INITIAL_REQUESTS]);
    setQuotes(INITIAL_QUOTES);
  };

  const cancelRequest = async (request) => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Cancel request?",
      question: `Are you sure you want to cancel ${request.product}?`,
      confirmLabel: "Cancel request",
    });
    if (!confirmed) return;
    setRequests((current) => current.map((item) => (
      item.id === request.id ? { ...item, status: "Cancelled" } : item
    )));
  };

  const openQuote = (quote) => {
    setQuoteDetails(quote);
  };

  const continueToOrder = () => {
    if (!quoteDetails) return;
    setSelectedQuote(quoteDetails);
    setQuoteDetails(null);
    setDeliveryMethod("delivery");
    setConfirmationChecked(false);
  };

  const confirmOrder = () => {
    if (!selectedQuote || !selectedRequest || !confirmationChecked) return;
    setRequests((current) => current.map((request) => (
      request.id === selectedRequest.id ? { ...request, status: "Ordered" } : request
    )));
    setQuotes((current) => current.map((quote) => (
      quote.requestId === selectedQuote.requestId
        ? { ...quote, status: quote.id === selectedQuote.id ? "Ordered" : "Not selected" }
        : quote
    )));
    setConfirmedQuote({ quote: selectedQuote, request: selectedRequest });
    setSelectedQuote(null);
  };

  const declineQuote = async () => {
    if (!selectedQuote) return;
    const confirmed = await confirm({
      variant: "danger",
      title: "Decline supplier quote?",
      question: `Are you sure you want to decline the quote from ${selectedQuote.supplier}?`,
      confirmLabel: "Decline quote",
    });
    if (!confirmed) return;

    setQuotes((current) => current.map((quote) => (
      quote.id === selectedQuote.id ? { ...quote, status: "Declined" } : quote
    )));
    setSelectedQuote(null);
  };

  const openRequestDetails = (request) => setRequestDetails(request);

  return (
    <div className="so-layout procurement-layout">
      <StoreOwnerSidebar />
      <main className="so-main procurement-main">
        <header className="so-header procurement-header">
          <h1 className="so-page-title">Procurement</h1>
          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher />
            <button type="button" className="so-btn so-btn-primary" onClick={openNewRequest}>
              Create request
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        <section className="procurement-intro-card">
          <div>
            <h2>Buy together, source locally</h2>
            <p>Create a product request. Eligible suppliers can quote, and you can accept a quote for your store.</p>
          </div>
          <button type="button" className="so-btn so-btn-outline" onClick={refreshRequests}>Refresh</button>
        </section>

        <div className="procurement-demand-summary" aria-label="Procurement demand summary">
          <article className="procurement-demand-summary-card">
            <span>Pending requests</span>
            <strong>{pendingRequestCount}</strong>
            <small>Open or quoted requests from this store</small>
          </article>
          <article className="procurement-demand-summary-card">
            <span>Aggregated demand</span>
            <strong>{combinedDemand.length}</strong>
            <small>Open product groups across requests, including list items</small>
          </article>
          <article className="procurement-demand-summary-card">
            <span>Supplier responses</span>
            <strong>{quotes.length}</strong>
            <small>Quotes received for this store&apos;s requests</small>
          </article>
        </div>

        <section className="procurement-panel procurement-demand-panel" aria-labelledby="procurement-demand-heading">
          <div className="procurement-panel-heading">
            <h2 id="procurement-demand-heading">Combined demand by product</h2>
            <p>Requests are grouped by product. Multi-product lists remain itemized for supplier quotes.</p>
          </div>
          <div className="procurement-table-scroll">
            <table className="procurement-table procurement-demand-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Aggregated demand</th>
                  <th scope="col">Stores</th>
                  <th scope="col">Status</th>
                  <th scope="col">Supplier responses</th>
                </tr>
              </thead>
              <tbody>
                {visibleDemand.map((demand) => (
                  <tr key={`${demand.product}-${demand.unit}`}>
                    <td>{demand.product}</td>
                    <td>{demand.quantity} {demand.unit}</td>
                    <td>{demand.stores}</td>
                    <td>
                      <span className={`procurement-status ${demand.status.toLowerCase().replace(/\s+/g, "-")}`}>
                        {demand.status}
                      </span>
                    </td>
                    <td>{demand.supplierResponses}</td>
                  </tr>
                ))}
                {visibleDemand.length === 0 && (
                  <tr><td className="procurement-empty" colSpan="5">No open product demand yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="procurement-demand-pagination">
            <span>Showing {firstDemandRow}-{lastDemandRow} of {combinedDemand.length}</span>
            <div aria-label="Combined demand pages">
              <button
                type="button"
                onClick={() => setDemandPage((page) => Math.max(0, page - 1))}
                disabled={currentDemandPage === 0}
              >
                Previous
              </button>
              <span>{currentDemandPage + 1} / {demandPageCount}</span>
              <button
                type="button"
                onClick={() => setDemandPage((page) => Math.min(demandPageCount - 1, page + 1))}
                disabled={currentDemandPage >= demandPageCount - 1}
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <section className="procurement-panel" aria-labelledby="procurement-requests-heading">
          <div className="procurement-panel-heading">
            <h2 id="procurement-requests-heading">My requests</h2>
            <p>Track request status and supplier responses for this store.</p>
          </div>
          <div className="procurement-table-scroll">
            <table className="procurement-table procurement-requests-table">
              <thead>
                <tr>
                  <th scope="col">Request ID</th>
                  <th scope="col">Product(s)</th>
                  <th scope="col">Quantity / items</th>
                  <th scope="col">Closes</th>
                  <th scope="col">Supplier responses</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => {
                  const status = request.status === "Pending" ? "Open" : request.status;
                  const requestCode = typeof request.id === "string" && request.id.startsWith("RL-")
                    ? request.id
                    : `#${String(request.id).length > 4 ? "NEW" : request.id}`;
                  const quantityLabel = request.quantityLabel ??
                    `${request.quantity} ${request.unit ?? "units"}`;

                  return (
                    <tr key={request.id}>
                      <td>
                        <button type="button" className="procurement-request-id" onClick={() => openRequestDetails(request)}>
                          {requestCode}
                        </button>
                      </td>
                      <td>{request.product}</td>
                      <td>{quantityLabel}</td>
                      <td>{request.closes}</td>
                      <td>{request.supplierResponses ?? 0}</td>
                      <td><span className={`procurement-status ${status.toLowerCase().replace(/\s+/g, "-")}`}>{status}</span></td>
                      <td>
                        {status === "Open" && (
                          <button type="button" className="procurement-cancel-link" onClick={() => cancelRequest(request)}>
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="procurement-panel" aria-labelledby="procurement-responses-heading">
          <div className="procurement-panel-heading">
            <h2 id="procurement-responses-heading">Supplier responses</h2>
            <p>Review prices and fulfilment options, then choose a quote for your request.</p>
          </div>
          <div className="procurement-table-scroll">
            <table className="procurement-table procurement-response-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Your quantity</th>
                  <th scope="col">Unit price</th>
                  <th scope="col">Delivery date</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((quote) => (
                  <tr key={quote.id}>
                    <td>
                      {quote.products ? (
                        <ul className="procurement-response-products">
                          {quote.products.map((product) => <li key={product}>{product}</li>)}
                        </ul>
                      ) : quote.product}
                    </td>
                    <td>{quote.supplier}</td>
                    <td>{quote.quantityLabel ?? `${quote.quantity} units`}</td>
                    <td>{formatRand(quote.unitPrice)}</td>
                    <td>{quote.deliveryDate}</td>
                    <td><span className={`procurement-status ${quote.status.toLowerCase().replace(/\s+/g, "-")}`}>{quote.status}</span></td>
                    <td>
                      <button type="button" className="procurement-link" onClick={() => openQuote(quote)}>
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {requestModalOpen && (
        <StoreOwnerProcurementRequestPopup
          onClose={() => setRequestModalOpen(false)}
          onSave={submitRequest}
        />
      )}

      {requestDetails && (
        <ProcurementModal
          labelledBy="request-details-title"
          onClose={() => setRequestDetails(null)}
          className="procurement-request-detail-modal"
        >
          <div className="procurement-modal-heading">
            <h2 id="request-details-title">
              {requestDetails.products ? `Request list ${requestDetails.id}` : `Request ${typeof requestDetails.id === "number" ? `#${requestDetails.id}` : requestDetails.id}`}
            </h2>
            <button type="button" className="procurement-close" aria-label="Close" onClick={() => setRequestDetails(null)}>×</button>
          </div>
          <p className="procurement-modal-description">
            {requestDetails.products
              ? `${requestDetails.products.length} products · Closes ${requestDetails.closes}`
              : `${requestDetails.product} · ${requestDetails.quantity} ${requestDetails.unit ?? "units"} · Closes ${requestDetails.closes}`}
          </p>
          <div className="procurement-request-summary">
            <div>
              <span>Status</span>
              <span className={`procurement-status ${requestDetailStatus.toLowerCase().replace(/\s+/g, "-")}`}>
                {requestDetailStatus}
              </span>
            </div>
            <div><span>Supplier responses</span><strong>{requestDetails.supplierResponses ?? 0}</strong></div>
          </div>
          <div className="procurement-table-scroll">
            <table className="procurement-table procurement-request-items-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Category</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Responses</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {requestDetailItems.map((item) => (
                  <tr key={item.product}>
                    <td>{item.product}</td>
                    <td>{item.category}</td>
                    <td>{item.quantity}</td>
                    <td>{item.responses || ""}</td>
                    <td>
                      <span className={`procurement-status ${item.status.toLowerCase().replace(/\s+/g, "-")}`}>
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {requestDetails.note && <p className="procurement-modal-note">{requestDetails.note}</p>}
          <button type="button" className="so-btn so-btn-primary procurement-request-close" onClick={() => setRequestDetails(null)}>
            Close
          </button>
        </ProcurementModal>
      )}

      {quoteDetails && quoteDetailsRequest && (() => {
        const quoteUnit = quoteDetails.unit ?? quoteDetailsRequest.unit ?? "unit";
        const quotedQuantity = quoteDetails.products
          ? quoteDetails.quantityLabel ?? `${quoteDetails.products.length} products`
          : `${quoteDetails.quantityLabel ?? quoteDetails.quantity ?? quoteDetailsRequest.quantity} ${quoteUnit}`;
        const requestedQuantity = quoteDetailsRequest.quantityLabel
          ?? `${quoteDetailsRequest.quantity} ${quoteDetailsRequest.unit ?? "unit"}`;
        const minimumOrder = quoteDetails.minimumOrderLabel
          ?? (quoteDetails.products
            ? `${quoteDetails.products.length} products`
            : `${quoteDetails.minimumOrder ?? 1} ${quoteUnit}`);
        const canAcceptQuote = quoteDetails.status === "Submitted"
          && !["Cancelled", "Closed", "Ordered", "Supplier confirmed"].includes(quoteDetailsRequest.status);
        const quotationPrice = `R${Number(quoteDetails.unitPrice).toLocaleString("en-ZA", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;

        return (
          <ProcurementModal
            labelledBy="quotation-preview-title"
            onClose={() => setQuoteDetails(null)}
            className="procurement-quote-summary-modal"
            backdropClassName="procurement-quote-summary-backdrop"
          >
            <div className="procurement-modal-heading">
              <h2 id="quotation-preview-title">Quotation from {quoteDetails.supplier}</h2>
              <button type="button" className="procurement-close" aria-label="Close" onClick={() => setQuoteDetails(null)}>×</button>
            </div>
            <dl className="procurement-quotation-grid">
              <div>
                <dt>Product</dt>
                <dd>{quoteDetails.products ? quoteDetails.products.join(", ") : quoteDetails.product}</dd>
              </div>
              <div><dt>Requested</dt><dd>{requestedQuantity}</dd></div>
              <div><dt>Quoted quantity</dt><dd>{quotedQuantity}</dd></div>
              <div>
                <dt>Your price</dt>
                <dd>{quoteDetails.products ? `${quotationPrice} total` : `${quotationPrice} / ${quoteUnit}`}</dd>
              </div>
              <div><dt>Minimum order</dt><dd>{minimumOrder}</dd></div>
              <div><dt>Delivery date</dt><dd>{quoteDetails.deliveryDate}</dd></div>
              <div><dt>Collection depot</dt><dd>{quoteDetails.depot ?? "Not specified"}</dd></div>
              <div><dt>Ready for collection</dt><dd>{quoteDetails.collectionDate ?? quoteDetails.deliveryDate}</dd></div>
            </dl>
            <p className="procurement-quotation-status">
              {canAcceptQuote
                ? "This quotation is available for acceptance."
                : "This quotation can no longer be accepted."}
            </p>
            {canAcceptQuote && (
              <button type="button" className="so-btn so-btn-primary procurement-quotation-continue" onClick={continueToOrder}>
                Continue to order
              </button>
            )}
            <button type="button" className="so-btn so-btn-outline procurement-quotation-close" onClick={() => setQuoteDetails(null)}>
              Close
            </button>
          </ProcurementModal>
        );
      })()}

      {selectedQuote && selectedRequest && (
        <ProcurementModal labelledBy="quote-received-title" onClose={() => setSelectedQuote(null)} className="procurement-quote-modal">
          <div className="procurement-modal-heading">
            <h2 id="quote-received-title">Quote received</h2>
            <button type="button" className="procurement-close" aria-label="Close" onClick={() => setSelectedQuote(null)}>×</button>
          </div>
          <p className="procurement-modal-description">
            {selectedQuote.supplier} quoted for the group order of {selectedQuote.product}. Check the details, then confirm your order.
          </p>
          <dl className="procurement-quote-details">
            <div><dt>Supplier</dt><dd>{selectedQuote.supplier}</dd></div>
            <div><dt>Product</dt><dd>{selectedQuote.product}</dd></div>
            <div><dt>Your units</dt><dd>{selectedQuote.quantityLabel ?? selectedRequest.quantity}</dd></div>
            <div><dt>{selectedQuote.products ? "Total for list" : "Price per unit"}</dt><dd>{formatRand(selectedQuote.unitPrice)}</dd></div>
            <div><dt>Your total</dt><dd>{formatRand(quoteTotal)}</dd></div>
          </dl>
          <fieldset className="procurement-delivery-options">
            <legend>How do you want to get your order?</legend>
            <label className={deliveryMethod === "delivery" ? "selected" : ""}>
              <input type="radio" name="delivery-method" value="delivery" checked={deliveryMethod === "delivery"} onChange={() => setDeliveryMethod("delivery")} />
              <span><strong>Delivery to my store</strong><small>Mseleku Tuckshop, Pietermaritzburg, Msunduzi. Delivery by {selectedQuote.deliveryDate}.</small></span>
            </label>
            <label className={deliveryMethod === "collection" ? "selected" : ""}>
              <input type="radio" name="delivery-method" value="collection" checked={deliveryMethod === "collection"} onChange={() => setDeliveryMethod("collection")} />
              <span><strong>I will collect it</strong><small>{selectedQuote.depot}. Ready from {selectedQuote.collectionDate}.</small></span>
            </label>
          </fieldset>
          <label className="procurement-confirm-checkbox">
            <input type="checkbox" checked={confirmationChecked} onChange={(event) => setConfirmationChecked(event.target.checked)} />
            <span>
              {selectedQuote.products
                ? `I confirm I want to order this itemized list for ${formatRand(quoteTotal)} in total.`
                : `I confirm I want to order ${selectedRequest.quantity} units at ${formatRand(selectedQuote.unitPrice)} each (${formatRand(quoteTotal)} in total).`}
            </span>
          </label>
          <div className="procurement-modal-actions">
            <button type="button" className="so-btn so-btn-primary" disabled={!confirmationChecked} onClick={confirmOrder}>Confirm order</button>
            <button type="button" className="so-btn so-btn-outline" onClick={declineQuote}>Decline</button>
          </div>
        </ProcurementModal>
      )}

      {confirmedQuote && (
        <ProcurementModal labelledBy="order-confirmed-title" onClose={() => setConfirmedQuote(null)} className="procurement-success-modal">
          <div className="procurement-modal-heading">
            <h2 id="order-confirmed-title">Order confirmed</h2>
            <button type="button" className="procurement-close" aria-label="Close" onClick={() => setConfirmedQuote(null)}>×</button>
          </div>
          <p className="procurement-modal-description">
            {confirmedQuote.quote.products
              ? `You confirmed the itemized request list from ${confirmedQuote.quote.supplier} for ${formatRand(confirmedQuote.quote.unitPrice)}.`
              : `You confirmed ${confirmedQuote.request.quantity} units from ${confirmedQuote.quote.supplier} for ${formatRand(confirmedQuote.request.quantity * confirmedQuote.quote.unitPrice)}.`}
          </p>
          <p className="procurement-modal-note">
            {confirmedQuote.quote.supplier} can now see your store name and{deliveryMethod === "delivery" ? " address." : " collection choice."}
          </p>
          <button type="button" className="so-btn so-btn-primary procurement-success-button" onClick={() => setConfirmedQuote(null)}>
            Back to procurement
          </button>
        </ProcurementModal>
      )}
    </div>
  );
};

export default StoreOwnerProcument;