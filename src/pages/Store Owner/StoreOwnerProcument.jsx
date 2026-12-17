import { useEffect, useMemo, useState } from "react";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import StoreOwnerProcurementRequestPopup from "../../components/Store Owner/StoreOwnerProcurementRequestPopup";
import useActiveStore from "../../hooks/useActiveStore";
import {
  acceptProcurementQuote,
  fetchProcurement,
  saveStoreOwnerProcurementRequest,
} from "../../data/storeOwnerProcurement";
import "../../Style/Store Owner/StoreOwnerProcument.css";

const PAGE_SIZE = 7;

const formatRand = (amount) =>
  `R${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const errorStyle = { color: "#b00020", fontSize: "0.875rem" };

// Labels shown on screen (the server's own status words are kept for the logic)
const requestLabel = (status) => (status === "Pending" ? "Open" : status);
const quoteLabel = (status) => (status === "New" ? "Submitted" : status);

// For an ordered request the label follows the supplier's order stage
// (Ordered, Confirmed, Dispatched, Delivered or Can't supply)
const requestStageLabel = (request) =>
  request.status === "Ordered" && request.orderStage
    ? request.orderStage
    : requestLabel(request.status);

// "Can't supply" becomes the class "can-t-supply"
const statusClass = (label) =>
  `procurement-status ${String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

// Filter buttons above the Supplier responses table (labels match what the table shows)
const QUOTE_FILTERS = ["All", "Submitted", "Ordered", "Confirmed", "Dispatched", "Delivered", "Can't supply"];

// The order the stages are listed in when a product's requests are at different stages
const STAGE_ORDER = ["Open", "Quoted", "Ordered", "Closed"];

// "1 Ordered, 2 Quoted" from a Map of label -> number of requests
const describeStages = (counts) =>
  [...counts.entries()]
    .sort((a, b) => {
      const first = STAGE_ORDER.indexOf(a[0]);
      const second = STAGE_ORDER.indexOf(b[0]);
      return (first === -1 ? STAGE_ORDER.length : first) - (second === -1 ? STAGE_ORDER.length : second);
    })
    .map(([label, count]) => `${count} ${label}`)
    .join(", ");

// The server sends the closing date as "14 Dec". Add the year that puts it closest to today.
const closesWithYear = (short) => {
  const match = /^(\d{1,2}) (\w{3})$/.exec(String(short || "").trim());
  if (!match) return short || "";
  const now = new Date();
  let best = null;
  [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].forEach((year) => {
    const date = new Date(`${match[1]} ${match[2]} ${year}`);
    if (Number.isNaN(date.getTime())) return;
    if (!best || Math.abs(date - now) < Math.abs(best - now)) best = date;
  });
  return best
    ? best.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : short;
};

const paginate = (items, page) => {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), pages);
  const start = (safePage - 1) * PAGE_SIZE;
  return { rows: items.slice(start, start + PAGE_SIZE), page: safePage, pages, start };
};

