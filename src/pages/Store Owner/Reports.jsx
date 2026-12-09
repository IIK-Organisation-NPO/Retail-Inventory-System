import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell } from "recharts";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_PeriodPopup from "../../components/Store Owner/StoreOwner_PeriodPopup";
import StoreOwner_ExportReportPopup from "../../components/Store Owner/StoreOwner_ExportReportPopup";
import "../../Style/Store Owner/Reports.css";
import exportToExcel from "../../utils/exportToExcel";

const API = "http://localhost:5000/api";

const pad = (n) => String(n).padStart(2, "0");

// "2026-12-02" (local date)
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

const REPORT_TABS = ["Sales", "Inventory", "Procurement"];

// Safe starting values, so the page never crashes while data is loading or missing
const EMPTY_SALES_REPORT = {
  summary: { totalSales: 0, totalTransactions: 0, averageSale: 0 },
  chartData: [],
  payments: [],
  topProducts: [],
};

const EMPTY_INVENTORY_REPORT = {
  summary: { inventoryValue: 0, totalProducts: 0, lowStock: 0, outOfStock: 0 },
  lowStockItems: [],
};

const EMPTY_PROCUREMENT_REPORT = {
  summary: { openRequests: 0, quotesReceived: 0, topQuotedProduct: null },
  focus: null,
  products: [],
  quotes: [],
  performance: [],
  trends: [],
};

