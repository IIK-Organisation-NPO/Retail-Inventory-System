// src/pages/Staff/StaffSell.jsx
import { useMemo, useState, useEffect, useCallback } from "react";
import { Navigate } from "react-router-dom";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_ConfirmModal from "../../components/Store Owner/StoreOwner_ConfirmModal";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import { STAFF_STORE } from "../../data/stores";
import formatRand from "../../utils/formatRand";
import "../../Style/Staff/StaffSell.css";

const StaffSell = () => {
  // CHANGED: adopt the confirmation hook from origin/kgotso.
  const confirm = useConfirmation();

  const [products, setProducts] = useState([]);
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
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState("");
  const [pendingRemovalId, setPendingRemovalId] = useState(null);

  const storeId = localStorage.getItem("activeStoreId") || 1;
  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Staff Member";

  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  // --- 1. FETCH REAL PRODUCTS FROM DB ---
  const fetchProducts = useCallback(async () => {
    try {
      const headers = { Authorization: `Bearer ${token}` };

      const prodRes = await fetch(
        `http://localhost:5000/api/products?storeId=${storeId}`,
        { headers }
      );
      const data = await prodRes.json();

      if (prodRes.ok) {
        setProducts(
          data.map((p) => ({
            id: p.ProductID,
            product: p.Name,
            price: Number(p.SellingPrice),
            onHand: p.OnHand,
            barcode: p.Barcode,
          }))
        );
      }
    } catch (err) {
      console.error("Failed to load products:", err);
      setGlobalError("Failed to load products.");
    }
  }, [storeId, token]);

  // Initial load — no setState on the synchronous path of the effect
  useEffect(() => {
    if (!hasToken) return;
    let cancelled = false;
    (async () => {
      await fetchProducts();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, fetchProducts]);

  // Clear the notice message after 3 seconds
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  // --- UI HELPERS ---
  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return products;
    return products.filter(
      (product) =>
        product.product.toLowerCase().includes(search) ||
        (product.barcode && product.barcode.includes(search))
    );
  }, [products, query]);

  const total =
    Math.round(
      cart.reduce((sum, item) => {
        const product = products.find((entry) => entry.id === item.productId);
        const priceToUse = item.price ?? product?.price ?? 0;
        return sum + priceToUse * item.qty;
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
        : [...current, { productId: product.id, qty: 1, price: product.price }];
    });
    setError("");
    setNotice(`${product.product} added to current sale.`);
  };

  // --- 2. COMPLETE SALE TO DB ---
  const handleCompleteSale = async (event) => {
    event.preventDefault();

    if (!cart.length) {
      setError("Add at least one product to the sale.");
      return;
    }
    if (remainingCents > 0) {
      setError(
        `Collect the remaining ${formatRand(remaining)} before completing the sale.`
      );
      return;
    }

    // CHANGED: confirm before completing (from origin/kgotso).
    const confirmed = await confirm({
      variant: "primary",
      title: "Complete sale?",
      question: `Are you sure you want to complete this sale for ${formatRand(total)}?`,
      confirmLabel: "Complete sale",
    });
    if (!confirmed) return;

    // Single value the backend validator accepts.
    // Any cash tendered → record as "Cash"; otherwise "Card".
    const paymentLabel = cashPaid > 0 ? "Cash" : "Card";

    const itemsSnapshot = cart.map((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return {
        productId: item.productId,
        product: product?.product ?? "",
        qty: item.qty,
        price: item.price ?? product?.price ?? 0,
      };
    });

    // Optimistically reduce stock in the UI
    setProducts((current) =>
      current.map((product) => {
        const soldItem = cart.find((item) => item.productId === product.id);
        return soldItem
          ? { ...product, onHand: product.onHand - soldItem.qty }
          : product;
      })
    );

    try {
      const amountPaid = (cashPaid + cardPaid) / 100;

      const payload = {
        storeId: Number(storeId),
        paymentMethod: paymentLabel,
        amountPaid,
        items: itemsSnapshot.map((item) => ({
          productId: Number(item.productId),
          quantity: Number(item.qty),
        })),
      };

      const response = await fetch("http://localhost:5000/api/sales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to record sale");

      setCompletedSale({
        saleId: data.saleId ?? data.id ?? "",
        items: itemsSnapshot,
        total,
        payment: paymentLabel,
        cashPaid: cashPaid / 100,
        cardPaid: cardPaid / 100,
        cashReceived: (cashPaid + cashChange) / 100,
        change: cashChange / 100,
        storeId: STAFF_STORE.id,
        storeName: STAFF_STORE.name,
        recordedAt: new Date(),
      });

      setCart([]);
      resetTender();
      setError("");

      fetchProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  const clearSale = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Clear current sale?",
      question: "Are you sure you want to remove all items and payment details from this sale?",
      confirmLabel: "Clear sale",
    });
    if (!confirmed) return;

    setCart([]);
    resetTender();
    setError("");
    setNotice("");
  };

  if (!hasToken) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (loading) return <div style={{ padding: "50px" }}>Loading POS...</div>;

  return (
    <div className="staff-sell-layout">
      <Staff_Sidebar alertCount={3} />

      <main className="staff-sell-main">
        <header className="staff-sell-header">
          <h1>New sale</h1>
          <div className="staff-sell-header-actions">
            <span className="staff-sell-sync">Synced just now</span>
            <StoreOwner_StoreSwitcher readOnly />
            <StoreOwner_UserMenu
              name={userName}
              role="Cashier"
              accountPath="/staff/account"
              accountLabel="My account"
              showSettings={false}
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
            <label
              className="staff-sell-search-label"
              htmlFor="staff-sell-search"
            >
              Search by product name, or type the barcode
            </label>
            <div className="staff-sell-search-row">
              <input
                id="staff-sell-search"
                type="search"
                aria-label="Search products by name or barcode"
                placeholder=""
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            {visibleProducts.length === 1 && query.trim() && (
              <div className="staff-sell-search-result">
                <div>
                  <strong>{visibleProducts[0].product}</strong>
                  <span>
                    Barcode {visibleProducts[0].barcode} ·{" "}
                    {formatRand(visibleProducts[0].price)} ·{" "}
                    {visibleProducts[0].onHand -
                      quantityInCart(visibleProducts[0].id)}{" "}
                    in stock
                  </span>
                </div>
                <button
                  type="button"
                  className="staff-sell-button staff-sell-add"
                  disabled={
                    quantityInCart(visibleProducts[0].id) >=
                    visibleProducts[0].onHand
                  }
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
                    <th>
                      <span className="staff-sell-visually-hidden">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cart.map((item) => {
                    const product = products.find(
                      (entry) => entry.id === item.productId
                    );
                    if (!product) return null;
                    return (
                      <tr key={item.productId}>
                        <td>
                          <strong>{product.product}</strong>
                        </td>
                        <td>{product.barcode}</td>
                        <td>
                          <div className="staff-sell-quantity">
                            <button
                              type="button"
                              aria-label={`Remove one ${product.product}`}
                              onClick={() => decreaseQuantity(product.id)}
                            >
                              −
                            </button>
                            <span>{item.qty}</span>
                            <button
                              type="button"
                              aria-label={`Add one ${product.product}`}
                              disabled={item.qty >= product.onHand}
                              onClick={() => changeQuantity(product.id, 1)}
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td>{formatRand(item.price ?? product.price)}</td>
                        <td>
                          <strong>
                            {formatRand(
                              (item.price ?? product.price) * item.qty
                            )}
                          </strong>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="staff-sell-remove"
                            onClick={() => changeQuantity(product.id, -item.qty)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <form
            className="staff-sell-card staff-sell-current"
            onSubmit={handleCompleteSale}
          >
            <h2>Current sale</h2>

            {cart.length ? (
              <ul className="staff-sell-cart">
                {cart.map((item) => {
                  const product = products.find(
                    (entry) => entry.id === item.productId
                  );
                  if (!product) return null;
                  return (
                    <li key={item.productId}>
                      <div className="staff-sell-cart-product">
                        <strong>{product.product}</strong>
                        <span>
                          {formatRand(item.price ?? product.price)} each
                        </span>
                      </div>
                      <div className="staff-sell-quantity">
                        <button
                          type="button"
                          aria-label={`Remove one ${product.product}`}
                          onClick={() => decreaseQuantity(product.id)}
                        >
                          −
                        </button>
                        <span>{item.qty}</span>
                        <button
                          type="button"
                          aria-label={`Add one ${product.product}`}
                          disabled={item.qty >= product.onHand}
                          onClick={() => changeQuantity(product.id, 1)}
                        >
                          +
                        </button>
                      </div>
                      <strong className="staff-sell-line-total">
                        {formatRand((item.price ?? product.price) * item.qty)}
                      </strong>
                      <button
                        type="button"
                        className="staff-sell-remove"
                        onClick={() => changeQuantity(product.id, -item.qty)}
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="staff-sell-empty">Add products to start a sale.</p>
            )}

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
                    if (method === "Card") {
                      setCardAmount(remaining.toFixed(2));
                    }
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
                  disabled={
                    !received || Number(received) <= 0 || remainingCents === 0
                  }
                  onClick={() => {
                    const tenderedCents = centsFromInput(received);
                    if (
                      !Number.isFinite(tenderedCents) ||
                      tenderedCents <= 0
                    ) {
                      setError("Enter a cash amount greater than zero.");
                      return;
                    }
                    const appliedCents = Math.min(tenderedCents, remainingCents);
                    setCashPaid((current) => current + appliedCents);
                    setCashChange(
                      (current) => current + tenderedCents - appliedCents
                    );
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
                  disabled={
                    !cardAmount ||
                    Number(cardAmount) <= 0 ||
                    remainingCents === 0
                  }
                  onClick={() => {
                    const amountCents = centsFromInput(cardAmount);
                    if (
                      !Number.isFinite(amountCents) ||
                      amountCents <= 0 ||
                      amountCents > remainingCents
                    ) {
                      setError(
                        `Enter a card payment up to ${formatRand(remaining)}.`
                      );
                      return;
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
              <span>
                Cash paid <strong>{formatRand(cashPaid / 100)}</strong>
              </span>
              <span>
                Card paid <strong>{formatRand(cardPaid / 100)}</strong>
              </span>
              <span>
                Remaining <strong>{formatRand(remaining)}</strong>
              </span>
              {cashChange > 0 && (
                <span>
                  Cash change <strong>{formatRand(cashChange / 100)}</strong>
                </span>
              )}
            </div>

            {error && (
              <p className="staff-sell-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="staff-sell-success" role="status">
                {notice}
              </p>
            )}

            <button
              type="submit"
              className="staff-sell-button staff-sell-complete"
              disabled={!cart.length || remainingCents > 0}
            >
              Complete sale
            </button>
            <button
              type="button"
              className="staff-sell-button staff-sell-clear"
              onClick={clearSale}
            >
              Clear sale
            </button>
          </form>
        </div>
      </main>

      {pendingRemovalId !== null && (
        <StoreOwner_ConfirmModal
          variant="danger"
          title="Remove product from sale?"
          question={
            <>
              Are you sure you want to remove{" "}
              <strong>
                {
                  products.find(
                    (product) => product.id === pendingRemovalId
                  )?.product
                }
              </strong>{" "}
              from this sale?
            </>
          }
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
            setCart(
              completedSale.items.map((item) => ({
                productId: item.productId,
                qty: item.qty,
                price: item.price,
              }))
            );
            resetTender();
            setPayment("Cash");
            setCompletedSale(null);
          }}
          onNewSale={() => {
            setCompletedSale(null);
            resetTender();
            setError("");
            setNotice("");
          }}
        />
      )}
    </div>
  );
};

export default StaffSell;