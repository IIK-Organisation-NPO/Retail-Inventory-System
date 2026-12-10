// src/pages/suppliers/SupplierDemandRequests.jsx
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import { notifyCountsChanged } from "../../utils/supplierCounts";
import "../../Style/components/Supplier/SupplierDemandRequests.css";

const API_BASE = "http://localhost:5000";

const DEPOTS = ["Pietermaritzburg depot", "Durban depot"];

const EMPTY_QUOTE = {
  unitPrice: "",
  quantity: "",
  deliveryDate: "",
  minimumOrder: "",
  collectionAvailable: false,
  collectionDepot: "",
  collectionReadyFrom: "",
  notes: "",
  confirmed: false,
};

const apiRequest = async (path = "", options = {}) => {
  const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
  const res = await fetch(`${API_BASE}/api/supplier/demand-requests${path}`, {
    ...options,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body.message || `Request failed (${res.status}).`);
    error.fields = body.errors || {};
    throw error;
  }
  return body;
};

const formatDate = (value) =>
  value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", year: "numeric",
      })
    : "—";

const toDay = (date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const today = () => toDay(new Date());

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toDay(d);
};

// Returns { field: message }. The server checks the same rules again.
const validateQuote = (form, available) => {
  const errors = {};
  const price = String(form.unitPrice).trim();
  const quantity = Number(form.quantity);
  const minimum = Number(form.minimumOrder);
  const quantityOk = Number.isInteger(quantity) && quantity >= 1 && quantity <= available;

  if (!price) errors.unitPrice = "Enter a unit price.";
  else if (!(Number(price) >= 0.01)) errors.unitPrice = "Unit price must be at least R0.01.";
  else if (!/^\d+(\.\d{1,2})?$/.test(price)) errors.unitPrice = "Use no more than 2 decimal places.";
  else if (quantityOk && Number(price) * quantity > 99999999.99) errors.unitPrice = "The total is too large.";

  if (!form.quantity) errors.quantity = "Enter the quantity you can supply.";
  else if (!quantityOk) errors.quantity = `Enter a whole number from 1 to ${available}.`;

  if (!form.deliveryDate) errors.deliveryDate = "Choose a delivery date.";
  else if (form.deliveryDate < tomorrow()) errors.deliveryDate = "Choose a delivery date after today.";

  if (!form.minimumOrder) errors.minimumOrder = "Enter a minimum order quantity.";
  else if (!Number.isInteger(minimum) || minimum < 1) errors.minimumOrder = "Enter a whole number of 1 or more.";
  else if (quantityOk && minimum > quantity) errors.minimumOrder = "Cannot be more than the quantity you can supply.";

  if (form.collectionAvailable) {
    if (!form.collectionDepot) errors.collectionDepot = "Choose a collection depot.";
    if (!form.collectionReadyFrom) errors.collectionReadyFrom = "Choose the date it is ready for collection.";
    else if (form.collectionReadyFrom < today()) errors.collectionReadyFrom = "Choose a date from today onward.";
  }

  if (form.notes.trim().length > 500) errors.notes = "Notes must be 500 characters or fewer.";
  if (!form.confirmed) errors.confirmed = "Tick the box to confirm you can supply this.";

  return errors;
};

const errorBorder = (message) => (message ? { borderColor: "#b00020" } : undefined);

const quoteLabel = (request) => (request.quote ? "Quote submitted" : "New");

const FieldError = ({ message }) =>
  message ? <span role="alert" style={{ color: "#b00020", fontSize: "0.875rem" }}>{message}</span> : null;

