// src/pages/Staff/StaffSell.jsx
import { useMemo, useState, useEffect, useCallback } from "react";
import { Navigate } from "react-router-dom";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_ConfirmModal from "../../components/Store Owner/StoreOwner_ConfirmModal";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import formatRand from "../../utils/formatRand";
import { saveSaleOffline, makeID } from "../../services/offlineDB";
import useOnlineStatus from "../../utils/useOnlineStatus";
import useActiveStore from "../../hooks/useActiveStore";
import "../../Style/Staff/StaffSell.css";

// How many matches the search shows at once
const MAX_RESULTS = 6;

// "Fanta Orange drink · 2l": the unit tells apart products that share a name
const labelOf = (product) =>
  product?.unit ? `${product.product} · ${product.unit}` : product?.product ?? "";

const StaffSell = () => {
  // CHANGED: adopt the confirmation hook from origin/kgotso.
  const confirm = useConfirmation();

  // The active store is checked against the stores this staff member is assigned to
  const {
    storeId,
    loading: storeLoading,
    hasNoStores,
    error: storeError,
  } = useActiveStore();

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
  const online = useOnlineStatus();
  const [storeName, setStoreName] = useState("");

  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Staff Member";

  const hasToken = Boolean(token && token !== "undefined" && token !== "null");

  // --- 1. FETCH REAL PRODUCTS FROM DB ---
  const fetchProducts = useCallback(async () => {
    if (!storeId) return;
    try {
      const headers = { Authorization: `Bearer ${token}` };

      const prodRes = await fetch(
        `http://localhost:5000/api/products?storeId=${storeId}`,
        { headers }
      );
      const data = await prodRes.json();

      if (!prodRes.ok) throw new Error(data.message || "Failed to load products.");

      const list = data.map((p) => ({
        id: p.ProductID,
        product: p.Name,
        unit: p.UnitName || p.Unit || "",
        price: Number(p.SellingPrice),
        onHand: p.OnHand,
        barcode: p.Barcode,
      }));
      setProducts(list);
      // Keep a copy so the till still works without internet
      localStorage.setItem(`staffProducts_${storeId}`, JSON.stringify(list));
      setGlobalError("");
    } catch (err) {
      console.error("Failed to load products:", err);
      const saved = localStorage.getItem(`staffProducts_${storeId}`);
      if (saved) {
        setProducts(JSON.parse(saved));
        setGlobalError("");
      } else {
        setGlobalError("Failed to load products.");
      }
    }
  }, [storeId, token]);

  // Initial load. Waits for a verified store ID; state is only set after the data arrives.
  useEffect(() => {
    if (!hasToken || storeLoading || !storeId) return undefined;
    let cancelled = false;
    (async () => {
      await fetchProducts();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, storeLoading, storeId, fetchProducts]);

  // Load the active store's name (shown on the receipt)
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
        if (match) {
          setStoreName(match.StoreName);
          localStorage.setItem(`posStoreName_${storeId}`, match.StoreName);
        }
      } catch (err) {
        console.error("Load store name error:", err);
        if (!cancelled) setStoreName(localStorage.getItem(`posStoreName_${storeId}`) || "");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, token, storeId]);

  // Reload stock once the server is reachable again
  useEffect(() => {
    if (!online || !storeId) return undefined;
    const timer = setTimeout(fetchProducts, 5000); // give queued sales time to sync
    return () => clearTimeout(timer);
  }, [online, storeId, fetchProducts]);

  // Clear the notice message after 3 seconds
  useEffect(() => {
    if (!notice) return undefined;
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
        (product.unit && product.unit.toLowerCase().includes(search)) ||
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
      setError(`No more ${labelOf(product)} in stock.`);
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
    setNotice(`${labelOf(product)} added to current sale.`);
  };

  // --- 2. COMPLETE SALE TO DB ---
  const handleCompleteSale = async (event) => {
    event.preventDefault();

    if (!storeId) {
      setError("No store selected. Reload the page and try again.");
      return;
    }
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
        product: labelOf(product),
        qty: item.qty,
        price: item.price ?? product?.price ?? 0,
      };
    });

    const amountPaid = (cashPaid + cardPaid) / 100;
    // One ID per sale. The server uses it to never save the same sale twice.
    const clientRequestID = makeID();

    const receipt = {
      items: itemsSnapshot,
      total,
      payment: paymentLabel,
      cashPaid: cashPaid / 100,
      cardPaid: cardPaid / 100,
      cashReceived: (cashPaid + cashChange) / 100,
      change: cashChange / 100,
      storeId: Number(storeId),
      storeName: storeName || "Store",
      cashier: userName,
      recordedAt: new Date(),
    };

    // Shows the receipt and clears the screen behind it
    const finishSale = (details) => {
      setCompletedSale({ ...receipt, ...details });
      setCart([]);
      setQuery("");
      resetTender();
      setError("");
      setNotice("");
    };

    // Saves the sale in the browser. syncService sends it to MySQL later.
    const completeOffline = async () => {
      await saveSaleOffline(
        {
          ClientRequestID: clientRequestID,
          StoreID: Number(storeId),
          TotalAmount: total,
          AmountPaid: amountPaid,
          PaymentMethod: paymentLabel,
          SaleDate: receipt.recordedAt.toISOString(),
        },
        itemsSnapshot.map((item) => ({
          ProductID: Number(item.productId),
          Quantity: Number(item.qty),
          UnitPrice: item.price,
          Subtotal: Math.round(item.price * item.qty * 100) / 100,
        }))
      );

      // Reduce the stock on screen so we don't sell the same items twice
      const updated = products.map((p) => {
        const sold = itemsSnapshot.find((item) => item.productId === p.id);
        return sold ? { ...p, onHand: Math.max(p.onHand - sold.qty, 0) } : p;
      });
      setProducts(updated);
      localStorage.setItem(`staffProducts_${storeId}`, JSON.stringify(updated));

      finishSale({
        saleId: `OFFLINE-${clientRequestID.slice(0, 8)}`,
        offline: true,
        stockUpdated: false,
      });
    };

    try {
      if (!navigator.onLine) {
        await completeOffline();
        return;
      }

      let response;
      try {
        response = await fetch("http://localhost:5000/api/sales", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            clientRequestID,
            storeId: Number(storeId),
            paymentMethod: paymentLabel,
            amountPaid,
            items: itemsSnapshot.map((item) => ({
              productId: Number(item.productId),
              quantity: Number(item.qty),
            })),
          }),
          signal: AbortSignal.timeout(10000), // give up after 10 seconds
        });
      } catch (networkError) {
        // The server could not be reached, so keep the sale on this device
        console.warn("Server unreachable, saving offline:", networkError);
        await completeOffline();
        return;
      }

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to record sale");

      finishSale({ saleId: data.saleId ?? data.id ?? "", stockUpdated: true });

      // Reload stock from the database so the numbers are correct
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

  // Worked out while rendering, so no state has to be set inside an effect.
  // With no verified store there is nothing to load, so the page is not "loading".
  const pageLoading = storeLoading || (Boolean(storeId) && loading);

  if (!hasToken) {
    return <Navigate to="/login/store-owner-staff" replace />;
  }

  if (pageLoading) return <div style={{ padding: "50px" }}>Loading POS...</div>;

  if (!storeId) {
    return (
      <div className="staff-sell-layout">
        <Staff_Sidebar alertCount={0} />
        <main className="staff-sell-main">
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
    <div className="staff-sell-layout">
      <Staff_Sidebar alertCount={3} />

      <main className="staff-sell-main">
        <header className="staff-sell-header">
          <h1>New sale</h1>
          <div className="staff-sell-header-actions">
            <span className="staff-sell-sync">{online ? "Live" : "Offline"}</span>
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

            {/* Every match is listed with its unit */}
            {query.trim() && visibleProducts.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {visibleProducts.slice(0, MAX_RESULTS).map((result) => (
                  <div className="staff-sell-search-result" key={result.id}>
                    <div>
                      <strong>{labelOf(result)}</strong>
                      <span>
                        Barcode {result.barcode} · {formatRand(result.price)} ·{" "}
                        {result.onHand - quantityInCart(result.id)} in stock
                      </span>
                    </div>
                    <button
                      type="button"
                      className="staff-sell-button staff-sell-add"
                      disabled={quantityInCart(result.id) >= result.onHand}
                      onClick={() => addProductToSale(result)}
                    >
                      Add to sale
                    </button>
                  </div>
                ))}
                {visibleProducts.length > MAX_RESULTS && (
                  <p style={{ margin: 0, fontSize: "0.85rem", opacity: 0.75 }}>
                    Showing the first {MAX_RESULTS} of {visibleProducts.length} matches. Type more to narrow the search.
                  </p>
                )}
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
                          <strong>{labelOf(product)}</strong>
                        </td>
                        <td>{product.barcode}</td>
                        <td>
                          <div className="staff-sell-quantity">
                            <button
                              type="button"
                              aria-label={`Remove one ${labelOf(product)}`}
                              onClick={() => decreaseQuantity(product.id)}
                            >
                              −
                            </button>
                            <span>{item.qty}</span>
                            <button
                              type="button"
                              aria-label={`Add one ${labelOf(product)}`}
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
                        <strong>{labelOf(product)}</strong>
                        <span>
                          {formatRand(item.price ?? product.price)} each
                        </span>
                      </div>
                      <div className="staff-sell-quantity">
                        <button
                          type="button"
                          aria-label={`Remove one ${labelOf(product)}`}
                          onClick={() => decreaseQuantity(product.id)}
                        >
                          −
                        </button>
                        <span>{item.qty}</span>
                        <button
                          type="button"
                          aria-label={`Add one ${labelOf(product)}`}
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
                {labelOf(
                  products.find((product) => product.id === pendingRemovalId)
                )}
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
            // An offline sale is not in the database yet, so it can't be edited
            if (completedSale.offline) {
              setCompletedSale(null);
              setError("This sale can be edited after it has synced.");
              return;
            }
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