import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import { notifyCountsChanged } from "../../utils/supplierCounts";
import "../../Style/components/Supplier/SupplierQuotations.css";

const API_BASE = "http://localhost:5000";

// Database status -> label shown on this page
const STATUS_LABELS = { Pending: "Submitted", Rejected: "Declined" };

const apiRequest = async (path = "", options = {}) => {
  const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
  const res = await fetch(`${API_BASE}/api/supplier/quotations${path}`, {
    ...options,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || `Request failed (${res.status}).`);
  return body;
};

const formatRand = (value) =>
  value === null || value === undefined
    ? "—"
    : `R${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (value) =>
  value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

const toViewModel = (q) => ({
  key: q.id,
  id: q.reference,
  product: q.product || (q.requestId ? `Purchase request #${q.requestId}` : "—"),
  unitPrice: formatRand(q.unitPrice),
  quantity: q.quantity ?? "—",
  minimumOrder: q.minimumOrder ?? "—",
  total: formatRand(q.total),
  delivery: formatDate(q.deliveryDate),
  submittedOn: formatDate(q.submittedOn),
  notes: q.notes || "None",
  status: STATUS_LABELS[q.status] || q.status,
});

const fetchQuotations = async () => {
  const body = await apiRequest();
  return { companyName: body.companyName, quotations: body.quotations.map(toViewModel) };
};

const FILTERS = ["All", "Submitted", "Accepted", "Declined", "Withdrawn"];

const SupplierQuotations = () => {
  const [activeFilter, setActiveFilter] = useState("All");
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [data, setData] = useState({ companyName: "", quotations: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchQuotations()
      .then((result) => { if (!cancelled) setData(result); })
      .catch((err) => { if (!cancelled) setLoadError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const reload = async () => {
    setLoading(true);
    setLoadError("");
    try {
      setData(await fetchQuotations());
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const openQuote = (quote) => {
    setSelectedQuote(quote);
    setConfirming(false);
    setActionError("");
  };

  const withdrawQuote = async () => {
    setWithdrawing(true);
    setActionError("");
    try {
      await apiRequest(`/${selectedQuote.key}/withdraw`, { method: "PATCH" });
      setSelectedQuote(null);
      await reload();
      // Keep the sidebar numbers in step with the change
      notifyCountsChanged();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWithdrawing(false);
    }
  };

  const { companyName, quotations } = data;
  const visibleQuotes = quotations.filter((quote) => (
    activeFilter === "All" || quote.status === activeFilter
  ));

  return (
    <div className="supplier-quotations-layout">
      <SupplierSidebar />
      <main className="supplier-quotations-main">
        <header className="supplier-quotations-header">
          <h1>My quotations</h1>
          <div className="supplier-quotations-account">
            <Link
              to="/supplier/company-profile"
              className="supplier-quotations-company-pill"
              aria-label="Company profile"
            >
              <span className="supplier-quotations-company-initials" aria-hidden="true">{companyName?.[0]?.toUpperCase() || "S"}</span>
              <span>{companyName || "Supplier"}</span>
            </Link>
            <SupplierUserMenu />
          </div>
        </header>

        <div className="supplier-quotations-filters" role="group" aria-label="Filter quotations">
          {FILTERS.map((filter) => (
            <button
              type="button"
              key={filter}
              className={`supplier-quotations-filter${activeFilter === filter ? " active" : ""}`}
              aria-pressed={activeFilter === filter}
              onClick={() => setActiveFilter(filter)}
            >
              {filter}
            </button>
          ))}
        </div>

        {loading && <p role="status">Loading quotations…</p>}
        {loadError && (
          <div role="alert">
            <p>{loadError}</p>
            <button type="button" className="supplier-quotation-view" onClick={reload}>Retry</button>
          </div>
        )}

        <section className="supplier-quotations-card" aria-labelledby="supplier-quotations-title">
          <h2 id="supplier-quotations-title">Quotations I have sent</h2>
          <div className="supplier-quotations-table-wrap">
            <table className="supplier-quotations-table">
              <thead>
                <tr>
                  <th scope="col">Quote</th>
                  <th scope="col">Product</th>
                  <th scope="col">Unit price</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Delivery</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="supplier-quotations-visually-hidden">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleQuotes.map((quote) => (
                  <tr key={quote.key}>
                    <td>{quote.id}</td>
                    <td>{quote.product}</td>
                    <td>{quote.unitPrice}</td>
                    <td>{quote.quantity}</td>
                    <td>{quote.delivery}</td>
                    <td>
                      <span className={`supplier-quotation-status ${quote.status.toLowerCase()}`}>
                        {quote.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="supplier-quotation-view"
                        onClick={() => openQuote(quote)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && !loadError && visibleQuotes.length === 0 && (
                  <tr>
                    <td colSpan="7" className="supplier-quotations-empty">
                      {quotations.length === 0 ? "You have not sent any quotations yet." : "No quotations match this filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {selectedQuote && (
        <div className="supplier-quotations-modal-backdrop">
          <section className="supplier-quotations-modal" role="dialog" aria-modal="true" aria-labelledby="supplier-quote-view-title">
            <header>
              <h2 id="supplier-quote-view-title">Quotation details</h2>
              <button type="button" aria-label="Close" onClick={() => setSelectedQuote(null)}>×</button>
            </header>
            <dl>
              <div><dt>Quote</dt><dd>{selectedQuote.id}</dd></div>
              <div><dt>Product</dt><dd>{selectedQuote.product}</dd></div>
              <div><dt>Unit price</dt><dd>{selectedQuote.unitPrice}</dd></div>
              <div><dt>Quantity</dt><dd>{selectedQuote.quantity}</dd></div>
              <div><dt>Minimum order</dt><dd>{selectedQuote.minimumOrder}</dd></div>
              <div><dt>Total</dt><dd>{selectedQuote.total}</dd></div>
              <div><dt>Delivery</dt><dd>{selectedQuote.delivery}</dd></div>
              <div><dt>Submitted on</dt><dd>{selectedQuote.submittedOn}</dd></div>
              <div><dt>Notes</dt><dd>{selectedQuote.notes}</dd></div>
              <div><dt>Status</dt><dd>{selectedQuote.status}</dd></div>
            </dl>
            {actionError && <p role="alert" style={{ color: "#b00020" }}>{actionError}</p>}
            {selectedQuote.status === "Submitted" && (
              confirming ? (
                <>
                  <p>Withdraw this quotation? You cannot quote on this request again.</p>
                  <button type="button" className="supplier-quotations-close-button" disabled={withdrawing} onClick={withdrawQuote}>
                    {withdrawing ? "Withdrawing..." : "Yes, withdraw"}
                  </button>
                </>
              ) : (
                <button type="button" className="supplier-quotation-view" onClick={() => setConfirming(true)}>
                  Withdraw quotation
                </button>
              )
            )}
            <button type="button" className="supplier-quotations-close-button" onClick={() => setSelectedQuote(null)}>
              Close
            </button>
          </section>
        </div>
      )}
    </div>
  );
};

export default SupplierQuotations;