import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { PopupShell } from "../../components/Store Owner/StoreOwner_StockIn_popup";
import formatRand from "../../utils/formatRand";
import "../../Style/Staff/StaffSell.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";

const StoreOwner_UpdateSale = () => {
  const navigate = useNavigate();
  const { saleId } = useParams();
  const token = localStorage.getItem("token");
  const storeId = localStorage.getItem("activeStoreId") || "";
  const normalizedSaleId = String(saleId || "").replace(/^(?:SAL|SALE|S)-/i, "");
  const isValidSaleId = /^\d+$/.test(normalizedSaleId);

  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState("Cash");
  const [received, setReceived] = useState("");
  const [reason, setReason] = useState("Customer changed the quantity");
  const [originalTotal, setOriginalTotal] = useState(0);
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [updatedSale, setUpdatedSale] = useState(null);

  // 1. Fetch products and the sale to edit
  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      if (!token) {
        setError("Please log in again.");
        setLoading(false);
        return;
      }
      if (!isValidSaleId) {
        setError("The sale ID is invalid.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");
        const headers = { Authorization: `Bearer ${token}` };
        let activeStoreId = storeId;

        if (!activeStoreId) {
          const storesRes = await fetch("http://localhost:5000/api/stores/my-stores", { headers });
          const storesData = await storesRes.json().catch(() => null);
          if (!storesRes.ok) {
            throw new Error(storesData?.message || "Failed to load your stores.");
          }
          if (!Array.isArray(storesData) || !storesData.length) {
            throw new Error("No active store is available for this account.");
          }
          activeStoreId = String(storesData[0].StoreID);
          localStorage.setItem("activeStoreId", activeStoreId);
        }

        const [prodRes, saleRes] = await Promise.all([
          fetch(`http://localhost:5000/api/products?storeId=${encodeURIComponent(activeStoreId)}`, { headers }),
          fetch(`http://localhost:5000/api/sales/${encodeURIComponent(normalizedSaleId)}`, { headers }),
        ]);
        const [prodData, saleData] = await Promise.all([
          prodRes.json().catch(() => null),
          saleRes.json().catch(() => null),
        ]);

        if (!prodRes.ok) {
          throw new Error(prodData?.message || "Failed to load products.");
        }
        if (!Array.isArray(prodData)) {
          throw new Error("The products response was invalid.");
        }
        if (!saleRes.ok) {
          throw new Error(saleData?.message || "Failed to load sale.");
        }
        if (!saleData?.sale || !Array.isArray(saleData.items)) {
          throw new Error("The sale response was invalid.");
        }

        if (cancelled) return;

        setProducts(prodData.map((product) => ({
          id: product.ProductID,
          product: product.Name,
          price: Number(product.SellingPrice),
          onHand: Number(product.OnHand),
          barcode: product.Barcode || "",
        })));

        // Populate the cart
        const loadedCart = saleData.items.map(item => ({
          productId: item.ProductID,
          qty: item.Quantity,
        }));
        setCart(loadedCart);
        setPayment(saleData.sale.PaymentMethod);
        setReceived(String(saleData.sale.AmountPaid));
        setOriginalTotal(Number(saleData.sale.TotalAmount));

      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load sale details.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [isValidSaleId, normalizedSaleId, saleId, storeId, token]);

  const total = Math.round(
    cart.reduce((sum, item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return sum + (product?.price ?? 0) * item.qty;
    }, 0) * 100
  ) / 100;
  const change = Math.max(Math.round((Number(received) - total) * 100) / 100, 0);

  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return [];
    return products.filter(
      (product) =>
        product.product.toLowerCase().includes(search) ||
        product.barcode.includes(search)
    );
  }, [products, query]);

  const changeQuantity = (productId, amount) => {
    setCart((current) =>
      current
        .map((item) =>
          item.productId === productId ? { ...item, qty: item.qty + amount } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const addProduct = (product) => {
    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id);
      return existing
        ? current.map((item) =>
            item.productId === product.id ? { ...item, qty: item.qty + 1 } : item
          )
        : [...current, { productId: product.id, qty: 1 }];
    });
    setQuery(""); // Clear search after adding
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    setError("");
    if (!cart.length) return setError("Add at least one product to the sale.");

    setSubmitting(true);
    try {
      const response = await fetch(`http://localhost:5000/api/sales/${encodeURIComponent(normalizedSaleId)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          paymentMethod: payment,
          amountPaid: Number(received),
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.qty,
          })),
          reason: reason,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update sale");

      // Show success popup with the new totals
      setUpdatedSale({
        saleId: normalizedSaleId,
        items: cart.map((item) => {
          const product = products.find((entry) => entry.id === item.productId);
          return { ...product, qty: item.qty };
        }),
        total,
        payment,
        change: payment === "Cash" ? change : 0,
        reason,
      });

    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div style={{ padding: "50px" }}>Loading sale details...</div>;

  const displaySaleId = `S-${normalizedSaleId.padStart(6, "0")}`;

  return (
    <div className="staff-sell-layout">
      <StoreOwnerSidebar />

      <main className="staff-sell-main update-sale-main">
        <header className="staff-sell-header">
          <h1>Update sale</h1>
          <div className="staff-sell-header-actions">
            <span className="staff-sell-sync">Synced just now</span>
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu
              name={localStorage.getItem("userName") || "Store Owner"}
              role="Store owner"
              accountPath="/store-owner/profile"
            />
          </div>
        </header>

        <Link className="update-sale-back" to="/store-owner/sales-history">
          ← Back to sales history
        </Link>

        {error && (
          <div style={{ color: 'red', backgroundColor: '#ffebee', padding: '10px', borderRadius: '5px', marginBottom: '15px' }}>
            <strong>Error:</strong> {error}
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

            {visibleProducts.slice(0, 1).map((product) => (
              <div className="update-sale-add-result" key={product.id}>
                <span>{product.product} - {formatRand(product.price)}</span>
                <button type="button" onClick={() => addProduct(product)}>Add</button>
              </div>
            ))}

            <div className="staff-sell-table-wrap">
              <table className="staff-sell-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Barcode</th>
                    <th>Quantity</th>
                    <th>Price per unit</th>
                    <th>Total</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.length === 0 ? (
                    <tr><td colSpan={6} style={{textAlign: 'center'}}>No items in this sale.</td></tr>
                  ) : (
                    cart.map((item) => {
                      const product = products.find((entry) => entry.id === item.productId);
                      if (!product) return null;
                      return (
                        <tr key={item.productId}>
                          <td><strong>{product.product}</strong></td>
                          <td>{product.barcode}</td>
                          <td>
                            <div className="staff-sell-quantity">
                              <button type="button" onClick={() => changeQuantity(product.id, -1)}>−</button>
                              <span>{item.qty}</span>
                              <button type="button" onClick={() => changeQuantity(product.id, 1)}>+</button>
                            </div>
                          </td>
                          <td>{formatRand(product.price)}</td>
                          <td><strong>{formatRand(product.price * item.qty)}</strong></td>
                          <td>
                            <button type="button" className="staff-sell-remove" onClick={() => changeQuantity(product.id, -item.qty)}>
                              Remove
                            </button>
                          </td>
                        </tr>
                      );
                    })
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
              <small>Was {formatRand(originalTotal)}</small>
            </div>

            <div className="staff-sell-payments">
              <button type="button" className={payment === "Cash" ? "is-selected" : ""} onClick={() => setPayment("Cash")}>Cash</button>
              <button type="button" className={payment === "Card" ? "is-selected" : ""} onClick={() => setPayment("Card")}>Card</button>
            </div>

            <div className="update-sale-payment-fields">
              <label>
                Amount received (R)
                <input type="number" step="0.01" value={received} onChange={(event) => setReceived(event.target.value)} />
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

            <p className="update-sale-note">Saving updates the sale and adjusts stock levels automatically.</p>

            <button type="submit" className="staff-sell-button staff-sell-complete update-sale-submit" disabled={submitting || !cart.length}>
              {submitting ? "Updating..." : "Update sale"}
            </button>
            <button type="button" className="staff-sell-button staff-sell-clear" onClick={() => navigate("/store-owner/sales-history")}>
              Cancel
            </button>
          </section>
        </form>
      </main>

      {updatedSale && (
        <PopupShell title="Sale updated" onClose={() => navigate("/store-owner/sales-history")}>
          <div className="sale-updated-receipt">
            <div className="sale-updated-row">
              <span>Sale ID</span>
              <strong>{displaySaleId}</strong>
            </div>
            <div className="sale-updated-products">
              <span>New products sold</span>
              <div>
                {updatedSale.items.map((item) => (
                  <div className="sale-updated-product" key={item.id}>
                    <strong>{item.product}</strong>
                    <strong>{formatRand(item.price * item.qty)}</strong>
                    <small>{item.qty} × {formatRand(item.price)}</small>
                  </div>
                ))}
              </div>
            </div>
            <div className="sale-updated-row">
              <span>New total</span>
              <strong>{formatRand(updatedSale.total)}</strong>
            </div>
            <div className="sale-updated-row">
              <span>Payment method</span>
              <strong>{updatedSale.payment}</strong>
            </div>
            {updatedSale.payment === "Cash" && (
              <div className="sale-updated-row">
                <span>Change</span>
                <strong>{formatRand(updatedSale.change)}</strong>
              </div>
            )}
            <div className="sale-updated-row">
              <span>Reason for update</span>
              <strong>{updatedSale.reason}</strong>
            </div>
            <p className="sale-updated-note">Stock levels and totals have been updated successfully.</p>
            <button type="button" className="sale-updated-back" onClick={() => navigate("/store-owner/sales-history")}>
              Back to sales history
            </button>
          </div>
        </PopupShell>
      )}
    </div>
  );
};

export default StoreOwner_UpdateSale;