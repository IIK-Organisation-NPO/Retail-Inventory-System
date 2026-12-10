import { useEffect, useMemo, useState } from "react";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import StoreOwnerProcurementRequestPopup from "../../components/Store Owner/StoreOwnerProcurementRequestPopup";
import {
  acceptProcurementQuote,
  fetchProcurement,
  getActiveStoreId,
  saveStoreOwnerProcurementRequest,
} from "../../data/storeOwnerProcurement";
import "../../Style/Store Owner/StoreOwnerProcument.css";

const formatRand = (amount) =>
  `R${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const errorStyle = { color: "#b00020", fontSize: "0.875rem" };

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
  // CHANGED: adopt the confirmation hook from origin/kgotso.
  const confirm = useConfirmation();

  const storeId = getActiveStoreId();

  const [requests, setRequests] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [dateFilter, setDateFilter] = useState("Any date");
  const [requestPage, setRequestPage] = useState(1);
  const [quotePage, setQuotePage] = useState(1);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestDetails, setRequestDetails] = useState(null);
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [confirmedQuote, setConfirmedQuote] = useState(null);
  const [deliveryMethod, setDeliveryMethod] = useState("Delivery");
  const [confirmationChecked, setConfirmationChecked] = useState(false);
  const [confirmErrors, setConfirmErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // Declined quotes are hidden for this visit only (the database has nowhere to save a decline yet)
  const [declinedIds, setDeclinedIds] = useState([]);

  // First load: state is only set inside the callbacks, never directly in the effect body
  useEffect(() => {
    let cancelled = false;
    fetchProcurement(storeId)
      .then((body) => {
        if (cancelled) return;
        setRequests(body.requests);
        setQuotes(body.quotes);
        setLoadError("");
      })
      .catch((err) => { if (!cancelled) setLoadError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [storeId]);

  // Used after saving a request or confirming an order, and by the Reload button
  const reload = async () => {
    setLoadError("");
    try {
      const body = await fetchProcurement(storeId);
      setRequests(body.requests);
      setQuotes(body.quotes);
    } catch (err) {
      setLoadError(err.message);
    }
  };

  const activeQuotes = useMemo(
    () => quotes.filter((quote) => !declinedIds.includes(quote.id)),
    [quotes, declinedIds]
  );

  const matchingRequests = useMemo(() => requests.filter((request) => {
    const matchesSearch = `${request.product} ${activeQuotes
      .filter((quote) => quote.requestId === request.id)
      .map((quote) => quote.supplier)
      .join(" ")}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesStatus = statusFilter === "All statuses" || request.status === statusFilter;
    const matchesDate = dateFilter === "Any date" ||
      (dateFilter === "Closed" ? request.status === "Closed" : request.status !== "Closed");
    return matchesSearch && matchesStatus && matchesDate;
  }), [dateFilter, activeQuotes, requests, search, statusFilter]);

  const matchingQuotes = useMemo(() => activeQuotes.filter((quote) => (
    `${quote.product} ${quote.supplier}`.toLowerCase().includes(search.trim().toLowerCase())
  )), [activeQuotes, search]);

  const pageSize = 4;
  const visibleRequests = matchingRequests.slice((requestPage - 1) * pageSize, requestPage * pageSize);
  const visibleQuotes = matchingQuotes.slice((quotePage - 1) * pageSize, quotePage * pageSize);
  const selectedRequest = selectedQuote
    ? requests.find((request) => request.id === selectedQuote.requestId)
    : null;
  const quoteTotal = selectedQuote && selectedRequest
    ? selectedQuote.unitPrice * selectedRequest.quantity
    : 0;

  const openNewRequest = () => setRequestModalOpen(true);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All statuses");
    setDateFilter("Any date");
    setRequestPage(1);
    setQuotePage(1);
  };

  // Throws when the server rejects the request, so the popup can show the errors under its fields
  const submitRequest = async (nextRequest) => {
    await saveStoreOwnerProcurementRequest(nextRequest, storeId);
    setRequestPage(1);
    await reload();
  };

  const openQuote = (quote) => {
    setSelectedQuote(quote);
    setDeliveryMethod("Delivery");
    setConfirmationChecked(false);
    setConfirmErrors({});
  };

  const confirmOrder = async () => {
    if (!selectedQuote || !selectedRequest || saving) return;
    if (!confirmationChecked) {
      setConfirmErrors({ confirmed: "Tick the box to confirm your order." });
      return;
    }
    setSaving(true);
    setConfirmErrors({});
    try {
      await acceptProcurementQuote({
        storeId,
        requestId: selectedRequest.id,
        quoteId: selectedQuote.quoteId,
        fulfillmentMethod: deliveryMethod,
        confirmed: true,
      });
      setConfirmedQuote({ quote: selectedQuote, request: selectedRequest, method: deliveryMethod });
      setSelectedQuote(null);
      await reload();
    } catch (err) {
      const fields = err.fields || {};
      setConfirmErrors(Object.keys(fields).length > 0 ? fields : { general: err.message });
    } finally {
      setSaving(false);
    }
  };

  const declineQuote = async () => {
    if (!selectedQuote) return;

    // CHANGED: confirm before declining (from origin/kgotso). Declining is
    // irreversible, so a guard here is meaningful.
    const confirmed = await confirm({
      variant: "danger",
      title: "Decline supplier quote?",
      question: `Are you sure you want to decline the quote from ${selectedQuote.supplier}?`,
      confirmLabel: "Decline quote",
    });
    if (!confirmed) return;

    // KEPT: hide the quote locally (from HEAD). origin/kgotso's approach of
    // mutating the quote's status doesn't persist and duplicates the same
    // "don't show this quote again" intent.
    setDeclinedIds((current) => [...current, selectedQuote.id]);
    setSelectedQuote(null);
  };

  const openRequestDetails = (request) => setRequestDetails(request);

  const pageCount = (items) => Math.max(1, Math.ceil(items / pageSize));
  const paginationLabel = (page, total, count) => {
    if (count === 0) return "Showing 0 results";
    const first = (page - 1) * pageSize + 1;
    return `Showing ${first} to ${Math.min(page * pageSize, count)} of ${count} ${total}`;
  };

  return (
    <div className="so-layout procurement-layout">
      <StoreOwnerSidebar />
      <main className="so-main procurement-main">
        <header className="so-header procurement-header">
          <h1 className="so-page-title">Procurement network</h1>
          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher />
            <button type="button" className="so-btn so-btn-primary" onClick={openNewRequest}>
              New request
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        {loading && <p role="status">Loading procurement…</p>}
        {loadError && (
          <div role="alert" style={{ color: "#b00020" }}>
            <p>{loadError}</p>
            <button type="button" className="procurement-link" onClick={reload}>Reload</button>
          </div>
        )}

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
                {visibleRequests.map((request) => (
                  <tr key={request.id}>
                    <td>{request.product}</td>
                    <td>{request.quantity}</td>
                    <td>{request.closes}</td>
                    <td><span className={`procurement-status ${request.status.toLowerCase().replace(/\s+/g, "-")}`}>{request.status}</span></td>
                    <td>
                      <button type="button" className="procurement-link" onClick={() => openRequestDetails(request)}>
                        {request.status === "Quoted" ? "View quote" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleRequests.length === 0 && (
                  <tr>
                    <td className="procurement-empty" colSpan="5">
                      {requests.length === 0 ? "No requests yet." : "No requests match your filters."}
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
                  <tr key={quote.id}>
                    <td>{quote.product}</td>
                    <td>{quote.supplier}</td>
                    <td>{formatRand(quote.unitPrice)}</td>
                    <td>
                      {quote.delivery}
                      {quote.collectionAvailable && quote.collectionDate
                        ? `, or collect from ${quote.collectionDate}`
                        : ""}
                    </td>
                    <td><span className={`procurement-status ${quote.status.toLowerCase().replace(/\s+/g, "-")}`}>{quote.status}</span></td>
                    <td>
                      <button type="button" className="procurement-link" onClick={() => openQuote(quote)}>
                        {quote.status === "New" ? "View quote" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleQuotes.length === 0 && (
                  <tr>
                    <td className="procurement-empty" colSpan="6">
                      {quotes.length === 0 ? "No supplier responses yet." : "No supplier responses match your search."}
                    </td>
                  </tr>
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
          Suppliers can see your store name, address and units for each request you submit. Your contact person and number are shared when you confirm an order.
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
          {activeQuotes.some((quote) => quote.requestId === requestDetails.id && quote.status === "New") ? (
            <div className="procurement-modal-actions">
              {activeQuotes.filter((quote) => quote.requestId === requestDetails.id && quote.status === "New").map((quote) => (
                <button
                  type="button"
                  className="so-btn so-btn-primary"
                  key={quote.id}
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
            {selectedQuote.supplier} quoted for the group order of {selectedQuote.product}.
            {selectedQuote.status === "New" ? " Check the details, then confirm your order." : ""}
          </p>
          <dl className="procurement-quote-details">
            <div><dt>Supplier</dt><dd>{selectedQuote.supplier}</dd></div>
            <div><dt>Product</dt><dd>{selectedQuote.product}</dd></div>
            <div><dt>Your units</dt><dd>{selectedRequest.quantity}</dd></div>
            <div><dt>Price per unit</dt><dd>{formatRand(selectedQuote.unitPrice)}</dd></div>
            <div><dt>Your total</dt><dd>{formatRand(quoteTotal)}</dd></div>
          </dl>

          {selectedQuote.status === "New" ? (
            <>
              <fieldset className="procurement-delivery-options">
                <legend>How do you want to get your order?</legend>
                <label className={deliveryMethod === "Delivery" ? "selected" : ""}>
                  <input
                    type="radio"
                    name="delivery-method"
                    value="Delivery"
                    checked={deliveryMethod === "Delivery"}
                    onChange={() => {
                      setDeliveryMethod("Delivery");
                      setConfirmErrors((current) => ({ ...current, fulfillmentMethod: undefined }));
                    }}
                  />
                  <span>
                    <strong>Delivery to my store</strong>
                    <small>Delivery by {selectedQuote.deliveryDate}.</small>
                  </span>
                </label>
                <label className={deliveryMethod === "Collection" ? "selected" : ""}>
                  <input
                    type="radio"
                    name="delivery-method"
                    value="Collection"
                    checked={deliveryMethod === "Collection"}
                    disabled={!selectedQuote.collectionAvailable}
                    onChange={() => {
                      setDeliveryMethod("Collection");
                      setConfirmErrors((current) => ({ ...current, fulfillmentMethod: undefined }));
                    }}
                  />
                  <span>
                    <strong>I will collect it</strong>
                    <small>
                      {selectedQuote.collectionAvailable
                        ? `${selectedQuote.collectionDepot}${selectedQuote.collectionDate ? `. Ready from ${selectedQuote.collectionDate}` : ""}.`
                        : "This supplier does not offer collection."}
                    </small>
                  </span>
                </label>
              </fieldset>
              {confirmErrors.fulfillmentMethod && (
                <span role="alert" style={errorStyle}>{confirmErrors.fulfillmentMethod}</span>
              )}

              <label className="procurement-confirm-checkbox">
                <input
                  type="checkbox"
                  checked={confirmationChecked}
                  aria-invalid={Boolean(confirmErrors.confirmed)}
                  onChange={(event) => {
                    setConfirmationChecked(event.target.checked);
                    setConfirmErrors((current) => ({ ...current, confirmed: undefined }));
                  }}
                />
                <span>I confirm I want to order {selectedRequest.quantity} units at {formatRand(selectedQuote.unitPrice)} each ({formatRand(quoteTotal)} in total).</span>
              </label>
              {confirmErrors.confirmed && (
                <span role="alert" style={errorStyle}>{confirmErrors.confirmed}</span>
              )}
              {confirmErrors.general && (
                <span role="alert" style={errorStyle}>{confirmErrors.general}</span>
              )}

              <div className="procurement-modal-actions">
                <button type="button" className="so-btn so-btn-primary" disabled={saving} onClick={confirmOrder}>
                  {saving ? "Confirming..." : "Confirm order"}
                </button>
                <button type="button" className="so-btn so-btn-outline" onClick={declineQuote}>Decline</button>
              </div>
            </>
          ) : (
            <div className="procurement-modal-actions">
              <button type="button" className="so-btn so-btn-outline" onClick={() => setSelectedQuote(null)}>Close</button>
            </div>
          )}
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
            {confirmedQuote.quote.supplier} can now see your contact details and your
            {confirmedQuote.method === "Delivery" ? " delivery choice." : " collection choice."}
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