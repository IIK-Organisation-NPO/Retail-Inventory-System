import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import formatRand from "../../utils/formatRand";
import StaffSaleRecordedPopup from "../../components/Staff/StaffSaleRecordedPopup";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";

const TRANSACTIONS = [
  { id: "SAL-016", date: "13 Nov 2026", time: "16:42", staffId: "LN-001", storeId: "ST-001", payment: "Cash", total: 87.63 },
  { id: "SAL-013", date: "13 Nov 2026", time: "15:10", staffId: "BS-002", storeId: "ST-001", payment: "Card", total: 64.03 },
  { id: "SAL-009", date: "13 Nov 2026", time: "13:55", staffId: "LN-001", storeId: "ST-001", payment: "Cash", total: 64.35 },
  { id: "SAL-008", date: "13 Nov 2026", time: "11:20", staffId: "BS-002", storeId: "ST-001", payment: "Card", total: 60.00 },
  { id: "SAL-005", date: "13 Nov 2026", time: "09:05", staffId: "LN-001", storeId: "ST-001", payment: "Cash", total: 41.10 },
  { id: "SAL-001", date: "13 Nov 2026", time: "09:05", staffId: "LN-001", storeId: "ST-001", payment: "Cash", total: 41.10 },
];

for (let index = 17; index <= 47; index += 1) {
  TRANSACTIONS.push({
    id: `SAL-${String(index).padStart(3, "0")}`,
    date: "13 Nov 2026",
    time: `${String(8 + (index % 8)).padStart(2, "0")}:${index % 2 === 0 ? "30" : "15"}`,
    staffId: index % 2 === 0 ? "BS-002" : "LN-001",
    storeId: "ST-001",
    payment: index % 3 === 0 ? "Card" : "Cash",
    total: 47.88,
  });
}

TRANSACTIONS.find((sale) => sale.id === "SAL-017").total = 47.89;

const StoreOwner_SalesHistory = () => {
  const navigate = useNavigate();
  const [saleQuery, setSaleQuery] = useState("");
  const [storeFilter, setStoreFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("Today");
  const [methodFilter, setMethodFilter] = useState("All methods");
  const [selectedSale, setSelectedSale] = useState(null);

  const transactions = useMemo(
    () =>
      TRANSACTIONS.filter((sale) => {
        const matchesSale = sale.id.toLowerCase().includes(saleQuery.trim().toLowerCase());
        const matchesStore = storeFilter === "all" || sale.storeId === storeFilter;
        const matchesMethod =
          methodFilter === "All methods" || sale.payment === methodFilter;
        return matchesSale && matchesStore && matchesMethod;
      }),
    [saleQuery, storeFilter, methodFilter]
  );

  const totalSales = transactions.reduce((sum, sale) => sum + sale.total, 0);
  const averageSale = transactions.length ? totalSales / transactions.length : 0;

  const handleExport = () => {
    const header = ["Date", "Time", "Sale ID", "Staff ID", "Store ID", "Payment", "Total"];
    const rows = transactions.map((sale) => [
      sale.date,
      sale.time,
      sale.id,
      sale.staffId,
      sale.storeId,
      sale.payment,
      sale.total.toFixed(2),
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

  const openReceipt = (sale) => {
    setSelectedSale({
      saleId: sale.id,
      items: [
        { productId: 1, qty: 2, product: "Coca-Cola 500ml", price: 26.5 },
        ...(sale.total > 60
          ? [{ productId: 2, qty: 1, product: "Simba Chips Original", price: 14.63 }]
          : []),
      ],
      total: sale.total,
      payment: sale.payment,
      cashPaid: sale.payment === "Cash" ? sale.total : 0,
      cardPaid: sale.payment === "Card" ? sale.total : 0,
      cashReceived: sale.payment === "Cash" ? sale.total + 5 : 0,
      change: sale.payment === "Cash" ? 5 : 0,
      recordedAt: new Date(2026, 10, 13, Number(sale.time.slice(0, 2)), Number(sale.time.slice(3))),
    });
  };

  return (
    <div className="so-layout">
      <StoreOwnerSidebar notificationCount={3} />

      <main className="so-main sales-history-page">
        <header className="so-header">
          <h1 className="so-page-title">My sales history</h1>
          <div className="so-header-actions">
            <span className="sales-history-sync">Synced 2 min ago</span>
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu />
          </div>
        </header>

        <div className="sales-history-filters">
          <input
            type="search"
            aria-label="Search by sale ID"
            placeholder="search by sale ID"
            value={saleQuery}
            onChange={(event) => setSaleQuery(event.target.value)}
          />
          <select
            aria-label="Filter by store"
            value={storeFilter}
            onChange={(event) => setStoreFilter(event.target.value)}
          >
            <option value="all">All stores</option>
            <option value="ST-001">ST-001</option>
          </select>
          <select
            aria-label="Filter by period"
            value={periodFilter}
            onChange={(event) => setPeriodFilter(event.target.value)}
          >
            <option>Today</option>
            <option>Last 7 days</option>
            <option>Last 30 days</option>
          </select>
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
                  <th>Staff ID</th>
                  <th>Store ID</th>
                  <th>Payment</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="sales-history-empty">No matching transactions.</td>
                  </tr>
                ) : (
                  transactions.slice(0, 6).map((sale) => (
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
                      <td>{sale.staffId}</td>
                      <td>{sale.storeId}</td>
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
              Showing the latest 6 of {transactions.length} transactions today. Select a Sale ID to see its receipt.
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
            const saleId = selectedSale.saleId;
            setSelectedSale(null);
            navigate(`/store-owner/sales-history/${encodeURIComponent(saleId)}/update`);
          }}
        />
      )}
    </div>
  );
};

export default StoreOwner_SalesHistory;
