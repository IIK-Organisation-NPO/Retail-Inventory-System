// src/pages/Store Owner/StoreOwner_MovementHistory.jsx
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_MovementHistory.css";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_PeriodPopup from "../../components/Store Owner/StoreOwner_PeriodPopup";
import useActiveStore from "../../hooks/useActiveStore";
import exportToExcel from "../../utils/exportToExcel";

const PAGE_SIZE = 8;

const DATE_RANGES = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "all", label: "All time" },
];

const MOVEMENT_TYPES = ["Sale", "Stock in", "Stock out", "Adjustment"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");

// "2026-11-24" (local date)
const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Default range for the custom date picker: the last 7 days, ending today
const defaultCustomRange = () => {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 6);
  return { from: toISODate(from), to: toISODate(to) };
};

const formatDateRangeLabel = (from, to) => {
  const formatDate = (date) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(year, month - 1, day));
  };
  return `${formatDate(from)} - ${formatDate(to)}`;
};

// "13 Nov, 16:42"
const formatDateTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// "13 Nov 2026, 16:42" (includes the year for the exported file)
const formatDateTimeWithYear = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// "+24" / "−2" / "0"
const formatChange = (change) => {
  if (change > 0) return `+${change}`;
  if (change < 0) return `−${Math.abs(change)}`;
  return "0";
};

const typeClassName = (type) => `mh-type mh-type-${type.toLowerCase().replace(/\s+/g, "-")}`;

// Makes sure every row has safe values: numbers are numbers, nothing is null
const normalizeMovements = (rows) =>
  rows.map((m) => ({
    id: m.id,
    date: m.date,
    product: m.product || "Unknown product",
    type: m.type || "Unknown",
    change: Number(m.change) || 0,
    onHandAfter: Number(m.onHandAfter) || 0,
    by: m.by || "Unknown",
    details: m.details || "",
  }));

