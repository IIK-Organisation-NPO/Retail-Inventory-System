import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import "../../Style/components/Supplier/SupplierDemandRequests.css";

const DEMAND_REQUESTS = [
  {
    id: "air-freshener-300",
    product: "Air Freshener 300ml",
    category: "Household",
    units: 100,
    demand: "100 units",
    stores: 1,
    closes: "Fri, 11 Dec",
    closesOn: "2026-12-11",
    area: "Msunduzi",
    quote: {
      unitPrice: "24.00",
      quantity: "100",
      minimumOrder: "20",
      deliveryDate: "2026-12-12",
    },
  },
  {
    id: "apple-juice-1l",
    product: "Apple Juice 1L",
    category: "Beverages",
    units: 10,
    demand: "10 L",
    stores: 1,
    closes: "Mon, 14 Dec",
    closesOn: "2026-12-14",
    area: "Mkhambathini",
    quote: {
      unitPrice: "18.00",
      quantity: "10",
      minimumOrder: "5",
      deliveryDate: "2026-12-15",
    },
  },
  {
    id: "request-list-blue-balloon",
    product: "Request list (3 products)",
    category: "Multiple categories",
    units: 3,
    demand: "3 products",
    stores: 1,
    closes: "Mon, 14 Dec",
    closesOn: "2026-12-14",
    area: "uMngeni",
    products: [
      { product: "Blue Ballpoint Pen", category: "Stationery", quantity: 20, unit: "unit" },
      { product: "Body Spray 150ml", category: "Personal Care", quantity: 30, unit: "unit" },
      { product: "Cake Flour 1kg", category: "Groceries", quantity: 20, unit: "kg" },
    ],
  },
  {
    id: "request-list-batteries",
    product: "Request list (3 products)",
    category: "Multiple categories",
    units: 3,
    demand: "3 products",
    stores: 1,
    closes: "Mon, 14 Dec",
    closesOn: "2026-12-14",
    area: "Msunduzi",
    products: [
      { product: "AA Batteries 2 Pack", category: "Other", quantity: 20, unit: "unit" },
      { product: "Toothpaste 100ml", category: "Personal Care", quantity: 12, unit: "ml" },
      { product: "Washing Powder 2kg", category: "Household", quantity: 30, unit: "unit" },
    ],
    quote: {
      items: [
        { product: "AA Batteries 2 Pack", unitPrice: "12.00", quantity: "20", unit: "unit" },
        { product: "Toothpaste 100ml", unitPrice: "8.00", quantity: "12", unit: "ml" },
        { product: "Washing Powder 2kg", unitPrice: "30.00", quantity: "30", unit: "unit" },
      ],
    },
  },
  {
    id: "request-list-juice",
    product: "Request list (3 products)",
    category: "Multiple categories",
    units: 3,
    demand: "3 products",
    stores: 1,
    closes: "Mon, 14 Dec",
    closesOn: "2026-12-14",
    area: "Mkhambathini",
    products: [
      { product: "Apple Juice 1L", category: "Beverages", quantity: 10, unit: "L" },
      { product: "Bread Flour 2.5kg", category: "Groceries", quantity: 15, unit: "unit" },
      { product: "Sunflower oil 2L", category: "Groceries", quantity: 8, unit: "unit" },
    ],
    quote: {
      items: [
        { product: "Apple Juice 1L", unitPrice: "15.00", quantity: "10", unit: "L" },
        { product: "Bread Flour 2.5kg", unitPrice: "32.00", quantity: "15", unit: "unit" },
        { product: "Sunflower oil 2L", unitPrice: "42.00", quantity: "8", unit: "unit" },
      ],
    },
  },
];

const INITIAL_QUOTE = {
  unitPrice: "18.50",
  quantity: "72",
  deliveryDate: "2026-11-27",
  minimumOrder: "30",
  collectionAvailable: true,
  collectionDepot: "Pietermaritzburg depot",
  collectionReadyFrom: "2026-11-26",
  notes: "",
  confirmed: true,
};

const INITIAL_LIST_QUOTE = {
  deliveryDate: "2026-12-10",
  collectionAvailable: false,
  collectionDepot: "Pietermaritzburg depot",
  collectionReadyFrom: "2026-12-12",
  notes: "",
  confirmed: true,
};

