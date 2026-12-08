import { useCallback, useEffect, useMemo, useState } from "react";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwnerProcurementRequestPopup from "../../components/Store Owner/StoreOwnerProcurementRequestPopup";
import "../../Style/Store Owner/StoreOwnerProcument.css";

const formatRand = (amount) =>
  `R${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ProcurementModal = ({ children, labelledBy, onClose, className = "" }) => (
  <div className="procurement-modal-backdrop" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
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
  const [requests, setRequests] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [dateFilter, setDateFilter] = useState("Any date");
  const [requestPage, setRequestPage] = useState(1);
  const [quotePage, setQuotePage] = useState(1);

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestDetails, setRequestDetails] = useState(null);
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [confirmedQuote, setConfirmedQuote] = useState(null);
  const [deliveryMethod, setDeliveryMethod] = useState("delivery");
  const [confirmationChecked, setConfirmationChecked] = useState(false);

  const token = localStorage.getItem("token");
  const storeId = localStorage.getItem("activeStoreId") || "";

  // --- 1. FETCH DATA FROM BACKEND ---
  const loadProcurementData = useCallback(async (signal) => {
    const storeQuery = storeId ? `?storeId=${encodeURIComponent(storeId)}` : "";
    const response = await fetch(`http://localhost:5000/api/procurement${storeQuery}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    const data = await response.json();

    if (!response.ok) throw new Error(data.message || "Failed to load procurement data");
    if (!Array.isArray(data.requests) || !Array.isArray(data.quotes)) {
      throw new Error("The procurement response was invalid.");
    }

    return data;
  }, [storeId, token]);

  const fetchData = useCallback(async () => {
    try {
      const data = await loadProcurementData();
      setRequests(data.requests);
      setQuotes(data.quotes);
      setError("");
    } catch (err) {
      setError(err.message || "Failed to load procurement data.");
    }
  }, [loadProcurementData]);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const data = await loadProcurementData(controller.signal);
        if (controller.signal.aborted) return;
        setRequests(data.requests);
        setQuotes(data.quotes);
        setError("");
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || "Failed to load procurement data.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    load();
    return () => controller.abort();
  }, [loadProcurementData]);

  const matchingRequests = useMemo(() => requests.filter((request) => {
    const matchesSearch = `${request.product} ${quotes
      .filter((quote) => quote.requestId === request.id)
      .map((quote) => quote.supplier)
      .join(" ")}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesStatus = statusFilter === "All statuses" || request.status === statusFilter;
    const matchesDate = dateFilter === "Any date" ||
      (dateFilter === "Closed" ? request.status === "Closed" : request.status !== "Closed");
    return matchesSearch && matchesStatus && matchesDate;
  }), [dateFilter, quotes, requests, search, statusFilter]);

  const matchingQuotes = useMemo(() => quotes.filter((quote) => (
    `${quote.product} ${quote.supplier}`.toLowerCase().includes(search.trim().toLowerCase())
  )), [quotes, search]);

  const pageSize = 4;
  const visibleRequests = matchingRequests.slice((requestPage - 1) * pageSize, requestPage * pageSize);
  const visibleQuotes = matchingQuotes.slice((quotePage - 1) * pageSize, quotePage * pageSize);

  const selectedRequest = selectedQuote
    ? requests.find((request) => request.id === selectedQuote.requestId)
    : null;
  const quoteTotal = selectedQuote && selectedRequest
    ? selectedQuote.unitPrice * selectedRequest.quantity
    : 0;

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All statuses");
    setDateFilter("Any date");
    setRequestPage(1);
    setQuotePage(1);
  };

  // --- 2. SUBMIT NEW REQUEST ---
  const submitRequest = async (nextRequest) => {
    try {
      // The popup component needs to pass productId, quantity, and optionally unitOfMeasure
      const response = await fetch("http://localhost:5000/api/procurement/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          productId: nextRequest.productId || nextRequest.id, // Fallback if the popup sends id instead
          quantity: nextRequest.quantity,
          unitOfMeasure: nextRequest.unitOfMeasure || nextRequest.unit || "units",
          storeId: storeId ? Number(storeId) : undefined
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to create request");

      await fetchData(); // Refresh the list from the DB
      setRequestPage(1);
      return true;
    } catch (err) {
      alert(err.message);
      return false;
    }
  };

  // --- 3. CONFIRM / DECLINE QUOTES ---
  const handleQuoteResponse = async (quoteId, action) => {
    try {
      const response = await fetch(`http://localhost:5000/api/procurement/quotes/${quoteId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ action })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update quote status");

      await fetchData(); // Refresh list

      if (action === 'accept') {
        setConfirmedQuote({ quote: selectedQuote, request: selectedRequest });
        setSelectedQuote(null);
      } else {
        setSelectedQuote(null);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const confirmOrder = () => {
    if (!selectedQuote || !confirmationChecked) return;
    handleQuoteResponse(selectedQuote.id, 'accept');
  };

  const declineQuote = () => {
    if (!selectedQuote) return;
    handleQuoteResponse(selectedQuote.id, 'decline');
  };

  const openQuote = (quote) => {
    setSelectedQuote(quote);
    setDeliveryMethod("delivery");
    setConfirmationChecked(false);
  };

  const pageCount = (items) => Math.max(1, Math.ceil(items / pageSize));
  const paginationLabel = (page, total, count) => {
    if (count === 0) return "Showing 0 results";
    const first = (page - 1) * pageSize + 1;
    return `Showing ${first} to ${Math.min(page * pageSize, count)} of ${count} ${total}`;
  };

  if (loading) {
    return (
      <div className="so-layout procurement-layout">
        <StoreOwnerSidebar />
        <main className="so-main procurement-main" style={{ padding: "50px" }}>
          <p>Loading procurement data...</p>
        </main>
      </div>
    );
  }

  return (
    <div className="so-layout procurement-layout">
      <StoreOwnerSidebar />
      <main className="so-main procurement-main">

        {error && (
          <div style={{ color: 'red', backgroundColor: '#ffebee', padding: '10px', borderRadius: '5px', marginBottom: '15px' }}>
            <strong>Error:</strong> {error}
          </div>
        )}

        <header className="so-header procurement-header">
          <h1 className="so-page-title">Procurement network</h1>
          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher />
            <button type="button" className="so-btn so-btn-primary" onClick={() => setRequestModalOpen(true)}>
              New request
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        <div className="procurement-toolbar">
          <label className="procurement-search">
            <span className="procurement-visually-hidden">Search by product or supplier</span>
            <input
              type="search"
              placeholder="Search by product or supplier"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setRequestPage(1);
                setQuotePage(1);
              }}
            />
          </label>
          <label>
            <span className="procurement-visually-hidden">Filter by status</span>
            <select value={statusFilter} onChange={(event) => {
              setStatusFilter(event.target.value);
              setRequestPage(1);
            }}>
              <option>All statuses</option>
              <option>Pending</option>
              <option>Quoted</option>
              <option>Ordered</option>
              <option>Closed</option>
            </select>
          </label>
          <label>
            <span className="procurement-visually-hidden">Filter by date</span>
            <select value={dateFilter} onChange={(event) => {
              setDateFilter(event.target.value);
              setRequestPage(1);
            }}>
              <option>Any date</option>
              <option>Open requests</option>
              <option>Closed</option>
            </select>
          </label>
          <button type="button" className="so-btn so-btn-outline procurement-clear" onClick={clearFilters}>
            Clear
          </button>
        </div>

        <section className="procurement-panel" aria-labelledby="procurement-requests-heading">
          <h2 id="procurement-requests-heading">My requests</h2>
          <div className="procurement-table-scroll">
            <table className="procurement-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">My quantity</th>
                  <th scope="col">Closes</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="procurement-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleRequests.map((request, index) => (
                  <tr key={request.itemId ?? `${request.id}-${index}`}>
                    <td>{request.product}</td>
                    <td>{request.quantity} {request.unit || ""}</td>
                    <td>{request.closes}</td>
                    <td><span className={`procurement-status ${request.status.toLowerCase().replace(/\s+/g, "-")}`}>{request.status}</span></td>
                    <td>
                      <button type="button" className="procurement-link" onClick={() => setRequestDetails(request)}>
                        {request.status === "Quoted" ? "View quote" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleRequests.length === 0 && (
                  <tr>
                    <td className="procurement-empty" colSpan="5">
                      {requests.length === 0
                        ? "No requests yet. Select New request to create one."
                        : "No requests match your filters."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="procurement-pagination">
            <span>{paginationLabel(requestPage, "requests", matchingRequests.length)}</span>
            <div>
              <button
                type="button"
                className="so-btn so-btn-outline"
                disabled={requestPage <= 1}
                onClick={() => setRequestPage((page) => page - 1)}
              >
                Back
              </button>
              <button
                type="button"
                className="so-btn so-btn-primary"
                disabled={requestPage >= pageCount(matchingRequests.length)}
                onClick={() => setRequestPage((page) => page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <section className="procurement-panel" aria-labelledby="procurement-responses-heading">
          <h2 id="procurement-responses-heading">Supplier responses</h2>
          <div className="procurement-table-scroll">
            <table className="procurement-table procurement-response-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Price per unit</th>
                  <th scope="col">Delivery or collection</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="procurement-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleQuotes.map((quote) => (
                  <tr key={`${quote.id}-${quote.requestId}`}>
                    <td>{quote.product}</td>
                    <td>{quote.supplier}</td>
                    <td>{formatRand(quote.unitPrice)}</td>
                    <td>{quote.delivery}</td>
                    <td><span className={`procurement-status ${quote.status.toLowerCase().replace(/\s+/g, "-")}`}>{quote.status}</span></td>
                    <td>
                      <button type="button" className="procurement-link" onClick={() => openQuote(quote)}>
                        {quote.status === "New" ? "View quote" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleQuotes.length === 0 && (
                  <tr><td className="procurement-empty" colSpan="6">No supplier responses match your search.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="procurement-pagination">
            <span>{paginationLabel(quotePage, "responses", matchingQuotes.length)}</span>
            <div>
              <button
                type="button"
                className="so-btn so-btn-outline"
                disabled={quotePage <= 1}
                onClick={() => setQuotePage((page) => page - 1)}
              >
                Back
              </button>
              <button
                type="button"
                className="so-btn so-btn-primary"
                disabled={quotePage >= pageCount(matchingQuotes.length)}
                onClick={() => setQuotePage((page) => page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <aside className="procurement-privacy-note">
          When you confirm an order, the supplier can see your store name. If you choose delivery, they also see your address.
        </aside>
      </main>

      {requestModalOpen && (
        <StoreOwnerProcurementRequestPopup
          onClose={() => setRequestModalOpen(false)}
          onSave={submitRequest}
        />
      )}

      {requestDetails && (
        <ProcurementModal labelledBy="request-details-title" onClose={() => setRequestDetails(null)}>
          <div className="procurement-modal-heading">
            <h2 id="request-details-title">Request details</h2>
            <button type="button" className="procurement-close" aria-label="Close" onClick={() => setRequestDetails(null)}>×</button>
          </div>
          <p className="procurement-modal-description">
            {requestDetails.product} · {requestDetails.quantity} units · {requestDetails.status}
          </p>
          {requestDetails.note && <p className="procurement-modal-note">{requestDetails.note}</p>}

          {quotes.some((quote) => quote.requestId === requestDetails.id && quote.status === "New") ? (
            <div className="procurement-modal-actions">
              {quotes.filter((quote) => quote.requestId === requestDetails.id && quote.status === "New").map((quote) => (
                <button
                  type="button"
                  className="so-btn so-btn-primary"
                  key={`${quote.id}-${quote.requestId}`}
                  onClick={() => {
                    setRequestDetails(null);
                    openQuote(quote);
                  }}
                >
                  View {quote.supplier} quote
                </button>
              ))}
            </div>
          ) : (
            <p className="procurement-modal-note">No new supplier quotes are available for this request yet.</p>
          )}
          <div className="procurement-modal-actions">
            <button type="button" className="so-btn so-btn-outline" onClick={() => setRequestDetails(null)}>Close</button>
          </div>
        </ProcurementModal>
      )}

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
            <div><dt>Your units</dt><dd>{selectedRequest.quantity}</dd></div>
            <div><dt>Price per unit</dt><dd>{formatRand(selectedQuote.unitPrice)}</dd></div>
            <div><dt>Your total</dt><dd>{formatRand(quoteTotal)}</dd></div>
          </dl>
          <fieldset className="procurement-delivery-options">
            <legend>How do you want to get your order?</legend>
            <label className={deliveryMethod === "delivery" ? "selected" : ""}>
              <input type="radio" name="delivery-method" value="delivery" checked={deliveryMethod === "delivery"} onChange={() => setDeliveryMethod("delivery")} />
              <span><strong>Delivery to my store</strong><small>Delivery details will be arranged by the supplier.</small></span>
            </label>
            <label className={deliveryMethod === "collection" ? "selected" : ""}>
              <input type="radio" name="delivery-method" value="collection" checked={deliveryMethod === "collection"} onChange={() => setDeliveryMethod("collection")} />
              <span><strong>I will collect it</strong><small>Collection details will be arranged by the supplier.</small></span>
            </label>
          </fieldset>
          <label className="procurement-confirm-checkbox">
            <input type="checkbox" checked={confirmationChecked} onChange={(event) => setConfirmationChecked(event.target.checked)} />
            <span>I confirm I want to order {selectedRequest.quantity} units at {formatRand(selectedQuote.unitPrice)} each ({formatRand(quoteTotal)} in total).</span>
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
            You confirmed {confirmedQuote.request.quantity} units from {confirmedQuote.quote.supplier} for {formatRand(confirmedQuote.request.quantity * confirmedQuote.quote.unitPrice)}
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