const formatRand = (value) => `R${Number(value).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const SupplierDemandRequests = () => {
  const confirm = useConfirmation();
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [sortOrder, setSortOrder] = useState("Newest first");
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState({ companyName: "", requests: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [quoteForm, setQuoteForm] = useState(EMPTY_QUOTE);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [showSubmissionConfirmation, setShowSubmissionConfirmation] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiRequest()
      .then((body) => { if (!cancelled) setData(body); })
      .catch((err) => { if (!cancelled) setLoadError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const reload = async () => {
    setLoading(true);
    setLoadError("");
    try {
      setData(await apiRequest());
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const { requests, companyName } = data;
  const selectedRequest =
    requests.find((request) => String(request.id) === searchParams.get("request")) ?? null;
  const categories = [...new Set(requests.map((request) => request.category))].sort();

  const visibleRequests = requests
    .filter((request) => statusFilter === "All" || quoteLabel(request) === statusFilter)
    .filter((request) => categoryFilter === "All categories" || request.category === categoryFilter)
    .slice()
    .sort((left, right) => (sortOrder === "Highest demand" ? right.units - left.units : 0));

  const openRequest = (request) => {
    setSearchParams({ request: String(request.id) });
    setShowSubmissionConfirmation(false);
  };

  const openQuotationForm = () => {
    setQuoteForm({
      ...EMPTY_QUOTE,
      quantity: String(selectedRequest.units),
    });
    setFieldErrors({});
    setSubmitError("");
    setShowSubmissionConfirmation(false);
    setIsQuoteModalOpen(true);
  };

  const closeQuotationModal = () => {
    setIsQuoteModalOpen(false);
    setShowSubmissionConfirmation(false);
  };

  const requestCloseQuotation = async () => {
    if (showSubmissionConfirmation) {
      closeQuotationModal();
      return;
    }

    const confirmed = await confirm({
      variant: "danger",
      title: "Discard quotation?",
      question: "Are you sure you want to discard this quotation draft?",
    });
    if (confirmed) closeQuotationModal();
  };

  const returnToRequests = () => {
    closeQuotationModal();
    setSearchParams({}, { replace: true });
  };

  const handleQuoteSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitError("");
    const found = validateQuote(quoteForm, selectedRequest.units);
    setFieldErrors(found);
    if (Object.keys(found).length > 0) return;

    // CHANGED: confirm before submitting (from origin/kgotso). Placed after
    // validation so an invalid form never prompts.
    const confirmed = await confirm({
      variant: "primary",
      title: "Submit quotation?",
      question: `Are you sure you want to submit your quotation for ${selectedRequest.product}?`,
      confirmLabel: "Submit quotation",
    });
    if (!confirmed) return;

    setSubmitting(true);
    try {
      // Only send collection details when collection is ticked
      const payload = {
        ...quoteForm,
        collectionDepot: quoteForm.collectionAvailable ? quoteForm.collectionDepot : "",
        collectionReadyFrom: quoteForm.collectionAvailable ? quoteForm.collectionReadyFrom : "",
      };
      await apiRequest(`/${selectedRequest.id}/quotes`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setShowSubmissionConfirmation(true);
      await reload();
      // The request is now quoted, so the sidebar "Demand requests" number goes down
      notifyCountsChanged();
    } catch (err) {
      setFieldErrors(err.fields || {});
      setSubmitError(Object.keys(err.fields || {}).length ? "Check the fields marked in red." : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const updateQuoteField = (field, value) => {
    setQuoteForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const toggleCollection = (checked) => {
    setQuoteForm((current) => ({ ...current, collectionAvailable: checked }));
    setFieldErrors((current) => ({
      ...current,
      collectionAvailable: undefined,
      collectionDepot: undefined,
      collectionReadyFrom: undefined,
    }));
  };

  const quotedDetails = selectedRequest?.quote ?? null;
  const totalIfAccepted = formatRand(
    Number(quoteForm.unitPrice || 0) * Number(quoteForm.quantity || 0)
  );

  return (
    <div className="supplier-demand-layout">
      <SupplierSidebar />

      <main className="supplier-demand-main">
        <header className="supplier-demand-header">
          <h1>
            {selectedRequest
              ? selectedRequest.products ? "Request list" : selectedRequest.product
              : "Demand requests"}
          </h1>
          <div className="supplier-demand-account">
            <Link
              to="/supplier/company-profile"
              className="supplier-demand-company-pill"
              aria-label="Company profile"
            >
              <span className="supplier-demand-company-initials" aria-hidden="true">{companyName?.[0]?.toUpperCase() || "S"}</span>
              <span>{companyName || "Supplier"}</span>
            </Link>
            <SupplierUserMenu />
          </div>
        </header>

        {loading && requests.length === 0 ? (
          <p role="status">Loading demand requests…</p>
        ) : loadError ? (
          <div role="alert">
            <p>{loadError}</p>
            <button type="button" className="supplier-demand-primary-button" onClick={reload}>Retry</button>
          </div>
        ) : selectedRequest ? (
          <section className="supplier-request-detail" aria-label={`${selectedRequest.product} demand details`}>
            <button
              type="button"
              className="supplier-demand-back-link"
              onClick={() => setSearchParams({}, { replace: true })}
            >
              ← Back to demand requests
            </button>

            <div className="supplier-request-stats">
              <article><span>Combined demand</span><strong>{selectedRequest.units} {selectedRequest.unit}</strong></article>
              <article><span>Stores</span><strong>{selectedRequest.stores || "—"}</strong></article>
              <article><span>Category</span><strong>{selectedRequest.category}</strong></article>
              <article><span>Posted</span><strong>{formatDate(selectedRequest.postedOn)}</strong></article>
            </div>

            <div className="supplier-request-detail-panels">
              <section className="supplier-demand-card">
                <h2>Demand by store</h2>
                {selectedRequest.storeList?.length > 0 ? (
                  <div className="supplier-demand-table-scroll">
                    <table className="supplier-demand-table">
                      <thead>
                        <tr>
                          <th scope="col">Store</th>
                          <th scope="col">Address</th>
                          <th scope="col">Units</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedRequest.storeList.map((store) => (
                          <tr key={store.id}>
                            <td>{store.name}</td>
                            <td>{store.address}</td>
                            <td>{store.units}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>No stores are recorded for this request.</p>
                )}
                <p className="supplier-quote-privacy-note">
                  Contact details are shared only after a store accepts your quotation.
                </p>
              </section>

              <section className="supplier-demand-card supplier-your-quotation">
                <h2>Your quotation</h2>
                {quotedDetails ? (
                  <>
                    <p>Your quotation has been submitted for this request.</p>
                    <dl className="supplier-quote-summary">
                      <div><dt>Unit price</dt><dd>{formatRand(quotedDetails.unitPrice)}</dd></div>
                      <div><dt>Quantity</dt><dd>{quotedDetails.quantity}</dd></div>
                      <div><dt>Minimum order</dt><dd>{quotedDetails.minimumOrder} units</dd></div>
                      <div><dt>Total</dt><dd>{formatRand(quotedDetails.total)}</dd></div>
                      <div><dt>Delivery date</dt><dd>{formatDate(quotedDetails.deliveryDate)}</dd></div>
                      {quotedDetails.collectionDepot && (
                        <div>
                          <dt>Collection</dt>
                          <dd>
                            {quotedDetails.collectionDepot}
                            {quotedDetails.collectionReadyFrom
                              ? `, ready from ${formatDate(quotedDetails.collectionReadyFrom)}`
                              : ""}
                          </dd>
                        </div>
                      )}
                      <div><dt>Status</dt><dd>{quotedDetails.status}</dd></div>
                    </dl>
                  </>
                ) : (
                  <>
                    <p>Quote this request and submit the details once.</p>
                    <button type="button" className="supplier-demand-primary-button" onClick={openQuotationForm}>
                      {selectedRequest.products ? "Quote full list" : "Submit quotation"}
                    </button>
                    <div className="supplier-quote-privacy-note">
                      Quotes from other suppliers are not shown to you.
                    </div>
                  </>
                )}
              </section>
            </div>
          </section>
        ) : (
          <section className="supplier-demand-list" aria-label="Supplier demand requests">
            <div className="supplier-demand-filters" role="group" aria-label="Filter by quote status">
              {["All", "New", "Quote submitted"].map((filter) => (
                <button
                  type="button"
                  key={filter}
                  className={`supplier-demand-filter${statusFilter === filter ? " active" : ""}`}
                  aria-pressed={statusFilter === filter}
                  onClick={() => setStatusFilter(filter)}
                >
                  {filter}
                </button>
              ))}
            </div>

            <div className="supplier-demand-selectors">
              <label>
                <span className="supplier-visually-hidden">Product category</span>
                <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                  <option>All categories</option>
                  {categories.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label>
                <span className="supplier-visually-hidden">Sort demand requests</span>
                <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                  <option>Newest first</option>
                  <option>Highest demand</option>
                </select>
              </label>
            </div>

            <section className="supplier-demand-card supplier-demand-list-card">
              <h2>Open store requests</h2>
              <div className="supplier-demand-table-scroll">
                <table className="supplier-demand-table">
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Category</th>
                      <th scope="col">Combined demand</th>
                      <th scope="col">Stores</th>
                      <th scope="col">Posted</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="supplier-visually-hidden">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRequests.map((request) => {
                      const hasQuote = Boolean(request.quote);
                      return (
                        <tr key={request.id}>
                          <td>{request.product}</td>
                          <td>{request.category}</td>
                          <td>{request.units} {request.unit}</td>
                          <td>{request.stores || "—"}</td>
                          <td>{formatDate(request.postedOn)}</td>
                          <td>
                            <span className={`supplier-demand-status${hasQuote ? "" : " new"}`}>
                              {hasQuote ? "Quote submitted" : "New"}
                            </span>
                          </td>
                          <td>
                            <button type="button" className="supplier-demand-text-action" onClick={() => openRequest(request)}>
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRequests.length === 0 && (
                      <tr><td className="supplier-demand-empty" colSpan="7">{requests.length === 0 ? "No open demand requests yet." : "No requests match these filters."}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <p className="supplier-demand-footnote">
              Requests from many stores are added together, so you quote once for the whole amount.
            </p>
          </section>
        )}
      </main>

      {isQuoteModalOpen && selectedRequest && (
        <div className="supplier-demand-modal-backdrop">
          <section
            className="supplier-demand-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-demand-modal-title"
          >
            <header className="supplier-demand-modal-header">
              <h2 id="supplier-demand-modal-title">
                {showSubmissionConfirmation
                  ? "Quotation submitted"
                  : "Submit quotation"}
              </h2>
              <button type="button" className="supplier-demand-modal-close" onClick={requestCloseQuotation} aria-label="Close">
                ×
              </button>
            </header>

            {showSubmissionConfirmation ? (
              <div className="supplier-quotation-success">
                <p>Your quotation has been saved.</p>
                <dl className="supplier-quote-summary">
                  <div><dt>Product</dt><dd>{selectedRequest.product}</dd></div>
                  <div><dt>Unit price</dt><dd>{formatRand(quoteForm.unitPrice)}</dd></div>
                  <div><dt>Quantity</dt><dd>{quoteForm.quantity}</dd></div>
                  <div><dt>Minimum order</dt><dd>{quoteForm.minimumOrder} units</dd></div>
                  <div><dt>Total</dt><dd>{totalIfAccepted}</dd></div>
                  <div><dt>Delivery date</dt><dd>{formatDate(quoteForm.deliveryDate)}</dd></div>
                  {quoteForm.collectionAvailable && (
                    <div>
                      <dt>Collection</dt>
                      <dd>
                        {quoteForm.collectionDepot}, ready from {formatDate(quoteForm.collectionReadyFrom)}
                      </dd>
                    </div>
                  )}
                </dl>
                <span className="supplier-demand-status">Submitted</span>
                <button type="button" className="supplier-demand-primary-button" onClick={returnToRequests}>
                  Back to demand requests
                </button>
              </div>
            ) : (
              <form className="supplier-quotation-form" onSubmit={handleQuoteSubmit} noValidate>
                <div className="supplier-quotation-product">
                  <strong>{selectedRequest.product}</strong>
                  <span>Combined demand: {selectedRequest.units} {selectedRequest.unit}</span>
                </div>

                <div className="supplier-quotation-fields">
                  <label>
                    Unit price (R) *
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={quoteForm.unitPrice}
                      style={errorBorder(fieldErrors.unitPrice)}
                      aria-invalid={Boolean(fieldErrors.unitPrice)}
                      onChange={(event) => updateQuoteField("unitPrice", event.target.value)}
                      required
                    />
                    <FieldError message={fieldErrors.unitPrice} />
                  </label>
                  <label>
                    Quantity you can supply *
                    <input
                      type="number"
                      min="1"
                      max={selectedRequest.units}
                      step="1"
                      value={quoteForm.quantity}
                      style={errorBorder(fieldErrors.quantity)}
                      aria-invalid={Boolean(fieldErrors.quantity)}
                      onChange={(event) => updateQuoteField("quantity", event.target.value)}
                      required
                    />
                    <FieldError message={fieldErrors.quantity} />
                  </label>
                  <label>
                    Delivery date *
                    <input
                      type="date"
                      min={tomorrow()}
                      value={quoteForm.deliveryDate}
                      style={errorBorder(fieldErrors.deliveryDate)}
                      aria-invalid={Boolean(fieldErrors.deliveryDate)}
                      onChange={(event) => updateQuoteField("deliveryDate", event.target.value)}
                      required
                    />
                    <FieldError message={fieldErrors.deliveryDate} />
                  </label>
                  <label>
                    Minimum order quantity *
                    <input
                      type="number"
                      min="1"
                      max={quoteForm.quantity || selectedRequest.units}
                      step="1"
                      value={quoteForm.minimumOrder}
                      style={errorBorder(fieldErrors.minimumOrder)}
                      aria-invalid={Boolean(fieldErrors.minimumOrder)}
                      onChange={(event) => updateQuoteField("minimumOrder", event.target.value)}
                      required
                    />
                    <FieldError message={fieldErrors.minimumOrder} />
                  </label>
                </div>

                <p className="supplier-quotation-help">
                  The order goes ahead only if stores accept at least this many units.
                </p>

                <section className="supplier-quotation-collection" aria-labelledby="supplier-collection-title">
                  <h3 id="supplier-collection-title">Collection (optional)</h3>
                  <label className="supplier-quotation-collection-toggle">
                    <input
                      type="checkbox"
                      checked={quoteForm.collectionAvailable}
                      onChange={(event) => toggleCollection(event.target.checked)}
                    />
                    <span>Stores can collect this order from my depot.</span>
                  </label>
                  <div className="supplier-quotation-collection-fields">
                    <label>
                      Collection depot
                      <select
                        value={quoteForm.collectionDepot}
                        style={errorBorder(fieldErrors.collectionDepot)}
                        aria-invalid={Boolean(fieldErrors.collectionDepot)}
                        onChange={(event) => updateQuoteField("collectionDepot", event.target.value)}
                        disabled={!quoteForm.collectionAvailable}
                      >
                        <option value="">Select a depot</option>
                        {DEPOTS.map((depot) => (
                          <option key={depot} value={depot}>{depot}</option>
                        ))}
                      </select>
                      <FieldError message={fieldErrors.collectionDepot} />
                    </label>
                    <label>
                      Ready for collection from
                      <input
                        type="date"
                        min={today()}
                        value={quoteForm.collectionReadyFrom}
                        style={errorBorder(fieldErrors.collectionReadyFrom)}
                        aria-invalid={Boolean(fieldErrors.collectionReadyFrom)}
                        onChange={(event) => updateQuoteField("collectionReadyFrom", event.target.value)}
                        disabled={!quoteForm.collectionAvailable}
                      />
                      <FieldError message={fieldErrors.collectionReadyFrom} />
                    </label>
                  </div>
                  <p>Each store chooses delivery or collection when it confirms.</p>
                </section>

                <label className="supplier-quotation-notes">
                  Notes (optional)
                  <textarea
                    rows="3"
                    maxLength={500}
                    value={quoteForm.notes}
                    style={errorBorder(fieldErrors.notes)}
                    aria-invalid={Boolean(fieldErrors.notes)}
                    onChange={(event) => updateQuoteField("notes", event.target.value)}
                  />
                  <FieldError message={fieldErrors.notes} />
                </label>

                <label className="supplier-quotation-confirm">
                  <input
                    type="checkbox"
                    checked={quoteForm.confirmed}
                    aria-invalid={Boolean(fieldErrors.confirmed)}
                    onChange={(event) => updateQuoteField("confirmed", event.target.checked)}
                    required
                  />
                  <span>I confirm I can supply this quantity by the delivery date.</span>
                </label>
                <FieldError message={fieldErrors.confirmed} />

                <p className="supplier-quotation-total">
                  <strong>Total for your quantity</strong>
                  <strong>{totalIfAccepted}</strong>
                </p>

                <FieldError message={submitError} />

                <div className="supplier-quotation-actions">
                  <button type="submit" disabled={submitting} className="supplier-demand-primary-button">
                    {submitting ? "Submitting..." : "Submit quotation"}
                  </button>
                  <button type="button" className="supplier-demand-secondary-button" onClick={requestCloseQuotation}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default SupplierDemandRequests;