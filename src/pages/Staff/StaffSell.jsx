// src/pages/Staff/StaffSell.jsx
import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_ConfirmModal from "../../components/Store Owner/StoreOwner_ConfirmModal";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import formatRand from "../../utils/formatRand";
import "../../Style/Staff/StaffSell.css";

const StaffSell = () => {
  const navigate = useNavigate();
  const storeId = localStorage.getItem("activeStoreId") || 1;
  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Staff Member";

  // Live state from the backend
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Cart & payment state (your existing logic)
  const [cart, setCart] = useState([]);
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState("Cash");
  const [received, setReceived] = useState("");
  const [cardAmount, setCardAmount] = useState("");
  const [cashPaid, setCashPaid] = useState(0);
  const [cardPaid, setCardPaid] = useState(0);
  const [cashChange, setCashChange] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [completedSale, setCompletedSale] = useState(null);
  const [pendingRemovalId, setPendingRemovalId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // --- 1. FETCH REAL PRODUCTS FROM BACKEND ---
  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError("");
      const response = await fetch(`http://localhost:5000/api/products?storeId=${storeId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to load products");

      const formatted = data.map((p) => ({
        id: p.ProductID,
        product: p.Name,
        price: Number(p.SellingPrice),
        onHand: Number(p.OnHand),
        barcode: p.Barcode || "",
      }));
      setProducts(formatted);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [storeId, token]);

  useEffect(() => {
    if (!token) return;
    const loadProducts = async () => {
      await Promise.resolve();
      await fetchProducts();
    };
    loadProducts();
  }, [fetchProducts, token]);

  // --- 2. SEARCH FILTER ---
  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return products;
    return products.filter(
      (p) =>
        p.product.toLowerCase().includes(search) ||
        p.barcode.includes(search)
    );
  }, [products, query]);

  // --- 3. CART MATH (your logic, unchanged) ---
  const total = Math.round(
    cart.reduce((sum, item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return sum + (product?.price ?? 0) * item.qty;
    }, 0) * 100
  ) / 100;
  const totalCents = Math.round(total * 100);
  const remainingCents = Math.max(totalCents - cashPaid - cardPaid, 0);
  const remaining = remainingCents / 100;
  const centsFromInput = (value) => Math.round(Number(value) * 100);

  const quantityInCart = (productId) =>
    cart.find((item) => item.productId === productId)?.qty ?? 0;

  const resetTender = () => {
    setCashPaid(0);
    setCardPaid(0);
    setCashChange(0);
    setReceived("");
    setCardAmount("");
  };

  const changeQuantity = (productId, changeBy) => {
    resetTender();
    setCart((current) =>
      current
        .map((item) =>
          item.productId === productId
            ? { ...item, qty: item.qty + changeBy }
            : item
        )
        .filter((item) => item.qty > 0)
    );
    setError("");
  };

  const decreaseQuantity = (productId) => {
    if (quantityInCart(productId) === 1) {
      setPendingRemovalId(productId);
      return;
    }
    changeQuantity(productId, -1);
  };

  const confirmProductRemoval = () => {
    if (pendingRemovalId !== null) changeQuantity(pendingRemovalId, -1);
    setPendingRemovalId(null);
  };

  const addProductToSale = (product) => {
    if (quantityInCart(product.id) >= product.onHand) {
      setError(`No more ${product.product} in stock.`);
      return;
    }
    resetTender();
    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id);
      return existing
        ? current.map((item) =>
            item.productId === product.id ? { ...item, qty: item.qty + 1 } : item
          )
        : [...current, { productId: product.id, qty: 1 }];
    });
    setError("");
    setNotice(`${product.product} added to current sale.`);
  };

  // --- 4. COMPLETE SALE (SAVES TO DATABASE) ---
  const handleCompleteSale = async (event) => {
    event.preventDefault();
    setError("");

    if (!cart.length) {
      return setError("Add at least one product to the sale.");
    }
    if (remainingCents > 0) {
      return setError(`Collect the remaining ${formatRand(remaining)} before completing the sale.`);
    }

    // Build the payload the backend expects (see saleController.recordSale)
    const paymentMethod = cashPaid > 0 && cardPaid > 0 ? "Cash + Card" : cashPaid > 0 ? "Cash" : "Card";
    const amountPaidCents = cashPaid + cardPaid;

    setSubmitting(true);
    try {
      const response = await fetch("http://localhost:5000/api/sales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          storeId: Number(storeId),
          paymentMethod,
          amountPaid: amountPaidCents / 100,
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.qty,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to record sale");
      }

      // Build the confirmation popup from real backend data
      const stockUpdated = cart.map((item) => {
        const product = products.find((entry) => entry.id === item.productId);
        return { product: product.product, onHand: product.onHand - item.qty };
      });
      setCompletedSale({
        saleId: `SAL-${data.saleId}`,
        items: cart.map((item) => {
          const product = products.find((entry) => entry.id === item.productId);
          return {
            productId: item.productId,
            qty: item.qty,
            product: product.product,
            price: product.price,
          };
        }),
        total,
        payment: paymentMethod,
        cashPaid: cashPaid / 100,
        cardPaid: cardPaid / 100,
        cashReceived: (cashPaid + cashChange) / 100,
        change: cashChange / 100,
        stockUpdated,
        recordedAt: new Date(),
      });
      setCart([]);
      resetTender();
      setNotice("");
      await fetchProducts();
    } catch (err) {
      setError(err.message || "Failed to record sale.");
    } finally {
      setSubmitting(false);
    }
  };

  const clearSale = () => {
    setCart([]);
    resetTender();
    setError("");
    setNotice("");
  };

  // --- 5. LOADING / ERROR STATES ---
  if (!token) {
    navigate("/login/store-owner-staff");
    return null;
  }

  if (loading) {
    return (
      <div className="app-layout">
        <Staff_Sidebar />
        <main className="main-content" style={{ padding: "50px" }}>
          <p>Loading products...</p>
        </main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="app-layout">
        <Staff_Sidebar />
        <main className="main-content" style={{ padding: "50px" }}>
          <div className="alert alert-danger">Error: {loadError}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="staff-sell-layout">
      <Staff_Sidebar notificationCount={0} />

      <main className="staff-sell-main">
        <header className="staff-sell-header">
          <h1>New sale</h1>
          <div className="staff-sell-header-actions">
            <span className="staff-sell-sync">Synced just now</span>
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

        <div className="staff-sell-grid">
          <section className="staff-sell-card staff-sell-products">
            <div className="staff-sell-card-heading">
              <h2>Current sale</h2>
              <span>{cart.reduce((sum, item) => sum + item.qty, 0)} items</span>
            </div>
            <div className="staff-sell-ready">
              <span aria-hidden="true"></span>
              Search for products by name or barcode to add them to the sale.
            </div>
            <label className="staff-sell-search-label" htmlFor="staff-sell-search">
              Search by product name, or type the barcode
            </label>
            <div className="staff-sell-search-row">
              <input
                id="staff-sell-search"
                type="search"
                aria-label="Search products by name or barcode"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            {visibleProducts.length === 1 && query.trim() && (
              <div className="staff-sell-search-result">
                <div>
                  <strong>{visibleProducts[0].product}</strong>
                  <span>
                    Barcode {visibleProducts[0].barcode} · {formatRand(visibleProducts[0].price)} ·{" "}
                    {visibleProducts[0].onHand - quantityInCart(visibleProducts[0].id)} in stock
                  </span>
                </div>
                <button
                  type="button"
                  className="staff-sell-button staff-sell-add"
                  disabled={quantityInCart(visibleProducts[0].id) >= visibleProducts[0].onHand}
                  onClick={() => addProductToSale(visibleProducts[0])}
                >
                  Add to sale
                </button>
              </div>
            )}

            <div className="staff-sell-table-wrap">
              <table className="staff-sell-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Barcode</th>
                    <th>Quantity</th>
                    <th>Price per unit</th>
                    <th>Total</th>
                    <th><span className="staff-sell-visually-hidden">Remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.map((item) => {
                    const product = products.find((entry) => entry.id === item.productId);
                    if (!product) return null;
                    return (
                      <tr key={item.productId}>
                        <td><strong>{product.product}</strong></td>
                        <td>{product.barcode}</td>
                        <td>
                          <div className="staff-sell-quantity">
                            <button
                              type="button"
                              aria-label={`Remove one ${product.product}`}
                              onClick={() => decreaseQuantity(product.id)}
                            >−</button>
                            <span>{item.qty}</span>
                            <button
                              type="button"
                              aria-label={`Add one ${product.product}`}
                              disabled={item.qty >= product.onHand}
                              onClick={() => changeQuantity(product.id, 1)}
                            >+</button>
                          </div>
                        </td>
                        <td>{formatRand(product.price)}</td>
                        <td><strong>{formatRand(product.price * item.qty)}</strong></td>
                        <td>
                          <button
                            type="button"
                            className="staff-sell-remove"
                            onClick={() => changeQuantity(product.id, -item.qty)}
                          >Remove</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <form className="staff-sell-card staff-sell-current" onSubmit={handleCompleteSale}>
            <h2>Payment</h2>
            <div className="staff-sell-total">
              <span>Total</span>
              <strong>{formatRand(total)}</strong>
            </div>

            <div className="staff-sell-payments" aria-label="Payment method">
              {["Cash", "Card"].map((method) => (
                <button
                  type="button"
                  key={method}
                  className={payment === method ? "is-selected" : ""}
                  aria-pressed={payment === method}
                  onClick={() => {
                    setPayment(method);
                    if (method === "Card") setCardAmount(remaining.toFixed(2));
                    setError("");
                  }}
                >
                  {method}
                </button>
              ))}
            </div>

            {payment === "Cash" && (
              <div className="staff-sell-tender">
                <label>
                  Cash received (R)
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    value={received}
                    onChange={(event) => {
                      setReceived(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="staff-sell-button staff-sell-outline"
                  disabled={!received || Number(received) <= 0 || remainingCents === 0}
                  onClick={() => {
                    const tenderedCents = centsFromInput(received);
                    if (!Number.isFinite(tenderedCents) || tenderedCents <= 0) {
                      return setError("Enter a cash amount greater than zero.");
                    }
                    const appliedCents = Math.min(tenderedCents, remainingCents);
                    setCashPaid((current) => current + appliedCents);
                    setCashChange((current) => current + tenderedCents - appliedCents);
                    setReceived("");
                    setError("");
                  }}
                >
                  Add cash payment
                </button>
              </div>
            )}

            {payment === "Card" && (
              <div className="staff-sell-tender">
                <label>
                  Card payment (R) · {formatRand(remaining)} remaining
                  <input
                    type="number"
                    min="0.01"
                    max={remaining}
                    step="0.01"
                    inputMode="decimal"
                    value={cardAmount}
                    onChange={(event) => {
                      setCardAmount(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="staff-sell-button staff-sell-outline"
                  disabled={!cardAmount || Number(cardAmount) <= 0 || remainingCents === 0}
                  onClick={() => {
                    const amountCents = centsFromInput(cardAmount);
                    if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > remainingCents) {
                      return setError(`Enter a card payment up to ${formatRand(remaining)}.`);
                    }
                    setCardPaid((current) => current + amountCents);
                    setCardAmount(
                      remainingCents > amountCents
                        ? ((remainingCents - amountCents) / 100).toFixed(2)
                        : ""
                    );
                    setError("");
                  }}
                >
                  Add card payment
                </button>
              </div>
            )}

            <div className="staff-sell-payment-summary" aria-live="polite">
              <span>Cash paid <strong>{formatRand(cashPaid / 100)}</strong></span>
              <span>Card paid <strong>{formatRand(cardPaid / 100)}</strong></span>
              <span>Remaining <strong>{formatRand(remaining)}</strong></span>
              {cashChange > 0 && <span>Cash change <strong>{formatRand(cashChange / 100)}</strong></span>}
            </div>

            {error && <p className="staff-sell-error" role="alert">{error}</p>}
            {notice && <p className="staff-sell-success" role="status">{notice}</p>}

            <button
              type="submit"
              className="staff-sell-button staff-sell-complete"
              disabled={!cart.length || remainingCents > 0 || submitting}
            >
              {submitting ? "Saving sale..." : "Complete sale"}
            </button>
            <button type="button" className="staff-sell-button staff-sell-clear" onClick={clearSale}>
              Clear sale
            </button>
          </form>
        </div>
      </main>

      {pendingRemovalId !== null && (
        <StoreOwner_ConfirmModal
          variant="danger"
          title="Remove product from sale?"
          question={<>Are you sure you want to remove <strong>{products.find((product) => product.id === pendingRemovalId)?.product}</strong> from this sale?</>}
          message="This is the last unit of the product in the current sale."
          confirmLabel="Yes, remove product"
          onConfirm={confirmProductRemoval}
          onCancel={() => setPendingRemovalId(null)}
        />
      )}

      {completedSale && (
        <SaleReceiptPopup
          sale={completedSale}
          onClose={() => setCompletedSale(null)}
          onUpdateSale={() => {
            setCompletedSale(null);
            navigate("/staff/sales-history");
          }}
        />
      )}
    </div>
  );
};

export default StaffSell;