// Fetches the history. It never sets state, it only returns data.
const loadMovements = async (storeId, token) => {
  const response = await fetch(`http://localhost:5000/api/inventory/history?storeId=${storeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || "Failed to load history");
  return normalizeMovements(data);
};

// Export the given movements to an .xlsx file
const exportMovements = (rows) =>
  exportToExcel({
    fileBaseName: "movement-history",
    sheetName: "Movement history",
    columns: [
      { header: "Date and time", key: "date", width: 20 },
      { header: "Product", key: "product", width: 24 },
      { header: "Type", key: "type", width: 14 },
      { header: "Change", key: "change", width: 10, numFmt: "+0;-0;0" },
      { header: "On hand after", key: "onHandAfter", width: 14 },
      { header: "By", key: "by", width: 20 },
      { header: "Details", key: "details", width: 26 },
    ],
    rows: rows.map((m) => ({ ...m, date: formatDateTimeWithYear(m.date) })),
  });

const StoreOwner_MovementHistory = () => {
  const token = localStorage.getItem("token");

  // The store ID is checked against the signed-in user's real stores
  const { storeId, loading: storeLoading, hasNoStores, error: storeError } = useActiveStore();

  const [movements, setMovements] = useState([]);
  const [error, setError] = useState("");
  // The store the data on screen belongs to. Loading is true until it matches storeId.
  const [loadedFor, setLoadedFor] = useState(null);

  const location = useLocation();
  const [dateRange, setDateRange] = useState("7");
  const [customRange, setCustomRange] = useState(null);
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [product, setProduct] = useState("all");
  const [type, setType] = useState("all");
  const [person, setPerson] = useState("all");
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);

  const dataLoading = Boolean(token) && Boolean(storeId) && loadedFor !== storeId;

  // --- 1. FETCH DATA ONCE THE STORE IS VERIFIED ---
  // State is only set inside the .then callbacks.
  useEffect(() => {
    if (!token || !storeId) return undefined;
    let cancelled = false;

    loadMovements(storeId, token)
      .then((rows) => {
        if (cancelled) return;
        setMovements(rows);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadedFor(storeId);
      });

    return () => {
      cancelled = true;
    };
  }, [storeId, token]);

  // --- 2. DERIVE FILTER OPTIONS ---
  const PRODUCTS = useMemo(
    () => [...new Set(movements.map((m) => m.product))].sort((a, b) => a.localeCompare(b)),
    [movements]
  );

  const PEOPLE = useMemo(
    () => [...new Set(movements.map((m) => m.by))].sort((a, b) => a.localeCompare(b)),
    [movements]
  );

  // --- 3. APPLY FILTERS ---
  const filtered = useMemo(() => {
    let cutoff = null;
    let customStart = null;
    let customEnd = null;
    const today = new Date();

    if (dateRange === "today") {
      cutoff = new Date(today);
      cutoff.setHours(0, 0, 0, 0);
    } else if (dateRange === "custom" && customRange) {
      customStart = new Date(`${customRange.from}T00:00:00`);
      customEnd = new Date(`${customRange.to}T23:59:59`);
    } else if (dateRange !== "all") {
      cutoff = new Date(today.getTime() - Number(dateRange) * 24 * 60 * 60 * 1000);
    }

    return movements
      .filter((m) => {
        const movementDate = new Date(m.date);

        // Date filter
        if (cutoff && movementDate < cutoff) return false;
        if (customStart && (movementDate < customStart || movementDate > customEnd)) return false;

        // Dropdown filters
        if (product !== "all" && m.product !== product) return false;
        if (type !== "all" && m.type !== type) return false;
        if (person !== "all" && m.by !== person) return false;

        return true;
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [movements, dateRange, customRange, product, type, person]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  const handleFilter = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await exportMovements(filtered);
    } catch (err) {
      console.error("Export failed:", err);
      alert("Sorry, the export failed. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  // --- 4. STATES BEFORE THE PAGE CAN SHOW DATA ---
  const blockedMessage = !token
    ? "Please sign in again."
    : storeError
    ? storeError
    : hasNoStores || !storeId
    ? "You don't have a store yet."
    : "";

  if (storeLoading || dataLoading || blockedMessage) {
    return (
      <div className="so-layout">
        <StoreOwnerSidebar />
        <main
          className="so-main"
          style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}
        >
          <p>{storeLoading || dataLoading ? "Loading movement history..." : blockedMessage}</p>
        </main>
      </div>
    );
  }

  return (
    <div className="so-layout">
      {/* =========================================
          SIDEBAR
          ========================================= */}
      <StoreOwnerSidebar />

      <main className="so-main">
        <header className="so-header">
          <h1 className="so-page-title">Movement history</h1>

          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher />

            <button
              type="button"
              className="so-btn so-btn-outline"
              onClick={handleExport}
              disabled={isExporting || filtered.length === 0}
            >
              {isExporting ? "Exporting…" : "Export"}
            </button>

            <StoreOwner_UserMenu />
          </div>
        </header>

        {/* Back link */}
        <Link
          to={
            location.state?.returnTo === "/store-owner/reports?tab=Inventory"
              ? location.state.returnTo
              : "/store-owner/inventory"
          }
          className="mh-back-link"
        >
          ← Back to Inventory
        </Link>

        {error && (
          <div
            style={{
              color: "red",
              backgroundColor: "#ffebee",
              padding: "10px",
              borderRadius: "5px",
              marginBottom: "15px",
            }}
            role="alert"
          >
            {error}
          </div>
        )}

        {/* Filters */}
        <div className="mh-filters">
          <div className="period-dropdown">
            <button
              type="button"
              className="mh-select mh-period-trigger"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={() => setIsPeriodOpen((open) => !open)}
              aria-label="Date range"
              aria-haspopup="dialog"
              aria-expanded={isPeriodOpen}
            >
              {dateRange === "custom" && customRange
                ? formatDateRangeLabel(customRange.from, customRange.to)
                : DATE_RANGES.find((range) => range.value === dateRange)?.label ||
                  (dateRange === "today" ? "Today" : "Custom range")}
            </button>
            {isPeriodOpen && (
              <StoreOwner_PeriodPopup
                value={dateRange}
                includeAllTime
                customRange={customRange}
                defaultRange={defaultCustomRange()}
                onClose={() => setIsPeriodOpen(false)}
                onApply={({ value, from, to }) => {
                  setDateRange(value);
                  setCustomRange(value === "custom" ? { from, to } : null);
                  setPage(1);
                  setIsPeriodOpen(false);
                }}
              />
            )}
          </div>

          <select className="mh-select" value={product} onChange={handleFilter(setProduct)} aria-label="Product">
            <option value="all">All products</option>
            {PRODUCTS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <select className="mh-select" value={type} onChange={handleFilter(setType)} aria-label="Movement type">
            <option value="all">All types</option>
            {MOVEMENT_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select className="mh-select" value={person} onChange={handleFilter(setPerson)} aria-label="Person">
            <option value="all">All people</option>
            {PEOPLE.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        {/* Movements table */}
        <section className="so-card mh-card">
          <div className="so-card-header">
            <h2 className="so-card-title">Every stock movement, newest first</h2>
          </div>

          <div className="so-table-wrapper">
            <table className="so-table mh-table">
              <thead>
                <tr>
                  <th>Date and time</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Change</th>
                  <th>On hand after</th>
                  <th>By</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="mh-empty" style={{ textAlign: "center", padding: "20px" }}>
                      No movements match these filters.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((m) => (
                    <tr key={m.id}>
                      <td>{formatDateTime(m.date)}</td>
                      <td>{m.product}</td>
                      <td>
                        <span className={typeClassName(m.type)}>{m.type}</span>
                      </td>
                      <td className="mh-change" style={{ color: m.change > 0 ? "green" : "inherit" }}>
                        {formatChange(m.change)}
                      </td>
                      <td>{m.onHandAfter}</td>
                      <td>{m.by}</td>
                      <td>{m.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="mh-pagination">
            <p className="mh-pagination-info">
              {filtered.length === 0
                ? "Showing 0 movements"
                : `Showing ${startIndex + 1} to ${startIndex + pageRows.length} of ${filtered.length} movements`}
            </p>

            <div className="mh-pagination-buttons">
              <button
                type="button"
                className="so-btn so-btn-outline"
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage === 1}
              >
                Previous
              </button>
              <button
                type="button"
                className="so-btn so-btn-primary"
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage === totalPages}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default StoreOwner_MovementHistory;