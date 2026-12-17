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
import useActiveStore from "../../hooks/useActiveStore";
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

  // The active store is checked against the user's real stores before anything loads
  const {
    storeId,
    loading: storeLoading,
    hasNoStores,
    error: storeError,
  } = useActiveStore();
  const token = localStorage.getItem("token");
  const userName =
    localStorage.getItem("userName") || (isStaff ? "Staff Member" : "Store Owner");
  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(hasToken);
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

  const [storeName, setStoreName] = useState(
    () => localStorage.getItem("activeStoreName") || localStorage.getItem("storeName") || ""
  );

  // Plain URL — the backend now sends Cache-Control: no-store for the logo,
  // so the browser always re-fetches the current image. No timestamp needed,
  // which keeps this value pure and stable across renders.
  const storeLogoUrl = useMemo(
    () => (storeId ? `http://localhost:5000/api/stores/${storeId}/logo` : ""),
    [storeId]
  );

  // --- 1. LOAD REAL SALES FROM DB ---
  const fetchSales = useCallback(async () => {
    if (!storeId) return;
    try {
      const res = await fetch(
        `http://localhost:5000/api/sales/history?storeId=${storeId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load sales");

      setSales(
        data.map((s) => {
          const items = (s.items || []).map((it) => ({
            productId: it.productId,
            product: it.name,
            qty: it.quantity,
            price: Number(it.price ?? it.UnitPrice ?? 0),
          }));

          const total = Number(s.total) || 0;
          const amountPaid = Number(s.amountPaid ?? s.AmountPaid ?? total);
          const payment = String(s.payment || "Cash");

          let cashPaid = 0;
          let cardPaid = 0;
          if (payment === "Card") {
            cardPaid = total;
          } else if (payment === "Cash + Card") {
            const cashAmount = Number(s.cashAmount ?? s.CashAmount ?? 0);
            const cardAmount = Number(s.cardAmount ?? s.CardAmount ?? 0);
            if (cashAmount || cardAmount) {
              cashPaid = cashAmount;
              cardPaid = cardAmount;
            } else {
              cashPaid = total;
            }
          } else {
            cashPaid = total;
          }

          return {
            id: String(s.id),
            date: s.date,
            time: s.time,
            payment,
            total,
            amountPaid,
            cashPaid,
            cardPaid,
            cashReceived: cashPaid,
            change: payment === "Cash" ? Math.max(amountPaid - total, 0) : 0,
            cashier: s.cashier || "",
            items,
            itemsText: s.itemsText || "",
          };
        })
      );
      setGlobalError("");
    } catch (err) {
      console.error("Load sales error:", err);
      setGlobalError(err.message || "Failed to load sales.");
    }
  }, [storeId, token]);

  // --- 2. LOAD REAL STORE NAME (from the dashboard endpoint) ---
  const fetchStoreInfo = useCallback(async () => {
    if (!storeId) return;
    try {
      const res = await fetch(
        `http://localhost:5000/api/owner/dashboard?storeId=${storeId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return;

      const realName =
        data?.dashboardData?.storeName || data?.profile?.storeName || "";
      if (realName) {
        setStoreName(realName);
        localStorage.setItem("activeStoreName", realName);
      }
    } catch {
      // Non-fatal: fall back to whatever was saved in localStorage.
    }
  }, [storeId, token]);

  // Waits for a verified store ID. State is only set after the data arrives.
  useEffect(() => {
    if (!hasToken || storeLoading || !storeId) return undefined;

    let cancelled = false;

    (async () => {
      await Promise.all([fetchSales(), fetchStoreInfo()]);
      if (!cancelled) setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [hasToken, storeLoading, storeId, fetchSales, fetchStoreInfo]);

  // --- 3. FILTERS ---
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

  // --- 4. EXPORT ---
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

  // --- 5. OPEN REAL RECEIPT ---
  const openReceipt = (sale) => {
    const recordedAt = new Date(`${sale.date}T${sale.time || "00:00"}:00`);

    setSelectedSale({
      saleId: sale.id,
      storeId,
      storeName: storeName || "",
      storeLogoUrl,
      items: sale.items,
      total: sale.total,
      payment: sale.payment,
      cashPaid: sale.cashPaid,
      cardPaid: sale.cardPaid,
      cashReceived: sale.cashReceived,
      change: sale.change,
      cashier: sale.cashier,
      recordedAt,
    });
  };

  // Worked out while rendering, so no state has to be set inside an effect.
  // With no verified store there is nothing to load, so the page is not "loading".
  const pageLoading = storeLoading || (Boolean(storeId) && loading);

  if (!hasToken) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (pageLoading) return <div style={{ padding: "50px" }}>Loading sales...</div>;

  if (!storeId) {
    return (
      <div className="so-layout">
        {isStaff ? <Staff_Sidebar alertCount={3} /> : <StoreOwnerSidebar />}
        <main className="so-main sales-history-page">
          <div
            role="status"
            style={{ backgroundColor: "#eff6ff", color: "#1e3a8a", padding: "10px", borderRadius: "5px" }}
          >
            {hasNoStores
              ? isStaff
                ? "You are not assigned to an approved store yet."
                : "You don't have a store yet. Register a store to see sales."
              : storeError || "Could not load your store."}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="so-layout">
      {isStaff ? <Staff_Sidebar alertCount={3} /> : <StoreOwnerSidebar />}

      <main className="so-main sales-history-page">
        <header className="so-header">
          <h1 className="so-page-title">{isStaff ? "My sales history" : "Sales history"}</h1>
          <div className="so-header-actions">
            <span className="sales-history-sync">Live</span>
            <StoreOwner_StoreSwitcher />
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
            <option>Cash + Card</option>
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