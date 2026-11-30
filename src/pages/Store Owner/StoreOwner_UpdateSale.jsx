// src/pages/Store Owner/StoreOwner_UpdateSale.jsx
import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useParams, Navigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import formatRand from "../../utils/formatRand";
import "../../Style/Staff/StaffSell.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const formatSaleDate = (isoDate, time) => {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-");
  const month = MONTHS[Number(m) - 1] ?? m;
  return `${Number(d)} ${month} ${y}${time ? ` at ${time}` : ""}`;
};

const StoreOwner_UpdateSale = () => {
  const navigate = useNavigate();
  const { saleId } = useParams();

  const storeId = localStorage.getItem("activeStoreId") || 1;
  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Store Owner";
  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // --- FETCH THE REAL SALE BY :id ---
  const fetchSale = useCallback(async () => {
    try {
      const res = await fetch(
        `http://localhost:5000/api/sales/history?storeId=${storeId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load sale");

      // Backend row: { id, date, time, payment, total, cashier, items, itemsText }
      // items is [{ productId, name, quantity }] (no per-item price — see note below)
      const found = data.find((s) => String(s.id) === String(saleId));
      if (!found) throw new Error(`Sale ${saleId} not found in this store`);

      setSale({
        id: found.id,
        date: found.date,
        time: found.time,
        payment: found.payment,
        total: Number(found.total),
        cashier: found.cashier || "",
        items: (found.items || []).map((it) => ({
          productId: it.productId,
          product: it.name,
          qty: it.quantity,
          price: it.price ?? 0, // 0 if backend hasn't been extended (see note)
        })),
        itemsText: found.itemsText || "",
      });
    } catch (err) {
      console.error("Load sale error:", err);
      setError(err.message || "Failed to load sale.");
    }
  }, [storeId, token, saleId]);

  useEffect(() => {
    if (!hasToken) return;
    let cancelled = false;
    (async () => {
      await fetchSale();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, fetchSale]);

  if (!hasToken) return <Navigate to="/login/store-owner-staff" replace />;
  if (loading) return <div style={{ padding: 50 }}>Loading sale...</div>;

  if (error) {
    return (
      <div className="staff-sell-layout">
        <StoreOwnerSidebar notificationCount={3} />
        <main className="staff-sell-main update-sale-main">
          <header className="staff-sell-header">
            <h1>Update sale</h1>
            <div className="staff-sell-header-actions">
              <StoreOwner_StoreSwitcher readOnly />
              <StoreOwner_UserMenu
                name={userName}
                role="Store owner"
                accountPath="/store-owner/profile"
                accountLabel="My account"
              />
            </div>
          </header>
          <div style={{ color: "red", backgroundColor: "#ffebee", padding: 15, borderRadius: 5, marginBottom: 15 }}>
            {error}
          </div>
          <Link className="update-sale-back" to="/store-owner/sales-history">
            ← Back to sales history
          </Link>
        </main>
      </div>
    );
  }

  if (!sale) return null;

  return (
    <div className="staff-sell-layout">
      <StoreOwnerSidebar notificationCount={3} />

      <main className="staff-sell-main update-sale-main">
        <header className="staff-sell-header">
          <h1>Sale #{sale.id}</h1>
          <div className="staff-sell-header-actions">
            <span className="staff-sell-sync">Live</span>
            <StoreOwner_StoreSwitcher readOnly />
            <StoreOwner_UserMenu
              name={userName}
              role="Store owner"
              accountPath="/store-owner/profile"
              accountLabel="My account"
            />
          </div>
        </header>

        <Link className="update-sale-back" to="/store-owner/sales-history">
          ← Back to sales history
        </Link>

        <div className="update-sale-notice">
          Sale #{sale.id} — {formatSaleDate(sale.date, sale.time)} — recorded by{" "}
          <strong>{sale.cashier || "Unknown"}</strong>.
        </div>

        <div className="staff-sell-grid">
          <section className="staff-sell-card staff-sell-products">
            <div className="staff-sell-card-heading">
              <h2>Sale items</h2>
              <span>{sale.items.reduce((sum, it) => sum + it.qty, 0)} items</span>
            </div>

            <div className="staff-sell-table-wrap">
              <table className="staff-sell-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Quantity</th>
                    <th>Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {sale.items.length === 0 ? (
                    <tr>
                      <td colSpan="3" style={{ textAlign: "center" }}>
                        No items recorded for this sale.
                      </td>
                    </tr>
                  ) : (
                    sale.items.map((item) => (
                      <tr key={item.productId}>
                        <td><strong>{item.product}</strong></td>
                        <td>{item.qty}</td>
                        <td>
                          {item.price > 0
                            ? formatRand(item.price * item.qty)
                            : <span style={{ color: "#999" }}>—</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="staff-sell-card staff-sell-current update-sale-payment">
            <h2>Summary</h2>

            <div className="update-sale-new-total">
              <span>Total</span>
              <strong>{formatRand(sale.total)}</strong>
            </div>

            <div className="sale-updated-row">
              <span>Payment method</span>
              <strong>{sale.payment}</strong>
            </div>
            <div className="sale-updated-row">
              <span>Cashier</span>
              <strong>{sale.cashier || "—"}</strong>
            </div>
            <div className="sale-updated-row">
              <span>Recorded</span>
              <strong>{formatSaleDate(sale.date, sale.time)}</strong>
            </div>

            <p className="update-sale-note">
              Editing a completed sale is not supported by the backend yet. To correct
              this sale, refund it and record a new sale, or ask for the update endpoint to
              be added.
            </p>

            <button
              type="button"
              className="staff-sell-button staff-sell-clear"
              onClick={() => navigate("/store-owner/sales-history")}
            >
              Back to sales history
            </button>
          </section>
        </div>
      </main>
    </div>
  );
};

export default StoreOwner_UpdateSale;