const formatRandPrice = (value) =>
  value === null || value === undefined
    ? "—"
    : `R ${Number(value).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "2026-11-20" -> "20 Nov"
const formatShortDate = (value) => {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(
    new Date(year, month - 1, day)
  );
};

// "2026-11" -> "Nov 2026"
const formatMonth = (value) => {
  const [year, month] = String(value).split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(
    new Date(year, month - 1, 1)
  );
};

// Turns the chosen period into the query string the backend understands
const buildPeriodQuery = (period) => {
  const params = new URLSearchParams({ period: period.value });
  if (period.value === "custom" && period.customRange) {
    params.set("from", period.customRange.from);
    params.set("to", period.customRange.to);
  }
  return params.toString();
};

const Reports = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab = REPORT_TABS.includes(requestedTab) ? requestedTab : "Sales";
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [period, setPeriod] = useState({ value: "7", label: "Last 7 days" });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [salesReport, setSalesReport] = useState(EMPTY_SALES_REPORT);
  const [inventoryReport, setInventoryReport] = useState(EMPTY_INVENTORY_REPORT);
  const [procurementReport, setProcurementReport] = useState(EMPTY_PROCUREMENT_REPORT);

  const storeId = localStorage.getItem("activeStoreId") || 1;
  const token = localStorage.getItem("token");

  // Changes only when the period really changes, so the data is fetched again then
  const periodQuery = buildPeriodQuery(period);

  const selectReportTab = (tab) => {
    const nextSearchParams = new URLSearchParams(searchParams);
    if (tab === "Sales") nextSearchParams.delete("tab");
    else nextSearchParams.set("tab", tab);
    setSearchParams(nextSearchParams, { replace: true });
  };

  // --- 1. FETCH REAL DATA FROM BACKEND ---
  // All setState calls happen inside async callbacks, never synchronously
  // in the effect body.
  useEffect(() => {
    let cancelled = false;

    // No token / no store → nothing to fetch. Defer the setState a microtask
    // so it is not synchronous with the effect body.
    if (!token || !storeId) {
      Promise.resolve().then(() => {
        if (!cancelled) setLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    const headers = { Authorization: `Bearer ${token}` };

    // One report: returns its data, or throws an error with a readable message
    const getReport = async (name, label) => {
      const res = await fetch(`${API}/reports/${name}?storeId=${storeId}&${periodQuery}`, { headers });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(`${label} API Error ${res.status}: ${errData.message || res.statusText}`);
      }
      return res.json();
    };

    const fetchReports = async () => {
      // Each report loads on its own, so one failing report does not blank the others
      const [sales, inventory, procurement] = await Promise.allSettled([
        getReport("sales", "Sales"),
        getReport("inventory", "Inventory"),
        getReport("procurement", "Procurement"),
      ]);

      if (cancelled) return;

      // Merge with the safe defaults so a missing field never crashes the page
      if (sales.status === "fulfilled") {
        setSalesReport({
          ...EMPTY_SALES_REPORT,
          ...sales.value,
          summary: { ...EMPTY_SALES_REPORT.summary, ...(sales.value.summary || {}) },
        });
      }
      if (inventory.status === "fulfilled") {
        setInventoryReport({
          ...EMPTY_INVENTORY_REPORT,
          ...inventory.value,
          summary: { ...EMPTY_INVENTORY_REPORT.summary, ...(inventory.value.summary || {}) },
        });
      }
      if (procurement.status === "fulfilled") {
        setProcurementReport({
          ...EMPTY_PROCUREMENT_REPORT,
          ...procurement.value,
          summary: { ...EMPTY_PROCUREMENT_REPORT.summary, ...(procurement.value.summary || {}) },
          products: procurement.value.products || [],
          quotes: procurement.value.quotes || [],
          performance: procurement.value.performance || [],
          trends: procurement.value.trends || [],
        });
      }

      const failed = [sales, inventory, procurement].find((result) => result.status === "rejected");
      if (failed) {
        console.error("Failed to load reports:", failed.reason?.message);
        setLoadError(failed.reason?.message || "Failed to load reports.");
      } else {
        setLoadError("");
      }
      setLoading(false);
    };

    fetchReports();

    return () => {
      cancelled = true;
    };
  }, [storeId, token, periodQuery]);

  // --- 2. MEMOIZED CALCULATIONS (Improves Rendering Performance) ---
  const totalPayments = useMemo(() => {
    return salesReport.payments.reduce((sum, p) => sum + Number(p.amount), 0);
  }, [salesReport.payments]);

  const bestDay = useMemo(() => {
    return salesReport.chartData.length > 0
      ? salesReport.chartData.reduce((prev, current) => (Number(prev.amount) > Number(current.amount) ? prev : current))
      : { day: "N/A", amount: 0 };
  }, [salesReport.chartData]);

  // Numbers used by the Inventory tab
  const invSummary = inventoryReport.summary;
  const inStockCount = Math.max(Number(invSummary.totalProducts) - Number(invSummary.lowStock), 0);
  const percentOfProducts = (count) =>
    Number(invSummary.totalProducts) > 0 ? (count / Number(invSummary.totalProducts)) * 100 : 0;

  // Numbers used by the Procurement tab
  const procSummary = procurementReport.summary;
  const procFocus = procurementReport.focus;
  const deliveredSuppliers = procurementReport.performance.filter((row) => row.delivered > 0);
  const largestCombined = Math.max(1, ...procurementReport.products.map((p) => Number(p.combinedUnits)));
  const largestTrend = Math.max(1, ...procurementReport.trends.map((t) => Number(t.units)));

  // --- 3. EXPORT LOGIC ---
  const handleReportExport = async ({ fileType }) => {
    if (fileType === "pdf") {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF();
      const left = 14;
      let y = 20;

      pdf.setFontSize(18);
      pdf.text(`${activeTab} report`, left, y);
      y += 9;
      pdf.setFontSize(10);
      pdf.setTextColor(95, 99, 104);
      pdf.text(`Period: ${period.label}`, left, y);
      y += 10;

      pdf.setTextColor(17, 17, 17);
      pdf.setFontSize(12);
      pdf.text("Summary", left, y);
      y += 7;
      pdf.setFontSize(10);

      // No initial value — every branch assigns it
      let summaryRows;
      if (activeTab === "Inventory") {
        summaryRows = [
          ["Inventory value", `R${Number(invSummary.inventoryValue).toLocaleString()}`],
          ["Products", String(invSummary.totalProducts)],
          ["Low stock", String(invSummary.lowStock)],
          ["Out of stock", String(invSummary.outOfStock)],
        ];
      } else if (activeTab === "Procurement") {
        summaryRows = [
          ["Open requests", String(procSummary.openRequests)],
          ["Quotes received", String(procSummary.quotesReceived)],
        ];
      } else {
        summaryRows = [
          ["Sales", `R${Number(salesReport.summary.totalSales).toLocaleString()}`],
          ["Transactions", String(salesReport.summary.totalTransactions)],
          ["Average sale", `R${Number(salesReport.summary.averageSale).toFixed(2)}`],
          ["Best day", `${bestDay.day} - R${bestDay.amount}`],
        ];
      }

      summaryRows.forEach(([label, value]) => {
        pdf.text(`${label}: ${value}`, left, y);
        y += 6;
      });

      // The procurement PDF also lists every product
      if (activeTab === "Procurement" && procurementReport.products.length > 0) {
        y += 6;
        pdf.setFontSize(12);
        pdf.text("Combined demand by product", left, y);
        y += 7;
        pdf.setFontSize(10);
        procurementReport.products.forEach((product) => {
          if (y > 275) {
            pdf.addPage();
            y = 20;
          }
          pdf.text(
            `${product.name}: you ${product.yourUnits}, combined ${product.combinedUnits}, quotes ${product.quotes} (${product.status})`,
            left,
            y
          );
          y += 6;
        });
      }

      pdf.save(`${activeTab.toLowerCase()}-report-${new Date().toISOString().slice(0, 10)}.pdf`);
      return;
    }

    // Excel Export
    await exportToExcel({
      fileBaseName: `${activeTab.toLowerCase()}-report`,
      sheetName: `${activeTab} report`,
      columns: [
        { header: "Section", key: "section", width: 20 },
        { header: "Item", key: "item", width: 28 },
        { header: "Value", key: "value", width: 18 },
        { header: "Details", key: "details", width: 36 },
      ],
      rows:
        activeTab === "Inventory"
          ? [
              { section: "Summary", item: "Inventory value", value: `R${Number(invSummary.inventoryValue).toLocaleString()}`, details: "At cost price" },
              { section: "Summary", item: "Products", value: invSummary.totalProducts, details: "In this store" },
              { section: "Summary", item: "Low stock", value: invSummary.lowStock, details: "Below reorder level" },
              ...inventoryReport.lowStockItems.map((product) => ({
                section: "Lowest stock",
                item: product.name,
                value: product.quantity,
                details: "Needs reorder",
              })),
            ]
          : activeTab === "Procurement"
          ? [
              { section: "Summary", item: "Open requests", value: procSummary.openRequests, details: period.label },
              {
                section: "Summary",
                item: "Quotes received",
                value: procSummary.quotesReceived,
                details: procSummary.topQuotedProduct ? `On ${procSummary.topQuotedProduct}` : "No quotes yet",
              },
              ...procurementReport.products.map((product) => ({
                section: "Combined demand",
                item: product.name,
                value: product.combinedUnits,
                details: `You requested ${product.yourUnits}; ${product.quotes} quote(s); ${product.status}`,
              })),
              ...procurementReport.quotes.map((quote) => ({
                section: "Supplier quotes",
                item: quote.supplier,
                value: formatRandPrice(quote.unitPrice),
                details: `Delivery ${formatShortDate(quote.deliveryDate)}`,
              })),
            ]
          : [
              { section: "Summary", item: "Sales", value: `R${Number(salesReport.summary.totalSales).toLocaleString()}`, details: period.label },
              { section: "Summary", item: "Transactions", value: salesReport.summary.totalTransactions, details: "" },
              { section: "Summary", item: "Average sale", value: `R${Number(salesReport.summary.averageSale).toFixed(2)}`, details: "Sales divided by transactions" },
              ...salesReport.chartData.map((entry) => ({
                section: "Sales per day",
                item: entry.day,
                value: entry.amount,
                details: "",
              })),
              ...salesReport.topProducts.map((product) => ({
                section: "Top products",
                item: product.name,
                value: product.units,
                details: "Units sold",
              })),
            ],
    });
  };

  if (loading) return <div style={{ padding: "50px" }}>Loading reports...</div>;

  return (
    <div className="app-layout">
      <StoreOwnerSidebar />

      <main className="main-content">
        {/* Page Header */}
        <header className="page-header">
          <div>
            <h1 className="page-title">Reports</h1>
          </div>

          <div className="header-actions">
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu />
          </div>
        </header>

        {loadError && (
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
            {loadError}
          </div>
        )}

        {/* Tabs and Filter Row */}
        <div className="reports-toolbar">
          <div className="reports-tabs">
            {REPORT_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                className={`report-tab-btn ${activeTab === tab ? "active" : ""}`}
                onClick={() => selectReportTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="reports-actions">
            <div className="period-dropdown">
              <button
                type="button"
                className="filter-select date-select period-trigger"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={() => setIsPeriodOpen((open) => !open)}
                aria-haspopup="dialog"
                aria-expanded={isPeriodOpen}
              >
                {period.label}
              </button>
              {isPeriodOpen && (
                <StoreOwner_PeriodPopup
                  value={period.value}
                  onClose={() => setIsPeriodOpen(false)}
                  customRange={period.customRange}
                  defaultRange={defaultCustomRange()}
                  onApply={({ value, from, to }) => {
                    const labels = {
                      today: "Today",
                      "7": "Last 7 days",
                      "30": "Last 30 days",
                      custom: "Custom range",
                    };
                    setPeriod({
                      value,
                      label: value === "custom" ? formatDateRangeLabel(from, to) : labels[value],
                      customRange: value === "custom" ? { from, to } : null,
                    });
                    setIsPeriodOpen(false);
                  }}
                />
              )}
            </div>
            <div className="export-report-dropdown">
              <button
                type="button"
                className="btn-outline export-btn"
                onClick={() => setIsExportOpen((open) => !open)}
                aria-haspopup="dialog"
                aria-expanded={isExportOpen}
              >
                Export
              </button>
              {isExportOpen && (
                <StoreOwner_ExportReportPopup
                  reportName={activeTab}
                  periodLabel={period.label}
                  onClose={() => setIsExportOpen(false)}
                  onDownload={handleReportExport}
                />
              )}
            </div>
          </div>
        </div>

        {/* --- INVENTORY TAB --- */}
        {activeTab === "Inventory" && (
          <section className="inventory-report">
            <div className="report-stats-grid inventory-report-stats">
              <div className="stat-card">
                <span className="stat-label">Inventory value</span>
                <h3 className="stat-value">
                  R{Number(invSummary.inventoryValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </h3>
                <span className="stat-sub">At cost price</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Products</span>
                <h3 className="stat-value">{invSummary.totalProducts}</h3>
                <span className="stat-sub">In this store</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Low stock</span>
                <h3 className="stat-value inventory-danger">{invSummary.lowStock}</h3>
                <span className="stat-sub">Below reorder level</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Out of stock</span>
                <h3 className="stat-value">{invSummary.outOfStock}</h3>
                <span className="stat-sub">
                  {Number(invSummary.outOfStock) === 0 ? "Nothing at zero" : "At zero stock"}
                </span>
              </div>
            </div>

            <div className="inventory-report-middle">
              <section className="card inventory-status-card">
                <h2 className="inventory-card-title">Stock status</h2>
                <div
                  className="inventory-status-bar"
                  role="img"
                  aria-label={`${inStockCount} in stock, ${invSummary.lowStock} low, ${invSummary.outOfStock} out`}
                >
                  <span
                    className="inventory-status-in-stock"
                    style={{ width: `${percentOfProducts(inStockCount)}%` }}
                  />
                  <span
                    className="inventory-status-low"
                    style={{ width: `${percentOfProducts(Number(invSummary.lowStock))}%` }}
                  />
                </div>
                <div className="inventory-status-legend">
                  <div className="inventory-status-item">
                    <span><i className="inventory-status-dot in-stock" />In stock</span>
                    <strong>{inStockCount} products</strong>
                  </div>
                  <div className="inventory-status-item">
                    <span><i className="inventory-status-dot low-stock" />Low</span>
                    <strong>{invSummary.lowStock} products</strong>
                  </div>
                  <div className="inventory-status-item">
                    <span><i className="inventory-status-dot out-stock" />Out of stock</span>
                    <strong>{invSummary.outOfStock} products</strong>
                  </div>
                </div>
              </section>

              <section className="card inventory-insights-card">
                <h2 className="inventory-card-title">What the numbers say</h2>
                <p>
                  {invSummary.lowStock} of {invSummary.totalProducts} products are below their reorder level.
                </p>
                <p>
                  Your stock is worth R
                  {Number(invSummary.inventoryValue).toLocaleString(undefined, { maximumFractionDigits: 0 })} at cost.
                </p>
                <Link
                  to="/store-owner/inventory/movement-history"
                  state={{ returnTo: "/store-owner/reports?tab=Inventory" }}
                >
                  See every stock movement
                </Link>
              </section>
            </div>

            <section className="card inventory-low-stock-card">
              <h2 className="inventory-card-title">Lowest stock</h2>
              <div className="inventory-low-stock-list">
                {inventoryReport.lowStockItems.length > 0 ? (
                  inventoryReport.lowStockItems.map((product) => (
                    <div className="inventory-low-stock-item" key={product.name}>
                      <div className="inventory-low-stock-heading">
                        <span>{product.name}</span>
                        <strong>{product.quantity}</strong>
                      </div>
                      <div className="inventory-low-stock-track" role="img">
                        <span style={{ width: `${Math.min((product.quantity / 15) * 100, 100)}%` }} />
                      </div>
                    </div>
                  ))
                ) : (
                  <p>All products are healthy!</p>
                )}
              </div>
            </section>
          </section>
        )}

        {/* --- PROCUREMENT TAB --- */}
        {activeTab === "Procurement" && (
          <section className="procurement-report">
            <div className="proc-stats-grid">
              <div className="stat-card">
                <span className="stat-label">Open requests</span>
                <h3 className="stat-value">{procSummary.openRequests}</h3>
                <span className="stat-sub">Waiting for orders</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Quotes received</span>
                <h3 className="stat-value">{procSummary.quotesReceived}</h3>
                <span className="stat-sub">
                  {procSummary.topQuotedProduct ? `On ${procSummary.topQuotedProduct}` : "No quotes yet"}
                </span>
              </div>
              <div className="stat-card">
                <span className="stat-label">
                  {procFocus ? `${procFocus.name}, combined` : "Combined demand"}
                </span>
                <h3 className="stat-value">{procFocus ? procFocus.combinedUnits : 0}</h3>
                <span className="stat-sub">
                  {procFocus
                    ? `${procFocus.storeUnits.join(" + ")} from ${procFocus.storeCount} ${
                        procFocus.storeCount === 1 ? "store" : "stores"
                      }`
                    : "No requests yet"}
                </span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Your share</span>
                <h3 className="stat-value">{procFocus ? `${procFocus.share}%` : "—"}</h3>
                <span className="stat-sub">
                  {procFocus ? `${procFocus.yourUnits} of ${procFocus.combinedUnits}` : "No requests yet"}
                </span>
              </div>
            </div>

            <div className="proc-main-grid">
              <section className="card procurement-demand-card">
                <h2 className="procurement-card-title">Combined demand by product</h2>
                {procurementReport.products.length > 0 ? (
                  <>
                    <div className="proc-demand-list">
                      {procurementReport.products.map((product) => {
                        const total = Number(product.combinedUnits);
                        const mine = Number(product.yourUnits);
                        return (
                          <div className="proc-demand-item" key={product.name}>
                            <div className="proc-demand-heading">
                              <span>{product.name}</span>
                              <strong>{total} combined</strong>
                            </div>
                            <div
                              className="proc-demand-track"
                              role="img"
                              aria-label={`${product.name}: you ${mine}, other stores ${Math.max(total - mine, 0)}`}
                            >
                              <span
                                className="proc-demand-total"
                                style={{ width: `${(total / largestCombined) * 100}%` }}
                              >
                                <span
                                  className="proc-demand-mine"
                                  style={{ width: `${total > 0 ? (mine / total) * 100 : 0}%` }}
                                />
                              </span>
                            </div>
                            <span className="proc-demand-note">Your request: {mine}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="proc-demand-legend">
                      <span><i className="proc-dot mine" />Your request</span>
                      <span><i className="proc-dot others" />Other stores</span>
                    </div>
                  </>
                ) : (
                  <p className="proc-empty">No procurement requests in this period.</p>
                )}
              </section>

              <section className="card procurement-quotes-card">
                <h2 className="procurement-card-title">Supplier quotes</h2>
                {procurementReport.quotes.length > 0 ? (
                  <div className="proc-table-wrap">
                    <table className="proc-table">
                      <thead>
                        <tr>
                          <th>Supplier</th>
                          <th>Unit price</th>
                          <th>Delivery</th>
                        </tr>
                      </thead>
                      <tbody>
                        {procurementReport.quotes.map((quote, index) => (
                          <tr key={`${quote.supplier}-${index}`}>
                            <td>{quote.supplier}</td>
                            <td>{formatRandPrice(quote.unitPrice)}</td>
                            <td>{formatShortDate(quote.deliveryDate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="proc-empty">No supplier quotes in this period.</p>
                )}
              </section>
            </div>

            <div className="proc-main-grid">
              <section className="card procurement-performance-card">
                <h2 className="procurement-card-title">Supplier performance</h2>
                {deliveredSuppliers.length > 0 ? (
                  <div className="proc-table-wrap">
                    <table className="proc-table">
                      <thead>
                        <tr>
                          <th>Supplier</th>
                          <th>Orders</th>
                          <th>Delivered</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deliveredSuppliers.map((row) => (
                          <tr key={row.supplier}>
                            <td>{row.supplier}</td>
                            <td>{row.orders}</td>
                            <td>{row.delivered}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="proc-empty">This report fills in after your first delivery.</p>
                )}
              </section>

              <section className="card procurement-trends-card">
                <h2 className="procurement-card-title">Purchase trends</h2>
                {procurementReport.trends.length > 0 ? (
                  <div className="proc-trend-list">
                    {procurementReport.trends.map((trend) => (
                      <div className="proc-trend-item" key={trend.month}>
                        <span className="proc-trend-month">{formatMonth(trend.month)}</span>
                        <span className="proc-trend-track">
                          <span style={{ width: `${(Number(trend.units) / largestTrend) * 100}%` }} />
                        </span>
                        <strong>{trend.units}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="proc-empty">Trends appear after a few orders.</p>
                )}
              </section>
            </div>
          </section>
        )}

        {/* --- SALES TAB --- */}
        {activeTab === "Sales" && (
          <>
            <div className="report-stats-grid">
              <div className="stat-card">
                <span className="stat-label">Sales</span>
                <h3 className="stat-value">
                  R{Number(salesReport.summary.totalSales).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </h3>
                <span className="stat-sub">Live data</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Transactions</span>
                <h3 className="stat-value">{salesReport.summary.totalTransactions}</h3>
              </div>
              <div className="stat-card">
                <span className="stat-label">Average sale</span>
                <h3 className="stat-value">R{Number(salesReport.summary.averageSale).toFixed(2)}</h3>
                <span className="stat-sub">Sales divided by transactions</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Best day</span>
                <h3 className="stat-value">{bestDay.day}</h3>
                <span className="stat-sub">R{Number(bestDay.amount).toLocaleString()}</span>
              </div>
            </div>

            <div className="reports-row-2-col">
              <div className="card chart-card">
                <h3 className="card-title">Sales per day</h3>
                <div className="chart-container">
                  {salesReport.chartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={salesReport.chartData} margin={{ top: 30, right: 0, left: 0, bottom: 0 }}>
                        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#6b7280", fontSize: 12 }} dy={10} />
                        <YAxis hide />
                        <Bar dataKey="amount" radius={[4, 4, 0, 0]} barSize={60}>
                          {salesReport.chartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={index === salesReport.chartData.length - 1 ? "#000" : "#d1d5db"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "#666" }}>
                      No sales data yet.
                    </div>
                  )}
                </div>
              </div>

              <div className="card payment-card">
                <h3 className="card-title">Payment methods</h3>
                <div className="payment-legend" style={{ marginTop: "20px" }}>
                  {salesReport.payments.length > 0 ? (
                    salesReport.payments.map((p, i) => {
                      const percent = totalPayments > 0 ? (p.amount / totalPayments) * 100 : 0;
                      return (
                        <div className="legend-item" key={i} style={{ marginBottom: "15px" }}>
                          <div className="legend-label">
                            <span className={`legend-dot dot-${String(p.method).toLowerCase()}`}></span> {p.method}
                          </div>
                          <div className="legend-value">
                            R{Number(p.amount).toLocaleString()} ({percent.toFixed(1)}%)
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p>No payment data.</p>
                  )}
                </div>
              </div>
            </div>

            <div className="reports-row-2-col">
              <div className="card top-products-card">
                <h3 className="card-title">Top products, units sold</h3>
                <div className="products-bar-list">
                  {salesReport.topProducts.length > 0 ? (
                    salesReport.topProducts.map((product, index) => (
                      <div key={index} className="product-bar-item" style={{ marginBottom: "15px" }}>
                        <div className="product-bar-header" style={{ display: "flex", justifyContent: "space-between" }}>
                          <span className="product-name">{product.name}</span>
                          <span className="product-units">{product.units}</span>
                        </div>
                        <div className="product-bar-bg" style={{ backgroundColor: "#eee", height: "8px", borderRadius: "4px", marginTop: "5px" }}>
                          <div
                            className="product-bar-fill"
                            style={{
                              width: `${(product.units / salesReport.topProducts[0].units) * 100}%`,
                              backgroundColor: "#000",
                              height: "100%",
                              borderRadius: "4px",
                            }}
                          ></div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p>No products sold yet.</p>
                  )}
                </div>
              </div>

              <div className="card insights-card">
                <h3 className="card-title">What the numbers say</h3>
                <div className="insights-list">
                  <p className="insight-text">
                    {salesReport.topProducts.length > 0
                      ? `${salesReport.topProducts[0].name} is your best seller: ${salesReport.topProducts[0].units} sold.`
                      : "Start selling to see insights."}
                  </p>
                  <p className="insight-text">
                    Your average sale is R{Number(salesReport.summary.averageSale).toFixed(2)}.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default Reports;