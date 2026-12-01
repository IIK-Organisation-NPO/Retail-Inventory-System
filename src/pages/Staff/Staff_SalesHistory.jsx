// src/pages/Staff/Staff_SalesHistory.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import Staff_PeriodPopup from "../../components/Staff/Staff_PeriodPopup";
import formatRand from "../../utils/formatRand";
import { getPresetRange, periodButtonLabel } from "../../utils/salesPeriod";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";
import "../../Style/Staff/Staff_Sidebar.css";

const Staff_SalesHistory = () => {
  const navigate = useNavigate();
  const userName = localStorage.getItem("userName") || "Staff Member";
  const token = localStorage.getItem("token");
  const storeId = localStorage.getItem("activeStoreId") || 1;

  // Real data state
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [saleQuery, setSaleQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState("All methods");
  const [period, setPeriod] = useState(() => ({
    type: "today",
    ...getPresetRange("today", new Date().toISOString().split("T")[0]),
  }));
  const [showPeriodPopup, setShowPeriodPopup] = useState(false);

  // Receipt popup
  const [selectedSale, setSelectedSale] = useState(null);

  // --- 1. FETCH REAL SALES FROM BACKEND ---
  const fetchSales = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError("");
      const response = await fetch(
        `http://localhost:5000/api/sales/history?storeId=${storeId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to load sales");

      setSales(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [storeId, token]);

  useEffect(() => {
    if (!token) {
      navigate("/login/store-owner-staff");
      return;
    }
    fetchSales();
  }, [fetchSales, token, navigate]);

  // --- 2. APPLY FILTERS ---
  const transactions = useMemo(() => {
    return sales.filter((sale) => {
      const matchesSale = sale.id
        .toString()
        .toLowerCase()
        .includes(saleQuery.trim().toLowerCase());

      // Backend returns date as "YYYY-MM-DD" already
      const matchesPeriod =
        sale.date >= period.from && sale.date <= period.to;

      const matchesMethod =
        methodFilter === "All methods" || sale.payment === methodFilter;

      return matchesSale && matchesPeriod && matchesMethod;
    });
  }, [sales, saleQuery, period, methodFilter]);

  const totalSales = transactions.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0
  );
  const averageSale = transactions.length ? totalSales / transactions.length : 0;

  // --- 3. CSV EXPORT ---
  const handleExport = () => {
    const header = ["Date", "Time", "Sale ID", "Payment", "Items", "Total"];
    const rows = transactions.map((sale) => [
      sale.date,
      sale.time,
      sale.id,
      sale.payment,
      sale.itemsText || "",
      Number(sale.total).toFixed(2),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `staff-sales-history-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // --- 4. OPEN RECEIPT WITH REAL DATA ---
  const openReceipt = (sale) => {
    setSelectedSale({
      saleId: sale.id,
      total: Number(sale.total),
      payment: sale.payment,
      // Backend only stores AmountPaid and PaymentMethod (no split).
      // For Cash, AmountPaid covers the total; change = AmountPaid - total.
      cashPaid: sale.payment === "Cash" ? Number(sale.amountPaid || sale.total) : 0,
      cardPaid: sale.payment === "Card" ? Number(sale.amountPaid || sale.total) : 0,
      cashReceived: Number(sale.amountPaid) || Number(sale.total),
      change:
        sale.payment === "Cash"
          ? Math.max(Number(sale.amountPaid) - Number(sale.total), 0)
          : 0,
      cashier: sale.cashier,
      storeId: sale.storeId,
      recordedAt: new Date(`${sale.date}T${sale.time}:00`),
      items: sale.items || [],  // real items array from backend
    });
  };

  // --- 5. LOADING / EMPTY STATES ---
  if (loading) {
    return (
      <div className="so-layout">
        <Staff_Sidebar />
        <main className="so-main" style={{ padding: "50px" }}>
          <p>Loading your sales history...</p>
        </main>
      </div>
    );
  }

  return (
    <div className="so-layout">
      <Staff_Sidebar alertCount={0} />

      <main className="so-main sales-history-page">
        <header className="so-header">
          <h1 className="so-page-title">My sales history</h1>
          <div className="so-header-actions">
            <span className="sales-history-sync">Synced just now</span>
            <StoreOwner_StoreSwitcher readOnly />
            <StoreOwner_UserMenu
              name={userName}
              role="Staff"
              accountPath="/staff/account"
              accountLabel="My account"
              showSettings={false}
            />
          </div>
        </header>

        {error && (
          <div
            style={{
              color: "red",
              backgroundColor: "#ffebee",
              padding: "10px",
              borderRadius: "5px",
              marginBottom: "15px",
            }}
          >
            <strong>Error:</strong> {error}
          </div>
        )}

        <div className="sales-history-filters">
          <input
            type="search"
            aria-label="Search by sale ID"
            placeholder="search by sale ID"
            value={saleQuery}
            onChange={(e) => setSaleQuery(e.target.value)}
          />
          <button
            type="button"
            className="sales-history-period-button"
            aria-haspopup="dialog"
            onClick={() => setShowPeriodPopup(true)}
          >
            {periodButtonLabel(period)}
            <svg width="8" height="5" viewBox="0 0 10 6" aria-hidden="true">
              <path
                d="M1 1l4 4 4-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <select
            aria-label="Filter by payment method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            <option>All methods</option>
            <option>Cash</option>
            <option>Card</option>
          </select>
        </div>

        <section className="sales-history-stats">
          <div className="so-stat-card">
            <p className="so-stat-label">Sales in period</p>
            <p className="so-stat-value">{formatRand(totalSales)}</p>
          </div>
          <div className="so-stat-card">
            <p className="so-stat-label">Transactions</p>
            <p className="so-stat-value">{transactions.length}</p>
          </div>
          <div className="so-stat-card">
            <p className="so-stat-label">Average sale</p>
            <p className="so-stat-value">{formatRand(averageSale)}</p>
          </div>
        </section>

        <section className="sales-history-card">
          <div className="sales-history-card-header">
            <h2>My transactions</h2>
            <button
              type="button"
              className="sales-history-export"
              onClick={handleExport}
              disabled={transactions.length === 0}
            >
              Export
            </button>
          </div>

          <div className="sales-history-table-wrap">
            <table className="sales-history-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Sale ID</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="sales-history-empty">
                      No matching transactions.
                    </td>
                  </tr>
                ) : (
                  transactions.map((sale) => (
                    <tr key={sale.id}>
                      <td>{sale.date}</td>
                      <td>{sale.time}</td>
                      <td>
                        <button
                          type="button"
                          className="sales-history-sale-link"
                          onClick={() => openReceipt(sale)}
                        >
                          {sale.id}
                        </button>
                      </td>
                      <td>{sale.itemsText || "—"}</td>
                      <td>{sale.payment}</td>
                      <td>{formatRand(Number(sale.total))}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {transactions.length > 0 && (
            <p className="sales-history-footer">
              Showing {transactions.length} transaction{transactions.length === 1 ? "" : "s"}. Select a Sale ID to see its receipt.
            </p>
          )}
        </section>
      </main>

      {selectedSale && (
        <SaleReceiptPopup
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
          onUpdateSale={() => {
            setSelectedSale(null);
            navigate("/store-owner/sales-history");
          }}
        />
      )}

      {showPeriodPopup && (
        <Staff_PeriodPopup
          value={period}
          today={new Date().toISOString().split("T")[0]}
          onApply={setPeriod}
          onClose={() => setShowPeriodPopup(false)}
        />
      )}
    </div>
  );
};

export default Staff_SalesHistory;