const formatRand = (value) => `R${Number(value).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const SupplierDemandRequests = () => {
  const confirm = useConfirmation();
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All my categories");
  const [sortOrder, setSortOrder] = useState("Closing soonest");
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedRequest = DEMAND_REQUESTS.find((request) => request.id === searchParams.get("request")) ?? null;
  const [quoteForm, setQuoteForm] = useState(INITIAL_QUOTE);
  const [submittedQuotes, setSubmittedQuotes] = useState(
    Object.fromEntries(DEMAND_REQUESTS.filter((request) => request.quote).map((request) => [request.id, request.quote]))
  );
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [showSubmissionConfirmation, setShowSubmissionConfirmation] = useState(false);

  const visibleRequests = DEMAND_REQUESTS
    .filter((request) => {
      const currentStatus = submittedQuotes[request.id] ? "Quote submitted" : "New";
      return statusFilter === "All" || currentStatus === statusFilter;
    })
    .filter((request) => categoryFilter === "All my categories" || request.category === categoryFilter)
    .slice()
    .sort((left, right) => {
      if (sortOrder === "Highest demand") return right.units - left.units;
      return DEMAND_REQUESTS.findIndex((request) => request.id === left.id) -
        DEMAND_REQUESTS.findIndex((request) => request.id === right.id);
    });

  const openRequest = (request) => {
    setSearchParams({ request: request.id });
    setShowSubmissionConfirmation(false);
  };

  const openQuotationForm = () => {
    setQuoteForm(selectedRequest.products
      ? {
          ...INITIAL_LIST_QUOTE,
          items: selectedRequest.products.map((item) => ({
            ...item,
            requestedQuantity: String(item.quantity),
            quantity: String(item.quantity),
            minimumOrder: "1",
            unitPrice: "",
          })),
        }
      : {
          ...INITIAL_QUOTE,
          quantity: String(selectedRequest.units),
        });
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
    const confirmed = await confirm({
      variant: "primary",
      title: "Submit quotation?",
      question: `Are you sure you want to submit your quotation for ${selectedRequest.products ? "the full request list" : selectedRequest.product}?`,
      confirmLabel: selectedRequest.products ? "Quote full list" : "Submit quotation",
    });
    if (!confirmed) return;

    const submittedQuote = selectedRequest.products
      ? { ...quoteForm, items: quoteForm.items.map((item) => ({ ...item })) }
      : { ...quoteForm };
    setSubmittedQuotes((current) => ({ ...current, [selectedRequest.id]: submittedQuote }));
    setShowSubmissionConfirmation(true);
  };

  const updateQuoteField = (field, value) => {
    setQuoteForm((current) => ({ ...current, [field]: value }));
  };

  const updateListQuoteItem = (index, field, value) => {
    setQuoteForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      )),
    }));
  };

  const quotedDetails = selectedRequest ? submittedQuotes[selectedRequest.id] : null;
  const totalIfAccepted = selectedRequest
    ? formatRand(selectedRequest.products
      ? quoteForm.items?.reduce(
          (total, item) => total + Number(item.unitPrice || 0) * Number(item.quantity || 0),
          0
        ) ?? 0
      : Number(quoteForm.unitPrice || 0) * selectedRequest.units)
    : "";
  const requestItems = selectedRequest
    ? selectedRequest.products ?? [{
        product: selectedRequest.product,
        category: selectedRequest.category,
        quantity: selectedRequest.units,
        unit: selectedRequest.category === "Beverages" ? "L" : "unit",
      }]
    : [];
  const quotedItems = quotedDetails
    ? quotedDetails.items ?? [{
        product: selectedRequest.product,
        unitPrice: quotedDetails.unitPrice,
        quantity: quotedDetails.quantity,
        unit: requestItems[0].unit,
      }]
    : [];

  return (
    <div className="supplier-demand-layout">
      <SupplierSidebar showActivityBadges />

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
              aria-label="Tiger Brands Ltd company profile"
            >
              <span className="supplier-demand-company-initials" aria-hidden="true">TB</span>
              <span>Tiger Brands Ltd</span>
            </Link>
            <SupplierUserMenu />
          </div>
        </header>

        {selectedRequest ? (
          <section className="supplier-request-detail" aria-label={`${selectedRequest.product} demand details`}>
            <button
              type="button"
              className="supplier-demand-back-link"
              onClick={() => setSearchParams({}, { replace: true })}
            >
              ← Back to demand requests
            </button>

            <section className="supplier-demand-card supplier-request-products-card">
              {selectedRequest.products && (
                <span className="supplier-demand-product-tag">Multi-product request</span>
              )}
              <div className="supplier-request-products-heading">
                <div>
                  <h2>{selectedRequest.products ? "Products requested together" : "Product requested"}</h2>
                  {selectedRequest.products && (
                    <p>Review every product and quantity before submitting one itemized quote.</p>
                  )}
                </div>
                <span>{requestItems.length} {requestItems.length === 1 ? "item" : "line items"}</span>
              </div>
              <div className="supplier-demand-table-scroll">
                <table className="supplier-demand-table">
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Category</th>
                      <th scope="col">Requested quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requestItems.map((item) => (
                      <tr key={item.product}>
                        <td>{item.product}</td>
                        <td>{item.category}</td>
                        <td>{item.quantity} {item.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="supplier-request-detail-panels">
              <section className="supplier-demand-card supplier-request-area-card">
                <h2>Store delivery area</h2>
                <p>{selectedRequest.area}</p>
                <p>Quotes close {selectedRequest.closes}</p>
              </section>

              <section className="supplier-demand-card supplier-your-quotation">
                <h2>Your quotation</h2>
                {quotedDetails ? (
                  <>
                    <p>Your complete itemized quotation has been submitted.</p>
                    <div className="supplier-demand-table-scroll">
                      <table className="supplier-demand-table supplier-quotation-lines">
                        <thead>
                          <tr>
                            <th scope="col">Product</th>
                            <th scope="col">Your price</th>
                            <th scope="col">Quantity</th>
                          </tr>
                        </thead>
                        <tbody>
                          {quotedItems.map((item) => (
                            <tr key={item.product}>
                              <td>{item.product}</td>
                              <td>{formatRand(item.unitPrice)} / {item.unit}</td>
                              <td>{item.quantity} {item.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <>
                    <p>Quote each product and submit the complete list once.</p>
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
                  <option>All my categories</option>
                  <option>Groceries</option>
                  <option>Drinks</option>
                  <option>Beverages</option>
                  <option>Household</option>
                  <option>Multiple categories</option>
                  <option>Other</option>
                  <option>Personal Care</option>
                </select>
              </label>
              <label>
                <span className="supplier-visually-hidden">Sort demand requests</span>
                <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                  <option>Closing soonest</option>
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
                      <th scope="col">Closes</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="supplier-visually-hidden">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRequests.map((request) => {
                      const hasQuote = Boolean(submittedQuotes[request.id]);
                      return (
                        <tr key={request.id}>
                          <td>
                            {request.products ? (
                              <div className="supplier-demand-product-cell">
                                <span className="supplier-demand-product-tag">Multi-product list</span>
                                <strong>{request.product}</strong>
                                <span className="supplier-demand-product-preview">
                                  {request.products.slice(0, 2).map((item) => item.product).join(", ")} and 1 more
                                </span>
                              </div>
                            ) : request.product}
                          </td>
                          <td>{request.category}</td>
                          <td>{request.demand}</td>
                          <td>{request.stores}</td>
                          <td>{request.closes}</td>
                          <td>
                            <span className={`supplier-demand-status${hasQuote ? "" : " new"}`}>
                              {hasQuote ? "Quote submitted" : "New"}
                            </span>
                          </td>
                          <td>
                            <button type="button" className="supplier-demand-text-action" onClick={() => openRequest(request)}>
                              {request.products ? "View list" : "View"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRequests.length === 0 && (
                      <tr><td className="supplier-demand-empty" colSpan="7">No requests match these filters.</td></tr>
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
            className={`supplier-demand-modal${selectedRequest.products ? " supplier-demand-modal-list" : ""}`}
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
                {selectedRequest.products ? (
                  <>
                    <p>Your itemized quotation has been submitted for this request list.</p>
                    <div className="supplier-demand-table-scroll">
                      <table className="supplier-demand-table supplier-quotation-lines">
                        <thead>
                          <tr><th scope="col">Product</th><th scope="col">Your price</th><th scope="col">Quantity</th></tr>
                        </thead>
                        <tbody>
                          {quoteForm.items.map((item) => (
                            <tr key={item.product}>
                              <td>{item.product}</td>
                              <td>{formatRand(item.unitPrice)} / {item.unit}</td>
                              <td>{item.quantity} {item.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="supplier-quotation-total">
                      <strong>Total if all items are accepted</strong>
                      <strong>{totalIfAccepted}</strong>
                    </p>
                  </>
                ) : (
                  <>
                    <p>Each store will see its own share of your quotation. You will be told when stores accept.</p>
                    <dl className="supplier-quote-summary">
                      <div><dt>Product</dt><dd>{selectedRequest.product}</dd></div>
                      <div><dt>Unit price</dt><dd>{formatRand(quoteForm.unitPrice)}</dd></div>
                      <div><dt>Quantity</dt><dd>{quoteForm.quantity}</dd></div>
                      <div><dt>Minimum order</dt><dd>{quoteForm.minimumOrder} units</dd></div>
                      <div><dt>Total if all accepted</dt><dd>{totalIfAccepted}</dd></div>
                      <div>
                        <dt>Delivery date</dt>
                        <dd>{new Date(`${quoteForm.deliveryDate}T00:00:00`).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}</dd>
                      </div>
                      {quoteForm.collectionAvailable && (
                        <div>
                          <dt>Collection</dt>
                          <dd>{quoteForm.collectionDepot}, ready from {new Date(`${quoteForm.collectionReadyFrom}T00:00:00`).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}</dd>
                        </div>
                      )}
                    </dl>
                  </>
                )}
                <span className="supplier-demand-status">Submitted</span>
                <button type="button" className="supplier-demand-primary-button" onClick={returnToRequests}>
                  Back to demand requests
                </button>
              </div>
            ) : (
              <form className="supplier-quotation-form" onSubmit={handleQuoteSubmit}>
                {selectedRequest.products ? (
                  <>
                    <p className="supplier-quotation-help">
                      Enter your unit price and quantity for each requested product.
                    </p>
                    <div className="supplier-quotation-list-summary">
                      <strong>Itemized request list</strong>
                      <span>{quoteForm.items.length} products; quote each product below</span>
                    </div>
                    <div className="supplier-quotation-list-fields">
                      {quoteForm.items.map((item, index) => (
                        <fieldset key={item.product}>
                          <legend>{item.product}</legend>
                          <span className="supplier-quotation-requested">
                            Requested: {item.requestedQuantity} {item.unit}
                          </span>
                          <label>
                            <span>Unit price (R) <span className="supplier-quotation-required">*</span></span>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={item.unitPrice}
                              onChange={(event) => updateListQuoteItem(index, "unitPrice", event.target.value)}
                              required
                            />
                          </label>
                          <label>
                            <span>Quantity you can supply <span className="supplier-quotation-required">*</span></span>
                            <input
                              type="number"
                              min={item.minimumOrder}
                              max={item.requestedQuantity}
                              step="1"
                              value={item.quantity}
                              onChange={(event) => updateListQuoteItem(index, "quantity", event.target.value)}
                              required
                            />
                          </label>
                          <label>
                            <span>Minimum order quantity <span className="supplier-quotation-required">*</span></span>
                            <input
                              type="number"
                              min="1"
                              max={item.quantity}
                              step="1"
                              value={item.minimumOrder}
                              onChange={(event) => updateListQuoteItem(index, "minimumOrder", event.target.value)}
                              required
                            />
                          </label>
                          <strong className="supplier-quotation-line-total">
                            Line total: {formatRand(Number(item.unitPrice || 0) * Number(item.quantity || 0))}
                          </strong>
                        </fieldset>
                      ))}
                    </div>
                    <label className="supplier-quotation-list-date">
                      Delivery date for the complete list *
                      <input
                        type="date"
                        value={quoteForm.deliveryDate}
                        onChange={(event) => updateQuoteField("deliveryDate", event.target.value)}
                        required
                      />
                    </label>
                    <section className="supplier-quotation-list-collection">
                      <h3>Collection (optional)</h3>
                      <label className="supplier-quotation-collection-toggle">
                        <input
                          type="checkbox"
                          checked={quoteForm.collectionAvailable}
                          onChange={(event) => updateQuoteField("collectionAvailable", event.target.checked)}
                        />
                        <span>Stores can collect this complete list from my depot.</span>
                      </label>
                      {quoteForm.collectionAvailable && (
                        <div className="supplier-quotation-collection-fields">
                          <label>
                            Collection depot
                            <select
                              value={quoteForm.collectionDepot}
                              onChange={(event) => updateQuoteField("collectionDepot", event.target.value)}
                            >
                              <option>Pietermaritzburg depot</option>
                              <option>Durban depot</option>
                            </select>
                          </label>
                          <label>
                            Ready for collection from
                            <input
                              type="date"
                              value={quoteForm.collectionReadyFrom}
                              onChange={(event) => updateQuoteField("collectionReadyFrom", event.target.value)}
                            />
                          </label>
                        </div>
                      )}
                    </section>
                    <label className="supplier-quotation-notes">
                      Notes (optional)
                      <textarea
                        rows="3"
                        value={quoteForm.notes}
                        onChange={(event) => updateQuoteField("notes", event.target.value)}
                      />
                    </label>
                    <label className="supplier-quotation-confirm">
                      <input
                        type="checkbox"
                        checked={quoteForm.confirmed}
                        onChange={(event) => updateQuoteField("confirmed", event.target.checked)}
                        required
                      />
                      <span>I confirm I can supply every quoted product by the delivery date.</span>
                    </label>
                    <p className="supplier-quotation-total">
                      <strong>Total if all quoted lines are accepted</strong>
                      <strong>{totalIfAccepted}</strong>
                    </p>
                    <div className="supplier-quotation-actions">
                      <button type="submit" className="supplier-demand-primary-button">Submit quotation</button>
                      <button type="button" className="supplier-demand-secondary-button" onClick={requestCloseQuotation}>
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                <div className="supplier-quotation-product">
                  <strong>{selectedRequest.product}</strong>
                  <span>Combined demand: {selectedRequest.demand}</span>
                </div>

                <div className="supplier-quotation-fields">
                  <label>
                    Unit price (R) *
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={quoteForm.unitPrice}
                      onChange={(event) => updateQuoteField("unitPrice", event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Quantity you can supply *
                    <input
                      type="number"
                      min="1"
                      max={selectedRequest.units}
                      step="1"
                      value={quoteForm.quantity}
                      onChange={(event) => updateQuoteField("quantity", event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Delivery date *
                    <input
                      type="date"
                      min="2026-11-23"
                      value={quoteForm.deliveryDate}
                      onChange={(event) => updateQuoteField("deliveryDate", event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Minimum order quantity *
                    <input
                      type="number"
                      min="1"
                      max={quoteForm.quantity || selectedRequest.units}
                      step="1"
                      value={quoteForm.minimumOrder}
                      onChange={(event) => updateQuoteField("minimumOrder", event.target.value)}
                      required
                    />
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
                      onChange={(event) => updateQuoteField("collectionAvailable", event.target.checked)}
                    />
                    <span>Stores can collect this order from my depot.</span>
                  </label>
                  <div className="supplier-quotation-collection-fields">
                    <label>
                      Collection depot
                      <select
                        value={quoteForm.collectionDepot}
                        onChange={(event) => updateQuoteField("collectionDepot", event.target.value)}
                        disabled={!quoteForm.collectionAvailable}
                      >
                        <option>Pietermaritzburg depot</option>
                        <option>Durban depot</option>
                      </select>
                    </label>
                    <label>
                      Ready for collection from
                      <input
                        type="date"
                        value={quoteForm.collectionReadyFrom}
                        onChange={(event) => updateQuoteField("collectionReadyFrom", event.target.value)}
                        disabled={!quoteForm.collectionAvailable}
                      />
                    </label>
                  </div>
                  <p>Each store chooses delivery or collection when it confirms.</p>
                </section>

                <label className="supplier-quotation-notes">
                  Notes (optional)
                  <textarea
                    rows="3"
                    value={quoteForm.notes}
                    onChange={(event) => updateQuoteField("notes", event.target.value)}
                  />
                </label>

                <label className="supplier-quotation-confirm">
                  <input
                    type="checkbox"
                    checked={quoteForm.confirmed}
                    onChange={(event) => updateQuoteField("confirmed", event.target.checked)}
                    required
                  />
                  <span>I confirm I can supply this quantity by the delivery date.</span>
                </label>

                <p className="supplier-quotation-total">
                  <strong>Total if all {selectedRequest.units} units are accepted</strong>
                  <strong>{totalIfAccepted}</strong>
                </p>

                <div className="supplier-quotation-actions">
                  <button type="submit" className="supplier-demand-primary-button">
                    Submit quotation
                  </button>
                  <button type="button" className="supplier-demand-secondary-button" onClick={requestCloseQuotation}>
                    Cancel
                  </button>
                </div>
                  </>
                )}
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default SupplierDemandRequests;
