import { apiFetch, apiUrl } from "../../utils/apiClient.js";
import { useMemo, useState, useEffect } from "react";
import Staff_Sidebar from "../../components/Staff/Staff_Sidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_ScanBarcode_popup from "../../components/Store Owner/StoreOwner_ScanBarcode_popup";
import StaffSaleRecordedPopup from "../../components/Staff/StaffSaleRecordedPopup";
import formatRand from "../../utils/formatRand";
import {
  createFallbackSaleReceipt,
  createSaleReceiptPdf,
} from "../../utils/downloadSaleReceipt";
import "../../Style/Staff/StaffSell.css";

const StaffSell = () => {
  // Data State
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState("");

  // Sale State
  const [cart, setCart] = useState([]);
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState("Cash");
  const [received, setReceived] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [initialScanned, setInitialScanned] = useState([]);
  const [completedSale, setCompletedSale] = useState(null);
  const [receiptError, setReceiptError] = useState("");
  const [receiptPdfUrl, setReceiptPdfUrl] = useState("");
  const [isPreparingReceipt, setIsPreparingReceipt] = useState(false);

  const storeId = localStorage.getItem("activeStoreId") || 1;
  const token = localStorage.getItem("token");
  const userName = localStorage.getItem("userName") || "Staff Member";

  // --- 1. FETCH REAL PRODUCTS FROM DB ---
  const fetchProducts = async () => {
    try {
      const headers = { "Authorization": `Bearer ${token}` };
      
      const prodRes = await apiFetch(apiUrl(`/api/products?storeId=${storeId}`), { headers });
      const data = await prodRes.json();
      
      if (prodRes.ok) {
        setProducts(data.map(p => ({
          id: p.ProductID,
          product: p.Name,
          price: Number(p.SellingPrice),
          onHand: p.OnHand,
          barcode: p.Barcode
        })));
      }

    } catch {
      setGlobalError("Failed to load products.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) fetchProducts();
  }, [storeId, token]);

  // Clear the notice message after 3 seconds
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!receiptPdfUrl) return undefined;
    return () => URL.revokeObjectURL(receiptPdfUrl);
  }, [receiptPdfUrl]);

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

  const total = Math.round(
    cart.reduce((sum, item) => {
      const product = products.find((entry) => entry.id === item.productId);
      // Use the snapshot price from the cart, fallback to current product price
      const priceToUse = item.price ?? product?.price ?? 0;
      return sum + priceToUse * item.qty;
    }, 0) * 100
  ) / 100;

  const change = received !== "" && Number(received) >= total
    ? Math.round((Number(received) - total) * 100) / 100
    : null;

  const quantityInCart = (productId) =>
    cart.find((item) => item.productId === productId)?.qty ?? 0;

  const changeQuantity = (productId, changeBy) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const currentQty = quantityInCart(productId);
    if (currentQty + changeBy > product.onHand) {
      setError(`Only ${product.onHand} of ${product.product} in stock.`);
      return;
    }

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

  // FIX 1: Save the price to the cart when adding the item
  const addProductToSale = (product) => {
    if (quantityInCart(product.id) >= product.onHand) {
      setError(`No more ${product.product} in stock.`);
      return;
    }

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
    if (payment === "Cash" && (!Number.isFinite(Number(received)) || Number(received) < total)) {
      setError(`Amount received must be at least ${formatRand(total)}.`);
      return;
    }

    setError("");

    try {
      const payload = {
        storeId: storeId,
        paymentMethod: payment,
        amountPaid: payment === "Cash" ? Number(received) : total,
        items: cart.map(item => {
          return {
            productId: item.productId,
            price: item.price, // Use the snapshot price
            quantity: item.qty
          };
        })
      };

      const response = await apiFetch(apiUrl("/api/sales"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to record sale");

      // Calculate updated stock for the success popup
      const updatedStockList = cart.map((item) => {
        const product = products.find((p) => p.id === item.productId);
        return {
          product: product.product,
          onHand: product.onHand - item.qty
        };
      });

      // Success! Show the success popup with receipt details
      const receipt = data.receipt || createFallbackSaleReceipt({
        response: data,
        storeId,
        storeName: localStorage.getItem("activeStoreName") || `Store ${storeId}`,
        recorderName: userName,
        paymentMethod: payment,
        amountPaid: payment === "Cash" ? Number(received) : total,
        items: cart.map((item) => {
          const product = products.find((entry) => entry.id === item.productId);
          const unitPrice = Number(item.price ?? product?.price ?? 0);
          return {
            productId: item.productId,
            barcode: product?.barcode || null,
            name: product?.product || `Product ${item.productId}`,
            quantity: item.qty,
            unitPrice,
          };
        }),
      });
      setCompletedSale({
        saleId: data.saleId,
        receipt,
        total: Number(receipt.total),
        payment,
        received: Number(receipt.amountPaid),
        change: Number(receipt.change),
        stockUpdated: updatedStockList, 
        recordedAt: new Date(receipt.recordedAt),
        pendingSync: Boolean(data.queuedOffline),
      });
      setReceiptError("");
      void prepareReceipt(receipt);

      // Reset cart
      setCart([]);
      setReceived("");
      
      // Refresh products to show updated stock
      fetchProducts();

    } catch (err) {
      setError(err.message);
    }
  };

  const prepareReceipt = async (receipt) => {
    setReceiptError("");
    setReceiptPdfUrl("");
    setIsPreparingReceipt(true);
    try {
      const result = await createSaleReceiptPdf(receipt);
      setReceiptPdfUrl(URL.createObjectURL(result.blob));
      if (result.warning) {
        setReceiptError(`PDF is ready, but ${result.warning.toLowerCase()}`);
      }
    } catch (receiptDownloadError) {
      setReceiptError(receiptDownloadError.message || "The receipt PDF could not be generated.");
    } finally {
      setIsPreparingReceipt(false);
    }
  };

  const clearSale = () => {
    setCart([]);
    setReceived("");
    setError("");
    setNotice("");
  };

  const addScannedProducts = (scanned) => {
    setCart((current) =>
      scanned.reduce((items, { productId, qty }) => {
        const product = products.find(p => p.id === productId);
        const existing = items.find((item) => item.productId === productId);
        
        if (existing) {
          return items.map((item) =>
            item.productId === productId ? { ...item, qty: item.qty + qty } : item
          );
        } else {
          // FIX 1 applied here too: Save price snapshot for scanned items
          return [...items, { productId, qty, price: product?.price ?? 0 }];
        }
      }, current)
    );
    setError("");
    setNotice("");
    setShowScanner(false);
    setInitialScanned([]);
  };

  const openScanner = (items = []) => {
    setInitialScanned(items);
    setShowScanner(true);
  };

  if (loading) return <div style={{ padding: '50px' }}>Loading POS...</div>;

  return (
    <div className="staff-sell-layout">
      <Staff_Sidebar />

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
          <div style={{ color: 'red', backgroundColor: '#ffebee', padding: '10px', borderRadius: '5px', marginBottom: '15px' }}>
            {globalError}
          </div>
        )}

        <div className="staff-sell-grid">
          <section className="staff-sell-card staff-sell-products">
            <h2>Products</h2>
            <div className="staff-sell-search-row">
              <input
                type="search"
                aria-label="Search products by name or barcode"
                placeholder="Search by name or barcode"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button type="button" className="staff-sell-button staff-sell-outline" onClick={() => openScanner()}>
                Scan barcode
              </button>
            </div>

            <div className="staff-sell-table-wrap">
              <table className="staff-sell-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Price</th>
                    <th>In stock</th>
                    <th aria-label="Add to sale"></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProducts.map((product) => {
                    const left = product.onHand - quantityInCart(product.id);
                    return (
                      <tr key={product.id}>
                        <td>{product.product}</td>
                        <td>{formatRand(product.price)}</td>
                        <td>
                          <span>{left}</span>
                          {left < 15 && <span className="staff-sell-low-stock">Low</span>}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="staff-sell-button staff-sell-add"
                            disabled={left <= 0}
                            onClick={() => addProductToSale(product)}
                          >
                            Add
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {visibleProducts.length === 0 && (
                    <tr>
                      <td className="staff-sell-no-results" colSpan="4">No matching products.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <form className="staff-sell-card staff-sell-current" onSubmit={handleCompleteSale}>
            <h2>Current sale</h2>

            {cart.length ? (
              <ul className="staff-sell-cart">
                {cart.map((item) => {
                  const product = products.find((entry) => entry.id === item.productId);
                  if (!product) return null;
                  return (
                    <li key={item.productId}>
                      <div className="staff-sell-cart-product">
                        <strong>{product.product}</strong>
                        <span>{formatRand(item.price ?? product.price)} each</span>
                      </div>
                      <div className="staff-sell-quantity">
                        <button
                          type="button"
                          aria-label={`Remove one ${product.product}`}
                          onClick={() => changeQuantity(product.id, -1)}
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
                    setError("");
                  }}
                >
                  {method}
                </button>
              ))}
            </div>

            {payment === "Cash" && (
              <div className="staff-sell-cash-fields">
                <label>
                  Amount received (R)
                  <input
                    type="number"
                    min={total}
                    step="0.01"
                    inputMode="decimal"
                    value={received}
                    onChange={(event) => {
                      setReceived(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                <label>
                  Change
                  <output>{change === null ? "—" : formatRand(change)}</output>
                </label>
              </div>
            )}

            {error && <p className="staff-sell-error" role="alert">{error}</p>}
            {notice && <p className="staff-sell-success" role="status">{notice}</p>}

            <button type="submit" className="staff-sell-button staff-sell-complete" disabled={!cart.length}>
              Complete sale
            </button>
            <button type="button" className="staff-sell-button staff-sell-clear" onClick={clearSale}>
              Clear sale
            </button>
          </form>
        </div>
      </main>

      {showScanner && (
        <StoreOwner_ScanBarcode_popup
          products={products}
          initialScanned={initialScanned}
          qtyInSale={quantityInCart}
          onDone={addScannedProducts}
          onCancel={() => {
            setShowScanner(false);
            setInitialScanned([]);
          }}
        />
      )}
      {completedSale && (
        <StaffSaleRecordedPopup
          sale={completedSale}
          receiptError={receiptError}
          receiptPdfUrl={receiptPdfUrl}
          isPreparingReceipt={isPreparingReceipt}
          onPrepareReceipt={() => prepareReceipt(completedSale.receipt)}
          onClose={() => {
            setCompletedSale(null);
            setReceiptError("");
            setReceiptPdfUrl("");
          }}
          onNewSale={() => {
            setCompletedSale(null);
            setReceived("");
            setError("");
            setNotice("");
            setReceiptError("");
            setReceiptPdfUrl("");
          }}
        />
      )}
    </div>
  );
};

export default StaffSell;