const Pager = ({ total, view, onPage }) => {
  if (total === 0) return null;
  const first = view.start + 1;
  const last = Math.min(view.start + PAGE_SIZE, total);
  return (
    <div className="procurement-demand-pagination">
      <span>Showing {first}-{last} of {total}</span>
      {view.pages > 1 && (
        <div>
          <button type="button" disabled={view.page <= 1} onClick={() => onPage(view.page - 1)}>
            Previous
          </button>
          <span>{view.page} / {view.pages}</span>
          <button type="button" disabled={view.page >= view.pages} onClick={() => onPage(view.page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
};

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
  const confirm = useConfirmation();
  const token = localStorage.getItem("token");

  // The store ID is checked against the signed-in user's real stores
  const { storeId, loading: storeLoading, hasNoStores, error: storeError } = useActiveStore();

  const [requests, setRequests] = useState([]);
  const [quotes, setQuotes] = useState([]);
  // The store the data on screen belongs to. Loading is true until it matches storeId.
  const [loadedFor, setLoadedFor] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [demandPage, setDemandPage] = useState(1);
  const [requestPage, setRequestPage] = useState(1);
  const [quotePage, setQuotePage] = useState(1);
  const [quoteFilter, setQuoteFilter] = useState("All");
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

  const loading = Boolean(token) && Boolean(storeId) && loadedFor !== storeId;

  // First load, once the store is verified: state is only set inside the callbacks,
  // never directly in the effect body
  useEffect(() => {
    if (!token || !storeId) return undefined;
    let cancelled = false;
    fetchProcurement(storeId)
      .then((body) => {
        if (cancelled) return;
        setRequests(body.requests);
        setQuotes(body.quotes);
        setLoadError("");
      })
      .catch((err) => { if (!cancelled) setLoadError(err.message); })
      .finally(() => { if (!cancelled) setLoadedFor(storeId); });
    return () => { cancelled = true; };
  }, [storeId, token]);

  // Used after saving a request or confirming an order, and by the Refresh button
  const reload = async () => {
    if (!storeId) return;
    setLoadError("");
    try {
      const body = await fetchProcurement(storeId);
      setRequests(body.requests);
      setQuotes(body.quotes);
    } catch (err) {
      setLoadError(err.message);
    }
  };

  // The unit comes with each request and quote from the server, so two products
  // with the same name but different units are never mixed up
  const unitTag = (unit) => (
    unit ? <span style={{ marginLeft: 6, opacity: 0.7 }}>{unit}</span> : null
  );

  const activeQuotes = useMemo(
    () => quotes.filter((quote) => !declinedIds.includes(quote.id)),
    [quotes, declinedIds]
  );

  // The Supplier responses table after the status filter is applied
  const filteredQuotes = useMemo(
    () => (quoteFilter === "All"
      ? activeQuotes
      : activeQuotes.filter((quote) => quoteLabel(quote.status) === quoteFilter)),
    [activeQuotes, quoteFilter]
  );

  // Combined demand: this store's requests grouped by product.
  // When a product's requests are at different stages the status reads "Mixed status",
  // and `breakdown` says how many requests are at each stage (for example "1 Ordered, 1 Quoted").
  const demandGroups = useMemo(() => {
    const map = new Map();
    requests.forEach((request) => {
      // Same name with a different unit is a different product, so it gets its own row
      const key = `${request.product}|${request.unit || ""}`;
      const group = map.get(key) || {
        key,
        product: request.product,
        unit: request.unit || "",
        total: 0,
        stages: new Map(),
        requestIds: [],
      };
      const label = requestLabel(request.status);
      group.total += Number(request.quantity) || 0;
      group.stages.set(label, (group.stages.get(label) || 0) + 1);
      group.requestIds.push(request.id);
      map.set(key, group);
    });
    return [...map.values()]
      .map((group) => {
        const mixed = group.stages.size > 1;
        return {
          key: group.key,
          product: group.product,
          unit: group.unit,
          total: group.total,
          stores: 1,
          status: mixed ? "Mixed status" : [...group.stages.keys()][0],
          breakdown: mixed ? describeStages(group.stages) : "",
          requestIds: group.requestIds,
          responses: activeQuotes.filter((quote) => group.requestIds.includes(quote.requestId)).length,
        };
      })
      .sort((a, b) => a.product.localeCompare(b.product));
  }, [requests, activeQuotes]);

  const pendingCount = requests.filter(
    (request) => request.status === "Pending" || request.status === "Quoted"
  ).length;

  const demandView = paginate(demandGroups, demandPage);
  const requestView = paginate(requests, requestPage);
  const quoteView = paginate(filteredQuotes, quotePage);

  const selectedRequest = selectedQuote
    ? requests.find((request) => request.id === selectedQuote.requestId)
    : null;
  const quoteTotal = selectedQuote && selectedRequest
    ? selectedQuote.unitPrice * selectedRequest.quantity
    : 0;

  const openNewRequest = () => setRequestModalOpen(true);

  // Throws when the server rejects the request, so the popup can show the errors under its fields.
  // The list is reloaded either way, because a multi-product request can be partly saved.
  const submitRequest = async (nextRequest) => {
    try {
      await saveStoreOwnerProcurementRequest(nextRequest, storeId);
    } finally {
      setRequestPage(1);
      await reload();
    }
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
    const confirmed = await confirm({
      variant: "danger",
      title: "Decline supplier quote?",
      question: `Are you sure you want to decline the quote from ${selectedQuote.supplier}?`,
      confirmLabel: "Decline quote",
    });
    if (!confirmed) return;

    setDeclinedIds((current) => [...current, selectedQuote.id]);
    setSelectedQuote(null);
  };

  const requestResponses = (requestId) =>
    activeQuotes.filter((quote) => quote.requestId === requestId).length;

  const detailQuotes = requestDetails
    ? activeQuotes.filter((quote) => quote.requestId === requestDetails.id && quote.status === "New")
    : [];

  // --- STATES BEFORE THE PAGE CAN SHOW DATA ---
  const blockedMessage = !token
    ? "Please sign in again."
    : storeError
    ? storeError
    : hasNoStores || !storeId
    ? "You don't have a store yet."
    : "";

  if (storeLoading || blockedMessage) {
    return (
      <div className="so-layout procurement-layout">
        <StoreOwnerSidebar />
        <main className="so-main procurement-main">
          {storeLoading ? (
            <p role="status">Loading procurement…</p>
          ) : (
            <p role="alert">{blockedMessage}</p>
          )}
        </main>
      </div>
    );
  }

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
          <button type="button" className="so-btn so-btn-outline" onClick={reload}>Refresh</button>
        </section>

        {loading && <p role="status">Loading procurement…</p>}
        {loadError && (
          <div role="alert" style={{ color: "#b00020" }}>
            <p>{loadError}</p>
            <button type="button" className="procurement-link" onClick={reload}>Reload</button>
          </div>
        )}

        <section className="procurement-demand-summary">
          <div className="procurement-demand-summary-card">
            <span>Pending requests</span>
            <strong>{pendingCount}</strong>
            <small>Open or quoted requests from this store</small>
          </div>
          <div className="procurement-demand-summary-card">
            <span>Aggregated demand</span>
            <strong>{demandGroups.length}</strong>
            <small>Open product groups across requests</small>
          </div>
          <div className="procurement-demand-summary-card">
            <span>Supplier responses</span>
            <strong>{activeQuotes.length}</strong>
            <small>Quotes received for this store&apos;s requests</small>
          </div>
        </section>

        <section className="procurement-panel procurement-demand-panel" aria-labelledby="procurement-demand-heading">
          <div className="procurement-panel-heading">
            <h2 id="procurement-demand-heading">Combined demand by product</h2>
            <p>Requests are grouped by product, so suppliers can quote on the total demand.</p>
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
                {demandView.rows.map((group) => (
                  <tr key={group.key}>
                    <td>
                      {group.product}
                      {unitTag(group.unit)}
                    </td>
                    <td>{group.total}</td>
                    <td>{group.stores}</td>
                    <td>
                      <span
                        className={statusClass(group.status)}
                        title={group.breakdown
                          ? `Requests #${group.requestIds.join(", #")}: ${group.breakdown}`
                          : undefined}
                      >
                        {group.status}
                      </span>
                      {group.breakdown && (
                        <small style={{ display: "block", marginTop: 4 }}>{group.breakdown}</small>
                      )}
                    </td>
                    <td>{group.responses}</td>
                  </tr>
                ))}
                {demandGroups.length === 0 && (
                  <tr><td className="procurement-empty" colSpan="5">No requests yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager total={demandGroups.length} view={demandView} onPage={setDemandPage} />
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
                {requestView.rows.map((request) => {
                  const label = requestStageLabel(request);
                  return (
                    <tr key={request.id}>
                      <td>
                        <button type="button" className="procurement-request-id" onClick={() => setRequestDetails(request)}>
                          #{request.id}
                        </button>
                      </td>
                      <td>{request.product}{unitTag(request.unit)}</td>
                      <td>{request.quantity} {request.unit || "unit"}</td>
                      <td>{closesWithYear(request.closes)}</td>
                      <td>{requestResponses(request.id)}</td>
                      <td><span className={statusClass(label)}>{label}</span></td>
                      <td>
                        {request.status === "Quoted" && (
                          <button type="button" className="procurement-cancel-link" onClick={() => setRequestDetails(request)}>
                            Review quote
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {requests.length === 0 && (
                  <tr><td className="procurement-empty" colSpan="7">No requests yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager total={requests.length} view={requestView} onPage={setRequestPage} />
        </section>

        <section className="procurement-panel" aria-labelledby="procurement-responses-heading">
          <div className="procurement-panel-heading">
            <h2 id="procurement-responses-heading">Supplier responses</h2>
            <p>Review prices and fulfilment options, then choose a quote for your request.</p>
          </div>
          <div className="procurement-filter-tabs" role="group" aria-label="Filter supplier responses by status">
            {QUOTE_FILTERS.map((filter) => (
              <button
                type="button"
                key={filter}
                className={`procurement-filter-tab${quoteFilter === filter ? " active" : ""}`}
                aria-pressed={quoteFilter === filter}
                onClick={() => {
                  setQuoteFilter(filter);
                  setQuotePage(1);
                }}
              >
                {filter}
              </button>
            ))}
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
                {quoteView.rows.map((quote) => {
                  const request = requests.find((item) => item.id === quote.requestId);
                  const label = quoteLabel(quote.status);
                  return (
                    <tr key={quote.id}>
                      <td>{quote.product}{unitTag(quote.unit)}</td>
                      <td>{quote.supplier}</td>
                      <td>{request ? request.quantity : ""}</td>
                      <td>{formatRand(quote.unitPrice)}</td>
                      <td>{quote.deliveryDate}</td>
                      <td><span className={statusClass(label)}>{label}</span></td>
                      <td>
                        <button type="button" className="procurement-link" onClick={() => openQuote(quote)}>
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredQuotes.length === 0 && (
                  <tr>
                    <td className="procurement-empty" colSpan="7">
                      {activeQuotes.length === 0
                        ? "No supplier responses yet."
                        : "No supplier responses with this status."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager total={filteredQuotes.length} view={quoteView} onPage={setQuotePage} />
        </section>
      </main>

      {requestModalOpen && (
        <StoreOwnerProcurementRequestPopup
          storeId={storeId}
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
            <h2 id="request-details-title">Request #{requestDetails.id}</h2>
            <button type="button" className="procurement-close" aria-label="Close" onClick={() => setRequestDetails(null)}>×</button>
          </div>
          <p className="procurement-modal-description">
            Product details and supplier responses for this request.
          </p>
          <div className="procurement-request-summary">
            <div><span>Closes</span><strong>{closesWithYear(requestDetails.closes)}</strong></div>
            <div>
              <span>Status</span>
              <span className={statusClass(requestStageLabel(requestDetails))}>
                {requestStageLabel(requestDetails)}
              </span>
            </div>
          </div>
          <div className="procurement-table-scroll">
            <table className="procurement-table procurement-request-items-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Responses</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{requestDetails.product}{unitTag(requestDetails.unit)}</td>
                  <td>{requestDetails.quantity} {requestDetails.unit || "unit"}</td>
                  <td>{requestResponses(requestDetails.id)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {detailQuotes.length > 0 ? (
            <div className="procurement-modal-actions">
              {detailQuotes.map((quote) => (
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
          <button type="button" className="so-btn so-btn-outline procurement-request-close" onClick={() => setRequestDetails(null)}>
            Close
          </button>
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
            <div><dt>Product</dt><dd>{selectedQuote.product}{selectedQuote.unit ? ` · ${selectedQuote.unit}` : ""}</dd></div>
            <div><dt>Your units</dt><dd>{selectedRequest.quantity}</dd></div>
            <div><dt>Price per unit</dt><dd>{formatRand(selectedQuote.unitPrice)}</dd></div>
            <div><dt>Your total</dt><dd>{formatRand(quoteTotal)}</dd></div>
            {selectedQuote.status !== "New" && (
              <div>
                <dt>Order status</dt>
                <dd>
                  <span className={statusClass(quoteLabel(selectedQuote.status))}>
                    {quoteLabel(selectedQuote.status)}
                  </span>
                </dd>
              </div>
            )}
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