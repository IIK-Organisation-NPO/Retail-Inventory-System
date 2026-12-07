import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { PopupShell } from "../../components/Store Owner/StoreOwner_StockIn_popup";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import formatRand from "../../utils/formatRand";
import "../../Style/Staff/StaffSell.css";
import "../../Style/Store Owner/StoreOwner_Sales.css";

const PRODUCTS = [
  { id: 1, product: "Coca-Cola 500ml", price: 26.5, onHand: 89, barcode: "5449000000996" },
  { id: 2, product: "Simba Chips Original", price: 14.63, onHand: 38, barcode: "6001234500028" },
  { id: 3, product: "NikNaks Cheese", price: 15, onHand: 66, barcode: "6001234500042" },
  { id: 4, product: "Lay's Salt & Vinegar", price: 20.39, onHand: 24, barcode: "6001234500073" },
  { id: 5, product: "Fanta Orange 500ml", price: 20.55, onHand: 12, barcode: "6001234500059" },
  { id: 6, product: "Sprite 500ml", price: 21.45, onHand: 55, barcode: "6001234500035" },
];

const StoreOwner_UpdateSale = () => {
  const confirm = useConfirmation();
  const navigate = useNavigate();
  const { saleId = "SAL-037" } = useParams();
  const displaySaleId = saleId.includes("S-")
    ? saleId
    : `S-20261113-${saleId.replace(/\D/g, "").padStart(3, "0")}`;
  const [cart, setCart] = useState([
    { productId: 1, qty: 3 },
    { productId: 2, qty: 1 },
  ]);
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState("Cash");
  const [received, setReceived] = useState("100.00");
  const [reason, setReason] = useState("Customer changed the quantity");
  const [updatedSale, setUpdatedSale] = useState(null);

  const total = Math.round(
    cart.reduce((sum, item) => {
      const product = PRODUCTS.find((entry) => entry.id === item.productId);
      return sum + (product?.price ?? 0) * item.qty;
    }, 0) * 100
  ) / 100;
  const change = Math.max(Math.round((Number(received) - total) * 100) / 100, 0);

  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return [];
    return PRODUCTS.filter(
      (product) =>
        product.product.toLowerCase().includes(search) ||
        product.barcode.includes(search)
    );
  }, [query]);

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
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    const confirmed = await confirm({
      variant: "primary",
      title: "Update sale?",
      question: `Are you sure you want to save the changes to sale ${displaySaleId}?`,
      confirmLabel: "Update sale",
    });
    if (!confirmed) return;

    setUpdatedSale({
      saleId: displaySaleId,
      items: cart.map((item) => {
        const product = PRODUCTS.find((entry) => entry.id === item.productId);
        return { ...product, qty: item.qty };
      }),
      total,
      payment,
      change: payment === "Cash" ? change : 0,
    });
  };

  const handleCancel = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Discard sale changes?",
      question: `Are you sure you want to leave without updating sale ${displaySaleId}?`,
      confirmLabel: "Discard changes",
    });
    if (confirmed) navigate("/store-owner/sales-history");
  };

  return (
    <div className="staff-sell-layout">
      <StoreOwnerSidebar />

      <main className="staff-sell-main update-sale-main">
        <header className="staff-sell-header">
          <h1>Update sale</h1>
          <div className="staff-sell-header-actions">
            <span className="staff-sell-sync">Synced 2 min ago</span>
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu
              name="Sipho Dlamini"
              role="Store owner"
              accountPath="/store-owner/profile"
            />
          </div>
        </header>

        <Link className="update-sale-back" to="/store-owner/sales-history">
          ← Back to sales history
        </Link>

        <div className="update-sale-notice">
          You are editing sale {displaySaleId}, made on 13 Nov 2026 at 16:42 by Lindiwe Ngcobo.
        </div>

        <form className="staff-sell-grid" onSubmit={handleUpdate}>
          <section className="staff-sell-card staff-sell-products">
            <div className="staff-sell-card-heading">
              <h2>Sale items</h2>
              <span>{cart.reduce((sum, item) => sum + item.qty, 0)} items</span>
            </div>

            <div className="staff-sell-ready">
              <span aria-hidden="true"></span>
              Ready to scan. Scan a product to add it to this sale.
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
                <span>{product.product}</span>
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
                  {cart.map((item) => {
                    const product = PRODUCTS.find((entry) => entry.id === item.productId);
                    return (
                      <tr key={item.productId}>
                        <td><strong>{product.product}</strong></td>
                        <td>{product.barcode}</td>
                        <td>
                          <div className="staff-sell-quantity">
                            <button type="button" aria-label={`Remove one ${product.product}`} onClick={() => changeQuantity(product.id, -1)}>−</button>
                            <span>{item.qty}</span>
                            <button type="button" aria-label={`Add one ${product.product}`} onClick={() => changeQuantity(product.id, 1)}>+</button>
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
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="staff-sell-card staff-sell-current update-sale-payment">
            <h2>Payment</h2>
            <div className="update-sale-new-total">
              <span>New total</span>
              <strong>{formatRand(total)}</strong>
              <small>Was R67.63</small>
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

            <p className="update-sale-note">Saving creates a new receipt. The original stays in the history.</p>

            <button type="submit" className="staff-sell-button staff-sell-complete update-sale-submit" disabled={!reason || !cart.length}>
              Update sale
            </button>
            <button type="button" className="staff-sell-button staff-sell-clear" onClick={handleCancel}>
              Cancel
            </button>
          </section>
        </form>
      </main>

      {updatedSale && (
        <PopupShell
          title="Sale updated"
          onClose={() => navigate("/store-owner/sales-history")}
        >
          <div className="sale-updated-receipt">
            <div className="sale-updated-row">
              <span>Sale ID</span>
              <strong>{updatedSale.saleId}</strong>
            </div>
            <div className="sale-updated-products">
              <span>Products sold</span>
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
              <span>Total</span>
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
              <span>Cashier</span>
              <strong>LN-001</strong>
            </div>
            <div className="sale-updated-row">
              <span>Sold</span>
              <strong>13 Nov 2026, 16:42</strong>
            </div>
            <div className="sale-updated-row">
              <span>Updated</span>
              <strong>13 Nov 2026, 17:05</strong>
            </div>
            {updatedSale.payment === "Cash" && (
              <p className="sale-updated-note">Change shows only for cash sales.</p>
            )}
            <button
              type="button"
              className="sale-updated-back"
              onClick={() => navigate("/store-owner/sales-history")}
            >
              Back to sales history
            </button>
          </div>
        </PopupShell>
      )}
    </div>
  );
};

export default StoreOwner_UpdateSale;
