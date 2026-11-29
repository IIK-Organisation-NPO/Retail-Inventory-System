// src/pages/suppliers/SupplierQuotations.jsx
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import "../../Style/components/Supplier/SupplierQuotations.css";

// Match these to the exact ENUM/Status values in your Database
const FILTERS = ["All", "Pending", "Accepted", "Rejected"];

const SupplierQuotations = () => {
  const [activeFilter, setActiveFilter] = useState("All");
  const [selectedQuote, setSelectedQuote] = useState(null);
  
  // State for real data
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // --- 1. FETCH REAL DATA FROM BACKEND ---
  useEffect(() => {
    const fetchQuotations = async () => {
      try {
        const token = localStorage.getItem("token");
        
        const response = await fetch("http://localhost:5000/api/supplier/quotations", {
          headers: { Authorization: `Bearer ${token}` }
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load quotations.");
        }

        setQuotations(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchQuotations();
  }, []);

  // --- 2. FILTER DATA ---
  const visibleQuotes = quotations.filter((quote) => {
    if (activeFilter === "All") return true;
    // Case-insensitive match just in case
    return quote.status.toLowerCase() === activeFilter.toLowerCase();
  });

  return (
    <div className="supplier-quotations-layout">
      <SupplierSidebar showActivityBadges />
      <main className="supplier-quotations-main">
        <header className="supplier-quotations-header">
          <h1>My quotations</h1>
          <div className="supplier-quotations-account">
            <Link
              to="/supplier/company-profile"
              className="supplier-quotations-company-pill"
              aria-label="Company profile"
            >
              <span className="supplier-quotations-company-initials" aria-hidden="true">
                {localStorage.getItem("companyName")?.[0] || "S"}
              </span>
              <span>{localStorage.getItem("companyName") || "Supplier"}</span>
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

        <section className="supplier-quotations-card" aria-labelledby="supplier-quotations-title">
          <h2 id="supplier-quotations-title">Quotations I have sent</h2>
          
          {/* Loading & Error States */}
          {loading && <p style={{ padding: "20px", color: "#666" }}>Loading your quotations...</p>}
          {error && <p style={{ padding: "20px", color: "red" }}>{error}</p>}

          {!loading && !error && (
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
                    <tr key={quote.id}>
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
                          onClick={() => setSelectedQuote(quote)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                  {visibleQuotes.length === 0 && (
                    <tr>
                      <td colSpan="7" className="supplier-quotations-empty">
                        {quotations.length === 0 
                          ? "You haven't submitted any quotations yet." 
                          : "No quotations match this filter."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* MODAL */}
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
              <div><dt>Delivery</dt><dd>{selectedQuote.delivery}</dd></div>
              <div><dt>Status</dt><dd>{selectedQuote.status}</dd></div>
            </dl>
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