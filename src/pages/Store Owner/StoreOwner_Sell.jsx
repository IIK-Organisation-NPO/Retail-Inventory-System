import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_ConfirmModal from "../../components/Store Owner/StoreOwner_ConfirmModal";
import SaleReceiptPopup from "../../components/SaleReceiptPopup";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import { STORES, readSavedStoreId } from "../../data/stores";
import formatRand from "../../utils/formatRand";
import "../../Style/Staff/StaffSell.css";

const INITIAL_PRODUCTS = [
  { id: 1, product: "Coca-Cola 500ml", price: 26.5, onHand: 89, barcode: "5449000000996" },
  { id: 2, product: "Simba Chips Original", price: 14.63, onHand: 38, barcode: "6001234500028" },
  { id: 3, product: "NikNaks Cheese", price: 15, onHand: 66, barcode: "6001234500042" },
  { id: 4, product: "Lay's Salt & Vinegar", price: 20.39, onHand: 24, barcode: "6001234500073" },
  { id: 5, product: "Fanta Orange 500ml", price: 20.55, onHand: 12, barcode: "6001234500059" },
  { id: 6, product: "Sprite 500ml", price: 21.45, onHand: 55, barcode: "6001234500035" },
];

const StoreOwner_Sell = () => {
  const confirm = useConfirmation();
  const navigate = useNavigate();
  const location = useLocation();
  const requestedStoreId = location.state?.storeId;
  const initialStoreId = STORES.some((store) => String(store.id) === String(requestedStoreId))
    ? String(requestedStoreId)
    : readSavedStoreId(STORES);
  const storeId = initialStoreId;
  const selectedStore = STORES.find((store) => String(store.id) === String(storeId)) ?? STORES[0];
  const [products, setProducts] = useState(INITIAL_PRODUCTS);
  const [cart, setCart] = useState([
    { productId: 1, qty: 2 },
    { productId: 2, qty: 1 },
  ]);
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

  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return products;
    return products.filter(
      (product) =>
        product.product.toLowerCase().includes(search) ||
        product.barcode.includes(search)
    );
  }, [products, query]);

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

  const changeQuantity = (productId, changeBy) => {
    setCashPaid(0);
    setCardPaid(0);
    setCashChange(0);
    setReceived("");
    setCardAmount("");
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

    setCashPaid(0);
    setCardPaid(0);
    setCashChange(0);
    setReceived("");
    setCardAmount("");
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

  const handleCompleteSale = async (event) => {
    event.preventDefault();
    if (!cart.length) {
      setError("Add at least one product to the sale.");
      return;
    }
    if (remainingCents > 0) {
      setError(`Collect the remaining ${formatRand(remaining)} before completing the sale.`);
      return;
    }

    const confirmed = await confirm({
      variant: "primary",
      title: "Complete sale?",
      question: `Are you sure you want to complete this sale for ${formatRand(total)} at ${selectedStore.name}?`,
      confirmLabel: "Complete sale",
    });
    if (!confirmed) return;

    const paymentMethods = [
      cashPaid > 0 ? "Cash" : null,
      cardPaid > 0 ? "Card" : null,
    ].filter(Boolean);
    const stockUpdated = cart.map((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return {
        product: product.product,
        onHand: product.onHand - item.qty,
      };
    });
    setProducts((current) =>
      current.map((product) => {
        const soldItem = cart.find((item) => item.productId === product.id);
        return soldItem ? { ...product, onHand: product.onHand - soldItem.qty } : product;
      })
    );
    setCompletedSale({
      saleId: "SAL-001",
      items: cart.map((item) => {
        const product = products.find((entry) => entry.id === item.productId);
        return { productId: item.productId, qty: item.qty, product: product.product, price: product.price };
      }),
      total,
      payment: paymentMethods.join(" + "),
      cashPaid: cashPaid / 100,
      cardPaid: cardPaid / 100,
      cashReceived: (cashPaid + cashChange) / 100,
      change: cashChange / 100,
      storeId: selectedStore.id,
      storeName: selectedStore.name,
      stockUpdated,
      recordedAt: new Date(),
    });
    setCart([]);
    setReceived("");
    setCardAmount("");
    setCashPaid(0);
    setCardPaid(0);
    setCashChange(0);
    setError("");
    setNotice("");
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
    setReceived("");
    setCardAmount("");
    setCashPaid(0);
    setCardPaid(0);
    setCashChange(0);
    setError("");
    setNotice("");
  };

  return (
    <div className="staff-sell-layout">
      <StoreOwnerSidebar />

      <main className="staff-sell-main">
        <header className="staff-sell-header">
          <h1>New sale</h1>
          <div className="staff-sell-header-actions">
            <span className="staff-sell-sync">Synced 2 min ago</span>
            <StoreOwner_StoreSwitcher stores={[selectedStore]} readOnly />
            <StoreOwner_UserMenu
              name="Sipho Dlamini"
              role="Store owner"
              accountPath="/store-owner/profile"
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
            <label className="staff-sell-search-label" htmlFor="staff-sell-search">Search by product name, or type the barcode</label>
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
                  <span>Barcode {visibleProducts[0].barcode} · {formatRand(visibleProducts[0].price)} · {visibleProducts[0].onHand - quantityInCart(visibleProducts[0].id)} in stock</span>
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
                          <button type="button" aria-label={`Remove one ${product.product}`} onClick={() => decreaseQuantity(product.id)}>−</button>
                          <span>{item.qty}</span>
                          <button type="button" aria-label={`Add one ${product.product}`} disabled={item.qty >= product.onHand} onClick={() => changeQuantity(product.id, 1)}>+</button>
                        </div>
                      </td>
                      <td>{formatRand(product.price)}</td>
                      <td><strong>{formatRand(product.price * item.qty)}</strong></td>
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
                  disabled={!received || Number(received) <= 0 || remainingCents === 0}
                  onClick={() => {
                    const tenderedCents = centsFromInput(received);
                    if (!Number.isFinite(tenderedCents) || tenderedCents <= 0) {
                      setError("Enter a cash amount greater than zero.");
                      return;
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
                      setError(`Enter a card payment up to ${formatRand(remaining)}.`);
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
              <span>Cash paid <strong>{formatRand(cashPaid / 100)}</strong></span>
              <span>Card paid <strong>{formatRand(cardPaid / 100)}</strong></span>
              <span>Remaining <strong>{formatRand(remaining)}</strong></span>
              {cashChange > 0 && <span>Cash change <strong>{formatRand(cashChange / 100)}</strong></span>}
            </div>

            {error && <p className="staff-sell-error" role="alert">{error}</p>}
            {notice && <p className="staff-sell-success" role="status">{notice}</p>}

            <button type="submit" className="staff-sell-button staff-sell-complete" disabled={!cart.length || remainingCents > 0}>
              Complete sale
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
            setProducts((current) =>
              current.map((product) => {
                const soldItem = completedSale.items.find((item) => item.productId === product.id);
                return soldItem ? { ...product, onHand: product.onHand + soldItem.qty } : product;
              })
            );
            setCompletedSale(null);
            navigate(`/store-owner/sales-history/${encodeURIComponent(completedSale.saleId)}/update`);
          }}
        />
      )}
    </div>
  );
};

export default StoreOwner_Sell;
