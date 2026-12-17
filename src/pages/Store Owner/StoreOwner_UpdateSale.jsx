// src/pages/Store Owner/StoreOwner_UpdateSale.jsx
import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useParams, Navigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import useActiveStore from "../../hooks/useActiveStore";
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
  const confirm = useConfirmation();
  const navigate = useNavigate();
  const { saleId } = useParams();

  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Store Owner";
  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  // The store ID is checked against the signed-in user's real stores
  const { storeId, loading: storeLoading, hasNoStores, error: storeError } = useActiveStore();

  const [sale, setSale] = useState(null);
  const [cart, setCart] = useState([]);
  const [products, setProducts] = useState([]);
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState("Cash");
  const [received, setReceived] = useState("");
  const [reason, setReason] = useState("Customer changed the quantity");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [updatedSale, setUpdatedSale] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!storeId) return;
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [historyRes, productsRes] = await Promise.all([
        fetch(`http://localhost:5000/api/sales/history?storeId=${storeId}`, { headers }),
        fetch(`http://localhost:5000/api/products?storeId=${storeId}`, { headers }),
      ]);

      const historyData = await historyRes.json();
      const productsData = await productsRes.json();
      if (!historyRes.ok) throw new Error(historyData.message || "Failed to load sale");
      if (!productsRes.ok) throw new Error(productsData.message || "Failed to load products");

      const found = historyData.find((s) => String(s.id) === String(saleId));
      if (!found) throw new Error(`Sale ${saleId} not found in this store`);

      const mappedSale = {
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
          price: Number(it.price ?? 0),
        })),
      };
      setSale(mappedSale);

      const mappedProducts = productsData.map((p) => ({
        id: p.ProductID,
        product: p.Name,
        price: Number(p.SellingPrice) || 0,
        onHand: Number(p.OnHand) || 0,
        barcode: p.Barcode,
      }));
      setProducts(mappedProducts);

      setCart(
        mappedSale.items.map((it) => {
          const cat = mappedProducts.find((p) => p.id === it.productId);
          return {
            productId: it.productId,
            product: it.product,
            qty: it.qty,
            price: it.price || cat?.price || 0,
            onHand: cat?.onHand ?? 0,
          };
        })
      );
      setPayment(mappedSale.payment === "Card" ? "Card" : "Cash");
      setReceived(String(mappedSale.total));
    } catch (err) {
      setError(err.message);
    }
  }, [storeId, token, saleId]);

  // Loads once the store is verified
  useEffect(() => {
    if (!hasToken || !storeId) return undefined;
    let cancelled = false;
    (async () => {
      await fetchData();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, storeId, fetchData]);

  const total =
    Math.round(
      cart.reduce((sum, item) => sum + (item.price ?? 0) * item.qty, 0) * 100
    ) / 100;
  const change = Math.max(Math.round((Number(received) - total) * 100) / 100, 0);

  const visibleProducts = (() => {
    const search = query.trim().toLowerCase();
    if (!search) return [];
    return products
      .filter(
        (p) =>
          p.product.toLowerCase().includes(search) ||
          (p.barcode && p.barcode.includes(search))
      )
      .slice(0, 3);
  })();

  const quantityInCart = (productId) =>
    cart.find((item) => item.productId === productId)?.qty ?? 0;

  const changeQuantity = (productId, delta) => {
    setCart((current) =>
      current
        .map((item) =>
          item.productId === productId ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
    setError("");
  };

  const addProduct = (product) => {
    const already = quantityInCart(product.id);
    if (already >= product.onHand) {
      setError(`No more ${product.product} in stock.`);
      return;
    }
    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id);
      if (existing) {
        return current.map((item) =>
          item.productId === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...current,
        {
          productId: product.id,
          product: product.product,
          qty: 1,
          price: product.price,
          onHand: product.onHand,
        },
      ];
    });
    setQuery("");
    setError("");
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    setError("");

    if (!storeId) {
      setError("No store is selected. Please refresh the page.");
      return;
    }
    if (!cart.length) {
      setError("Add at least one product to the sale.");
      return;
    }
    if (!reason.trim()) {
      setError("Enter a reason for the update.");
      return;
    }

    // CHANGED: confirm before updating (from origin/kgotso).
    const confirmed = await confirm({
      variant: "primary",
      title: "Update sale?",
      question: `Are you sure you want to save the changes to sale #${saleId}?`,
      confirmLabel: "Update sale",
    });
    if (!confirmed) return;

    setSaving(true);
    try {
      const res = await fetch(`http://localhost:5000/api/sales/${saleId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          storeId: Number(storeId),
          paymentMethod: payment,
          amountPaid: Number(received),
          reason,
          items: cart.map((item) => ({
            productId: Number(item.productId),
            quantity: Number(item.qty),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to update sale");

      setUpdatedSale({
        saleId,
        items: cart.map((it) => ({
          productId: it.productId,
          product: it.product,
          qty: it.qty,
          price: it.price,
        })),
        total: Number(data.total ?? total),
        payment,
        change: Number(data.change ?? change),
        recordedAt: new Date(),
        originalTotal: Number(data.originalTotal ?? sale?.total ?? 0),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // CHANGED: confirm before leaving with unsaved changes (from origin/kgotso).
  const handleCancel = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Discard sale changes?",
      question: `Are you sure you want to leave without updating sale #${saleId}?`,
      confirmLabel: "Discard changes",
    });
    if (confirmed) navigate("/store-owner/sales-history");
  };

  // --- STATES BEFORE THE PAGE CAN SHOW DATA ---
  if (!hasToken) return <Navigate to="/login/store-owner-staff" replace />;
  if (storeLoading) return <div style={{ padding: 50 }}>Loading sale...</div>;

  const blockedMessage = storeError
    ? storeError
    : hasNoStores || !storeId
    ? "You don't have a store yet."
    : "";

  if (blockedMessage) return <div style={{ padding: 50 }}>{blockedMessage}</div>;
  if (loading) return <div style={{ padding: 50 }}>Loading sale...</div>;

  return (
    <div className="staff-sell-layout">
      <StoreOwnerSidebar />

      <main className="staff-sell-main update-sale-main">
        <header className="staff-sell-header">
          <h1>Update sale</h1>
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

        {sale && (
          <div className="update-sale-notice">
            Editing sale #{sale.id}, made on {formatSaleDate(sale.date, sale.time)} by{" "}
            <strong>{sale.cashier || "Unknown"}</strong>.
          </div>
        )}

        {error && (
          <div
            style={{
              color: "red",
              backgroundColor: "#ffebee",
              padding: 10,
              borderRadius: 5,
              marginBottom: 15,
            }}
          >
            {error}
          </div>
        )}

        <form className="staff-sell-grid" onSubmit={handleUpdate}>
          <section className="staff-sell-card staff-sell-products">
            <div className="staff-sell-card-heading">
              <h2>Sale items</h2>
              <span>{cart.reduce((sum, item) => sum + item.qty, 0)} items</span>
            </div>

            <label className="staff-sell-search-label" htmlFor="update-sale-search">
              Search by product name, or type the barcode
            </label>
            <input
              id="update-sale-search"
              className="update-sale-search"
              type="search"
              placeholder="Product name or barcode"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />

            {visibleProducts.map((product) => (
              <div className="update-sale-add-result" key={product.id}>
                <span>
                  {product.product} · {formatRand(product.price)} ·{" "}
                  {product.onHand - quantityInCart(product.id)} in stock
                </span>
                <button type="button" onClick={() => addProduct(product)}>
                  Add
                </button>
              </div>
            ))}

            <div className="staff-sell-table-wrap">
              <table className="staff-sell-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Quantity</th>
                    <th>Price per unit</th>
                    <th>Total</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: "center" }}>
                        Add products to this sale.
                      </td>
                    </tr>
                  ) : (
                    cart.map((item) => (
                      <tr key={item.productId}>
                        <td><strong>{item.product}</strong></td>
                        <td>
                          <div className="staff-sell-quantity">
                            <button
                              type="button"
                              aria-label={`Remove one ${item.product}`}
                              onClick={() => changeQuantity(item.productId, -1)}
                            >
                              −
                            </button>
                            <span>{item.qty}</span>
                            <button
                              type="button"
                              aria-label={`Add one ${item.product}`}
                              onClick={() => changeQuantity(item.productId, 1)}
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td>{formatRand(item.price)}</td>
                        <td><strong>{formatRand(item.price * item.qty)}</strong></td>
                        <td>
                          <button
                            type="button"
                            className="staff-sell-remove"
                            onClick={() => changeQuantity(item.productId, -item.qty)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="staff-sell-card staff-sell-current update-sale-payment">
            <h2>Payment</h2>
            <div className="update-sale-new-total">
              <span>New total</span>
              <strong>{formatRand(total)}</strong>
              {sale && sale.total !== total && <small>Was {formatRand(sale.total)}</small>}
            </div>

            <div className="staff-sell-payments">
              <button
                type="button"
                className={payment === "Cash" ? "is-selected" : ""}
                onClick={() => setPayment("Cash")}
              >
                Cash
              </button>
              <button
                type="button"
                className={payment === "Card" ? "is-selected" : ""}
                onClick={() => setPayment("Card")}
              >
                Card
              </button>
            </div>

            <div className="update-sale-payment-fields">
              <label>
                Amount received (R)
                <input
                  type="number"
                  step="0.01"
                  value={received}
                  onChange={(event) => setReceived(event.target.value)}
                />
              </label>
              <label>
                Change
                <input type="text" value={formatRand(change)} readOnly />
              </label>
            </div>

            <label className="update-sale-reason">
              Reason for the update *
              <select value={reason} onChange={(event) => setReason(event.target.value)}>
                <option>Customer changed the quantity</option>
                <option>Incorrect product</option>
                <option>Customer returned an item</option>
                <option>Payment correction</option>
              </select>
            </label>

            <p className="update-sale-note">
              Saving replaces this sale's items, stock movements and totals. The original
              values are kept in the stock-movement log.
            </p>

            <button
              type="submit"
              className="staff-sell-button staff-sell-complete update-sale-submit"
              disabled={saving || !reason.trim() || !cart.length}
            >
              {saving ? "Saving..." : "Update sale"}
            </button>
            <button type="button" className="staff-sell-button staff-sell-clear" onClick={handleCancel}>
              Cancel
            </button>
          </section>
        </form>
      </main>

      {updatedSale && (
        <div
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 999,
          }}
          onClick={() => navigate("/store-owner/sales-history")}
        >
          <div
            style={{
              background: "#fff",
              padding: 24,
              borderRadius: 8,
              minWidth: 360,
              maxWidth: 480,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ marginTop: 0 }}>Sale updated</h2>
            <p>
              Sale <strong>#{updatedSale.saleId}</strong> was updated.
            </p>
            <p>
              Old total: {formatRand(updatedSale.originalTotal)} → New total:{" "}
              <strong>{formatRand(updatedSale.total)}</strong>
            </p>
            <p>
              Payment: {updatedSale.payment}
              {updatedSale.payment === "Cash" && ` · Change: ${formatRand(updatedSale.change)}`}
            </p>
            <ul style={{ paddingLeft: 18 }}>
              {updatedSale.items.map((it) => (
                <li key={it.productId}>
                  {it.product} ×{it.qty} = {formatRand(it.price * it.qty)}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="staff-sell-button staff-sell-complete"
              onClick={() => navigate("/store-owner/sales-history")}
            >
              Back to sales history
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default StoreOwner_UpdateSale;