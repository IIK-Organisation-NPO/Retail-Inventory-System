// src/pages/Store Owner/StoreOwner_SalesHistory.jsx
import { useMemo, useState, useEffect, useCallback } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import Staff_PeriodPopup from "../../components/Staff/Staff_PeriodPopup";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import formatRand from "../../utils/formatRand";
import { getPresetRange, periodButtonLabel } from "../../utils/salesPeriod";
import { STORES, readSavedStoreId } from "../../data/stores";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";
import "../../Style/Staff/Staff_Sidebar.css";

const todayISO = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const StoreOwner_SalesHistory = ({ variant = "owner" }) => {
  const navigate = useNavigate();
  const isStaff = variant === "staff";

  const storeId = localStorage.getItem("activeStoreId") || 1;
  const token = localStorage.getItem("token");
  const userName =
    localStorage.getItem("userName") || (isStaff ? "Staff Member" : "Store Owner");
  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState("");
  const [saleQuery, setSaleQuery] = useState("");
  const [staffQuery, setStaffQuery] = useState("");
  const [period, setPeriod] = useState(() => ({
    type: "today",
    ...getPresetRange("today", todayISO()),
  }));
  const [showPeriodPopup, setShowPeriodPopup] = useState(false);
  const [methodFilter, setMethodFilter] = useState("All methods");
  const [selectedSale, setSelectedSale] = useState(null);
  const [selectedStore, setSelectedStore] = useState(() => {
    const savedStoreId = readSavedStoreId(STORES);
    return (
      STORES.find((store) => String(store.id) === String(savedStoreId)) || STORES[0] || null
    );
  });

  // --- 1. LOAD REAL SALES FROM DB ---
  const fetchSales = useCallback(async () => {
    try {
      const res = await fetch(
        `http://localhost:5000/api/sales/history?storeId=${storeId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load sales");

      // Backend row: { id, date, time, payment, total, cashier, items, itemsText }
      setSales(
        data.map((s) => ({
          id: String(s.id),
          date: s.date,
          time: s.time,
          payment: s.payment,
          total: Number(s.total),
          cashier: s.cashier || "",
          items: (s.items || []).map((it) => ({
            productId: it.productId,
            product: it.name,
            qty: it.quantity,
            // UnitPrice may be absent until the backend returns it
            price: Number(it.price ?? it.UnitPrice ?? 0),
          })),
          itemsText: s.itemsText || "",
        }))
      );
    } catch (err) {
      console.error("Load sales error:", err);
      setGlobalError(err.message || "Failed to load sales.");
    }
  }, [storeId, token]);

  useEffect(() => {
    if (!hasToken) return;
    let cancelled = false;
    (async () => {
      await fetchSales();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, fetchSales]);

  // --- 2. FILTERS ---
  const transactions = useMemo(() => {
    const q = saleQuery.trim().toLowerCase();
    const staffQ = staffQuery.trim().toLowerCase();
    return sales.filter((sale) => {
      const matchesSale = !q || sale.id.toLowerCase().includes(q);
      const matchesStaff = !staffQ || sale.cashier.toLowerCase().includes(staffQ);
      const matchesPeriod = sale.date >= period.from && sale.date <= period.to;
      const matchesMethod =
        methodFilter === "All methods" || sale.payment === methodFilter;
      const visibleToStaff = !isStaff || sale.cashier === userName;
      return matchesSale && matchesStaff && matchesPeriod && matchesMethod && visibleToStaff;
    });
  }, [sales, saleQuery, staffQuery, period, methodFilter, isStaff, userName]);

  const totalSales = transactions.reduce((sum, sale) => sum + sale.total, 0);
  const averageSale = transactions.length ? totalSales / transactions.length : 0;

  // --- 3. EXPORT ---
  const handleExport = () => {
    const header = ["Date", "Time", "Sale ID", "Cashier", "Payment", "Items", "Total"];
    const rows = transactions.map((sale) => [
      sale.date,
      sale.time,
      sale.id,
      sale.cashier,
      sale.payment,
      sale.itemsText,
      sale.total.toFixed(2),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = isStaff ? "my-sales-history.csv" : "owner-sales-history.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  // --- 4. OPEN REAL RECEIPT ---
  const openReceipt = (sale) => {
    const recordedAt = new Date(`${sale.date}T${sale.time || "00:00"}:00`);
    const hasCash = sale.payment === "Cash" || sale.payment.includes("Cash");
    const hasCard = sale.payment === "Card" || sale.payment.includes("Card");

    // We don't get the split between cash/card back from the history endpoint,
    // so attribute the whole total to whichever method was used (or cash if both).
    const cashPaid = hasCash ? sale.total : 0;
    const cardPaid = !hasCash && hasCard ? sale.total : 0;

    setSelectedSale({
      saleId: sale.id,
      items: sale.items,
      total: sale.total,
      payment: sale.payment,
      cashPaid,
      cardPaid,
      cashReceived: cashPaid, // no change stored in history; show exact tender
      change: 0,
      cashier: sale.cashier,
      storeName: selectedStore?.name ?? "",
      recordedAt,
    });
  };

  if (!hasToken) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (loading) return <div style={{ padding: "50px" }}>Loading sales...</div>;

  return (
    <div className="so-layout">
      {isStaff ? <Staff_Sidebar alertCount={3} /> : <StoreOwnerSidebar notificationCount={3} />}

      <main className="so-main sales-history-page">
        <header className="so-header">
          <h1 className="so-page-title">{isStaff ? "My sales history" : "Sales history"}</h1>
          <div className="so-header-actions">
            <span className="sales-history-sync">Live</span>
            <StoreOwner_StoreSwitcher onChange={setSelectedStore} />
            <StoreOwner_UserMenu
              name={userName}
              role={isStaff ? "Cashier" : "Store Owner"}
              accountPath={isStaff ? "/staff/account" : "/store-owner/profile"}
              accountLabel="My account"
              showSettings={!isStaff}
            />
          </div>
        </header>

        {globalError && (
          <div
            style={{
              color: "red",
              backgroundColor: "#ffebee",
              padding: "10px",
              borderRadius: "5px",
              marginBottom: "15px",
            }}
          >
            {globalError}
          </div>
        )}

        <div className="sales-history-filters">
          <input
            type="search"
            aria-label="Search by sale ID"
            placeholder="search by sale ID"
            value={saleQuery}
            onChange={(event) => setSaleQuery(event.target.value)}
          />
          <input
            type="search"
            aria-label="Search by cashier"
            placeholder="search by cashier"
            value={staffQuery}
            onChange={(event) => setStaffQuery(event.target.value)}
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
            onChange={(event) => setMethodFilter(event.target.value)}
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
            <h2>{isStaff ? "My transactions" : "Transactions"}</h2>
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
                  <th>Cashier</th>
                  <th>Payment</th>
                  <th>Items</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="sales-history-empty">
                      No matching transactions.
                    </td>
                  </tr>
                ) : (
                  transactions.slice(0, 50).map((sale) => (
                    <tr key={sale.id}>
                      <td>{sale.date}</td>
                      <td>{sale.time}</td>
                      <td>
                        <button
                          type="button"
                          className="sales-history-sale-link"
                          onClick={() => openReceipt(sale)}
                        >
                          #{sale.id}
                        </button>
                      </td>
                      <td>{sale.cashier}</td>
                      <td>{sale.payment}</td>
                      <td className="sales-history-items-cell">{sale.itemsText}</td>
                      <td>{formatRand(sale.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {transactions.length > 0 && (
            <p className="sales-history-footer">
              Showing {Math.min(transactions.length, 50)} of {transactions.length} transactions.
              Select a Sale ID to see its receipt.
            </p>
          )}
        </section>
      </main>

      {selectedSale && (
        <SaleReceiptPopup
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
          onNewSale={() => {
            setSelectedSale(null);
            navigate(isStaff ? "/staff/sell" : "/store-owner/sell");
          }}
          onUpdateSale={() => {
            const saleId = selectedSale.saleId;
            setSelectedSale(null);
            navigate(
              `${isStaff ? "/staff" : "/store-owner"}/sales-history/${encodeURIComponent(saleId)}/update`
            );
          }}
        />
      )}
      {showPeriodPopup && (
        <Staff_PeriodPopup
          value={period}
          today={todayISO()}
          onApply={setPeriod}
          onClose={() => setShowPeriodPopup(false)}
        />
      )}
    </div>
  );
};

export default StoreOwner_SalesHistory;