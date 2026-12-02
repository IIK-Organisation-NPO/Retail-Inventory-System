import { useMemo, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import Staff_PeriodPopup from "../../components/Staff/Staff_PeriodPopup";
import formatRand from "../../utils/formatRand";
import { getPresetRange, periodButtonLabel } from "../../utils/salesPeriod";
import StaffSaleRecordedPopup from "../../components/Staff/StaffSaleRecordedPopup";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";

const TODAY = new Date().toISOString().split("T")[0];
const API = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");

const StoreOwner_SalesHistory = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  // Data State
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState(token ? "" : "Please log in again.");

  // UI State
  const [saleQuery, setSaleQuery] = useState("");
  const [staffIdQuery, setStaffIdQuery] = useState("");
  const [period, setPeriod] = useState(() => ({
    type: "today",
    ...getPresetRange("today", TODAY),
  }));
  const [showPeriodPopup, setShowPeriodPopup] = useState(false);
  const [methodFilter, setMethodFilter] = useState("All methods");
  const [selectedSale, setSelectedSale] = useState(null);

  const storeId = localStorage.getItem("activeStoreId") || 1;
  const userName = localStorage.getItem("userName") || "Store Owner";

  useEffect(() => {
    let cancelled = false;

    const fetchHistory = async () => {
      try {
        const response = await fetch(`${API}/sales/history?storeId=${encodeURIComponent(storeId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const contentType = response.headers.get("content-type") || "";
        const data = contentType.includes("json")
          ? await response.json().catch(() => null)
          : null;

        if (!response.ok) {
          throw new Error(data?.message || `Failed to load sales history (${response.status}).`);
        }
        if (!Array.isArray(data)) {
          throw new Error("The server returned an invalid sales history response.");
        }

        if (!cancelled) {
          setTransactions(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof TypeError
            ? "Could not connect to the server."
            : err instanceof Error
              ? err.message
              : "Failed to load sales history.";
          setError(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (token) {
      fetchHistory();
    }

    return () => {
      cancelled = true;
    };
  }, [storeId, token]);

  // Apply frontend filters (Search, Date Range, Payment Method)
  const filteredTransactions = useMemo(() => {
    const normalizedStaffIdQuery = staffIdQuery.trim().toLowerCase();

    return transactions.filter((sale) => {
      const matchesSale = sale.id.toString().toLowerCase().includes(saleQuery.trim().toLowerCase()) ||
                          (sale.itemsText && sale.itemsText.toLowerCase().includes(saleQuery.trim().toLowerCase()));
      const matchesStaffId = !normalizedStaffIdQuery ||
        String(sale.staffId ?? "").toLowerCase().includes(normalizedStaffIdQuery);

      const matchesPeriod = sale.date >= period.from && sale.date <= period.to;

      const matchesMethod = methodFilter === "All methods" || sale.payment === methodFilter;

      return matchesSale && matchesStaffId && matchesPeriod && matchesMethod;
    });
  }, [transactions, saleQuery, staffIdQuery, period, methodFilter]);

  const totalSales = filteredTransactions.reduce((sum, sale) => sum + Number(sale.total), 0);
  const averageSale = filteredTransactions.length ? totalSales / filteredTransactions.length : 0;

  const handleExport = () => {
    const header = ["Date", "Time", "Sale ID", "Staff ID", "Store ID", "Payment", "Total", "Items"];
    const rows = filteredTransactions.map((sale) => [
      sale.date,
      sale.time,
      sale.id,
      sale.staffId ?? "",
      sale.storeId ?? "",
      sale.payment,
      Number(sale.total).toFixed(2),
      sale.itemsText
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((value) => `"${value}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "owner-sales-history.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  // Build receipt view from DB data
  const openReceipt = (sale) => {
    // We parse the itemsText string back into an object for the popup
    // Format from backend: "Product Name ×2, Product 2 ×1"
    const items = sale.itemsText.split(", ").map((str, idx) => {
      const parts = str.split(" ×");
      return {
        productId: idx, // Mock ID for the popup render
        product: parts[0],
        qty: Number(parts[1]) || 1,
        price: Number(sale.total) / (Number(parts[1]) || 1), // Approximate price
      };
    });

    setSelectedSale({
      saleId: `SAL-${sale.id}`,
      dbSaleId: sale.id,
      storeId: sale.storeId || localStorage.getItem("activeStoreId") || "",
      storeName: sale.storeName,
      items: items,
      total: Number(sale.total),
      payment: sale.payment,
      cashPaid: sale.payment.includes("Cash") ? Number(sale.total) : 0,
      cardPaid: sale.payment.includes("Card") ? Number(sale.total) : 0,
      cashReceived: Number(sale.total),
      change: 0,
      recordedAt: new Date(`${sale.date}T${sale.time}`),
    });
  };

  if (loading) return <div style={{ padding: '50px' }}>Loading history...</div>;

  return (
    <div className="so-layout">
      <StoreOwnerSidebar />

      <main className="so-main sales-history-page">
        <header className="so-header">
          <h1 className="so-page-title">My sales history</h1>
          <div className="so-header-actions">
            <span className="sales-history-sync">Synced just now</span>
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu
              name={userName}
              role="Store Owner"
              accountPath="/store-owner/profile"
              accountLabel="My profile"
              showSettings
            />
          </div>
        </header>

        {error && (
          <div style={{ color: 'red', backgroundColor: '#ffebee', padding: '10px', borderRadius: '5px', marginBottom: '15px' }}>
            {error}
          </div>
        )}

        <div className="sales-history-filters">
          <input
            type="search"
            aria-label="Search by sale ID or item"
            placeholder="Search by sale ID or item..."
            value={saleQuery}
            onChange={(event) => setSaleQuery(event.target.value)}
          />
          <input
            type="search"
            aria-label="Search by staff ID"
            placeholder="Search by staff ID..."
            value={staffIdQuery}
            onChange={(event) => setStaffIdQuery(event.target.value)}
          />
          <button
            type="button"
            className="sales-history-period-button"
            aria-haspopup="dialog"
            onClick={() => setShowPeriodPopup(true)}
          >
            {periodButtonLabel(period)}
            <svg width="8" height="5" viewBox="0 0 10 6" aria-hidden="true">
              <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <select
            aria-label="Filter by payment method"
            value={methodFilter}
            onChange={(event) => setMethodFilter(event.target.value)}
          >
            <option>All methods</option>
            <option>Cash</option>
            <option>Card</option>
          </select>
        </div>

        <section className="sales-history-stats">
          <div className="so-stat-card">
            <p className="so-stat-label">Sales today</p>
            <p className="so-stat-value">{formatRand(totalSales)}</p>
          </div>
          <div className="so-stat-card">
            <p className="so-stat-label">Transactions</p>
            <p className="so-stat-value">{filteredTransactions.length}</p>
          </div>
          <div className="so-stat-card">
            <p className="so-stat-label">Average sale</p>
            <p className="so-stat-value">{formatRand(averageSale)}</p>
          </div>
        </section>

        <section className="sales-history-card">
          <div className="sales-history-card-header">
            <h2>My transactions</h2>
            <button type="button" className="sales-history-export" onClick={handleExport}>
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
                  <th>Staff ID</th>
                  <th>Store ID</th>
                  <th>Payment</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="sales-history-empty">No matching transactions.</td>
                  </tr>
                ) : (
                  filteredTransactions.slice(0, 10).map((sale) => (
                    <tr key={sale.id}>
                      <td>{sale.date}</td>
                      <td>{sale.time}</td>
                      <td>
                        <button
                          type="button"
                          className="sales-history-sale-link"
                          onClick={() => openReceipt(sale)}
                        >
                          SAL-{sale.id}
                        </button>
                      </td>
                      <td>{sale.staffId ?? "—"}</td>
                      <td>{sale.storeId ?? "—"}</td>
                      <td>{sale.payment}</td>
                      <td>{formatRand(sale.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {filteredTransactions.length > 0 && (
            <p className="sales-history-footer">
              Showing the latest 10 of {filteredTransactions.length} transactions. Select a Sale ID to see its receipt.
            </p>
          )}
        </section>
      </main>

      {selectedSale && (
        <StaffSaleRecordedPopup
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
          onNewSale={() => {
            setSelectedSale(null);
            navigate("/store-owner/sell");
          }}
          onUpdateSale={() => {
            const saleId = selectedSale.dbSaleId;
            setSelectedSale(null);
            navigate(`/store-owner/sales-history/${encodeURIComponent(saleId)}/update`);
          }}
        />
      )}
      {showPeriodPopup && (
        <Staff_PeriodPopup
          value={period}
          today={TODAY}
          onApply={setPeriod}
          onClose={() => setShowPeriodPopup(false)}
        />
      )}
    </div>
  );
};

export default StoreOwner_SalesHistory;