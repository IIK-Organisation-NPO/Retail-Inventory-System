// src/pages/Staff/Staff_SalesHistory.jsx
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import Staff_PeriodPopup from "../../components/Staff/Staff_PeriodPopup";
import formatRand from "../../utils/formatRand";
import { getPresetRange, periodButtonLabel } from "../../utils/salesPeriod";
import useOnlineStatus from "../../utils/useOnlineStatus";
import useActiveStore from "../../hooks/useActiveStore";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";
import "../../Style/Staff/Staff_Sidebar.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-12-14" -> "14 Dec 2026"
const prettyDate = (iso) => {
  const [year, month, day] = iso.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
};

// Today's date on this device, as "YYYY-MM-DD"
const todayISO = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

// Name shown in the user menu. Reads what the login saved in the browser;
// falls back to "Staff" so the menu never breaks.
const getStaffName = () => {
  try {
    const saved = JSON.parse(localStorage.getItem("user") || "null");
    if (saved) {
      const full = saved.name || [saved.Name, saved.Surname].filter(Boolean).join(" ");
      if (full) return full;
    }
  } catch {
    // ignore bad JSON and use the fallbacks below
  }
  return localStorage.getItem("userName") || "Staff";
};

const Staff_SalesHistory = () => {
  const navigate = useNavigate();
  const userName = getStaffName();
  const online = useOnlineStatus();
  const today = todayISO();
  const token = localStorage.getItem("token");
  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  // The active store is checked against the stores this staff member is assigned to
  const {
    storeId,
    loading: storeLoading,
    hasNoStores,
    error: storeError,
  } = useActiveStore();

  const [storeName, setStoreName] = useState("");
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saleQuery, setSaleQuery] = useState("");
  const [period, setPeriod] = useState(() => ({
    type: "today",
    ...getPresetRange("today", todayISO()),
  }));
  const [showPeriodPopup, setShowPeriodPopup] = useState(false);
  const [methodFilter, setMethodFilter] = useState("All methods");
  const [selectedSale, setSelectedSale] = useState(null);

  // Load the real sales from the database, and refresh every 30 seconds.
  // Waits for a verified store ID; state is only set after the data arrives.
  useEffect(() => {
    if (!hasToken || storeLoading || !storeId) return undefined;

    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(
          `http://localhost:5000/api/sales/history?storeId=${storeId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to load sales");
        if (cancelled) return;
        setSales(data);
        setLoadError("");
      } catch (err) {
        console.error("Load sales history error:", err);
        if (!cancelled) setLoadError("Could not load your sales. Check your connection.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    const timer = setInterval(load, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [hasToken, storeLoading, storeId, token, online]);

  // Store name for the receipt
  useEffect(() => {
    if (!hasToken || !storeId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("http://localhost:5000/api/stores/my-stores", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok || cancelled) return;
        const match = data.find((s) => String(s.StoreID) === String(storeId));
        if (match) setStoreName(match.StoreName);
      } catch (err) {
        console.error("Load store name error:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, storeId, token]);

  const transactions = useMemo(
    () =>
      sales.filter((sale) => {
        const search = saleQuery.trim().replace("#", "");
        const matchesSale = String(sale.id).includes(search);
        const matchesPeriod = sale.date >= period.from && sale.date <= period.to;
        const matchesMethod =
          methodFilter === "All methods" || sale.payment === methodFilter;
        return matchesSale && matchesPeriod && matchesMethod;
      }),
    [sales, saleQuery, period, methodFilter]
  );

  const totalSales = transactions.reduce((sum, sale) => sum + sale.total, 0);
  const averageSale = transactions.length ? totalSales / transactions.length : 0;

  const handleExport = () => {
    const header = ["Date", "Time", "Sale ID", "Payment", "Total"];
    const rows = transactions.map((sale) => [
      prettyDate(sale.date),
      sale.time,
      sale.id,
      sale.payment,
      sale.total.toFixed(2),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((value) => `"${value}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "staff-sales-history.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const openReceipt = (sale) => {
    const amountPaid = Number(sale.amountPaid ?? sale.total);
    setSelectedSale({
      saleId: sale.id,
      items: sale.items.map((item) => ({
        productId: item.productId,
        product: item.name,
        qty: item.quantity,
        price: item.price,
      })),
      total: sale.total,
      payment: sale.payment,
      cashPaid: sale.payment === "Cash" ? sale.total : 0,
      cardPaid: sale.payment === "Card" ? sale.total : 0,
      cashReceived: sale.payment === "Cash" ? amountPaid : 0,
      change: sale.payment === "Cash" ? Math.max(amountPaid - sale.total, 0) : 0,
      cashier: sale.cashier,
      storeName: storeName || "Store",
      storeId: Number(storeId),
      recordedAt: new Date(`${sale.date}T${sale.time}`),
    });
  };

  // Worked out while rendering, so no state has to be set inside an effect.
  // With no verified store there is nothing to load, so the page is not "loading".
  const pageLoading = storeLoading || (Boolean(storeId) && loading);

  if (!hasToken) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (!pageLoading && !storeId) {
    return (
      <div className="so-layout">
        <Staff_Sidebar alertCount={0} />
        <main className="so-main sales-history-page">
          <div
            role="status"
            style={{ backgroundColor: "#eff6ff", color: "#1e3a8a", padding: "10px", borderRadius: "5px" }}
          >
            {hasNoStores
              ? "You are not assigned to an approved store yet. Ask the store owner to add you."
              : storeError || "Could not load your store."}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="so-layout">
      <Staff_Sidebar alertCount={3} />

      <main className="so-main sales-history-page">
        <header className="so-header">
          <h1 className="so-page-title">My sales history</h1>
          <div className="so-header-actions">
            <span className="sales-history-sync">{online ? "Live" : "Offline"}</span>
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu
              name={userName}
              role="Cashier"
              accountPath="/staff/account"
              accountLabel="My account"
              showSettings={false}
            />
          </div>
        </header>

        {loadError && (
          <p role="alert" style={{ color: "red" }}>{loadError}</p>
        )}

        <div className="sales-history-filters">
          <input
            type="search"
            aria-label="Search by sale ID"
            placeholder="search by sale ID"
            value={saleQuery}
            onChange={(event) => setSaleQuery(event.target.value)}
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
            <p className="so-stat-label">{period.type === "today" ? "Sales today" : "Total sales"}</p>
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
                  <th>Payment</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="sales-history-empty">
                      {pageLoading ? "Loading..." : "No matching transactions."}
                    </td>
                  </tr>
                ) : (
                  transactions.slice(0, 6).map((sale) => (
                    <tr key={sale.id}>
                      <td>{prettyDate(sale.date)}</td>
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
                      <td>{sale.payment}</td>
                      <td>{formatRand(sale.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {transactions.length > 0 && (
            <p className="sales-history-footer">
              Showing the latest 6 of {transactions.length} transactions. Select a Sale ID to see its receipt.
            </p>
          )}
        </section>
      </main>

      {selectedSale && (
        <SaleReceiptPopup
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
          onUpdateSale={() => {
            const saleId = selectedSale.saleId;
            setSelectedSale(null);
            navigate(`/store-owner/sales-history/${encodeURIComponent(saleId)}/update`);
          }}
        />
      )}
      {showPeriodPopup && (
        <Staff_PeriodPopup
          value={period}
          today={today}
          onApply={setPeriod}
          onClose={() => setShowPeriodPopup(false)}
        />
      )}
    </div>
  );
};

export default Staff_SalesHistory;