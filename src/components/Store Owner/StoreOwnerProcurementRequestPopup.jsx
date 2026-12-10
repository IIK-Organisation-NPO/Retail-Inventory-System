import { useCallback, useRef, useState } from "react";
import StoreOwner_ConfirmModal from "./StoreOwner_ConfirmModal";
import StoreOwner_ScanBarcode_popup from "./StoreOwner_ScanBarcode_popup";

const PRODUCTS = [
  { id: "ace-maize-meal", product: "Ace Maize Meal 2.5kg", barcode: "6001234500066" },
  { id: "coca-cola", product: "Coca-Cola 500ml", barcode: "5449000000996" },
  { id: "sprite", product: "Sprite 500ml", barcode: "5449000014535" },
  { id: "fanta", product: "Fanta Orange 500ml", barcode: "5449000050205" },
  { id: "white-star", product: "White Star Maize Meal 2.5kg" },
  { id: "sunflower-oil", product: "Sunflower oil 5L" },
  { id: "rice", product: "Rice 5kg" },
  { id: "sasko-bread", product: "Sasko Premium Bread" },
];

const SCAN_PRODUCTS = PRODUCTS.map((product) => ({
  ...product,
  onHand: Number.MAX_SAFE_INTEGER,
}));

const createEmptyItem = (key) => ({
  key,
  search: "",
  productId: "",
  quantity: "",
});

const StoreOwnerProcurementRequestPopup = ({ onClose, onSave }) => {
  const rowKey = useRef(2);
  const [items, setItems] = useState([createEmptyItem(0), createEmptyItem(1)]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [showScanner, setShowScanner] = useState(false);

  const closeConfirmation = useCallback(() => setConfirmation(null), []);
  const requestClose = () => setConfirmation("cancel");

  const updateItem = (key, updates) => {
    setItems((current) => current.map((item) => (
      item.key === key ? { ...item, ...updates } : item
    )));
    setError("");
  };

  const selectProduct = (key, productId) => {
    const product = PRODUCTS.find((entry) => entry.id === productId);
    updateItem(key, {
      productId,
      search: product?.product ?? "",
    });
  };

  const handleSearch = (item, value) => {
    const barcodeMatch = PRODUCTS.find((product) => product.barcode && product.barcode === value.trim());
    updateItem(item.key, {
      search: value,
      productId: barcodeMatch?.id ?? "",
    });
  };

  const handleSearchKeyDown = (event, item) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const query = item.search.trim().toLowerCase();
    const match = PRODUCTS.find((product) =>
      product.barcode === item.search.trim() || product.product.toLowerCase() === query
    );
    if (!match) {
      setError("No product matches that name or barcode.");
      return;
    }
    selectProduct(item.key, match.id);
  };

  const addItem = () => {
    const newItem = createEmptyItem(rowKey.current++);
    setItems((current) => [...current, newItem]);
  };

  const removeItem = (key) => {
    const replacement = createEmptyItem(rowKey.current++);
    setItems((current) => {
      const remaining = current.filter((item) => item.key !== key);
      return remaining.length > 0 ? remaining : [replacement];
    });
    setError("");
  };

  const addScannedItems = (scannedItems) => {
    setItems((current) => {
      let next = [...current];
      scannedItems.forEach(({ productId, qty }) => {
        const existingIndex = next.findIndex((item) => item.productId === productId);
        if (existingIndex >= 0) {
          const existing = next[existingIndex];
          next[existingIndex] = {
            ...existing,
            quantity: String((Number(existing.quantity) || 0) + qty),
          };
          return;
        }

        const product = PRODUCTS.find((entry) => entry.id === productId);
        if (!product) return;
        const emptyIndex = next.findIndex((item) => !item.productId && !item.quantity);
        const scannedItem = {
          key: `scan-${productId}`,
          search: product.product,
          productId,
          quantity: String(qty),
        };
        if (emptyIndex >= 0) next[emptyIndex] = scannedItem;
        else next = [...next, scannedItem];
      });
      return next;
    });
    setShowScanner(false);
    setError("");
  };

  const buildRequest = () => {
    const selectedItems = items
      .filter((item) => item.productId || item.search.trim() || item.quantity.trim())
      .map((item) => {
        const product = PRODUCTS.find((entry) => entry.id === item.productId);
        return {
          product: product?.product ?? "",
          quantity: Number(item.quantity),
        };
      });

    if (selectedItems.length === 0) {
      setError("Add at least one product to your request.");
      return;
    }

    if (selectedItems.some((item) => !item.product || !Number.isInteger(item.quantity) || item.quantity < 1)) {
      setError("Choose a product and enter a whole-number quantity for each row.");
      return;
    }

    const isProductList = selectedItems.length > 1;
    const products = selectedItems.map((item) => item.product);
    const request = {
      id: Date.now(),
      product: isProductList ? `Product list (${selectedItems.length})` : products[0],
      quantity: isProductList ? selectedItems.length : selectedItems[0].quantity,
      unit: "unit",
      quantityLabel: isProductList
        ? `${selectedItems.length} line items`
        : `${selectedItems[0].quantity} unit`,
      closes: "In 7 days",
      status: "Pending",
      supplierResponses: 0,
      note: note.trim(),
    };

    if (isProductList) {
      request.products = products;
      request.items = selectedItems.map((item) => ({
        product: item.product,
        category: "Other",
        quantity: `${item.quantity} unit`,
        responses: 0,
        status: "Open",
      }));
    }

    setError("");
    setPendingRequest(request);
    setConfirmation("save");
  };

  const submitRequest = (event) => {
    event.preventDefault();
    buildRequest();
  };

  const confirmSave = useCallback(() => {
    if (!pendingRequest) return;
    const saved = onSave(pendingRequest);
    if (!saved) {
      setError("Could not save your request. Please try again.");
      setConfirmation(null);
      return;
    }

    setConfirmation(null);
    onClose();
  }, [onClose, onSave, pendingRequest]);

  const confirmCancel = useCallback(() => {
    setConfirmation(null);
    onClose();
  }, [onClose]);

  if (showScanner) {
    return (
      <StoreOwner_ScanBarcode_popup
        products={SCAN_PRODUCTS}
        qtyInSale={() => 0}
        onDone={addScannedItems}
        onCancel={() => setShowScanner(false)}
      />
    );
  }

  return (
    <div
      className="procurement-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section
        className="procurement-modal procurement-request-create-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-procurement-title"
      >
        <div className="procurement-modal-heading">
          <h2 id="new-procurement-title">Create procurement request</h2>
          <button type="button" className="procurement-close" aria-label="Close" onClick={requestClose}>×</button>
        </div>
        <p className="procurement-modal-description">
          Add products and quantities. Suppliers receive the products together as one request list.
        </p>

        <form onSubmit={submitRequest} className="procurement-request-form" noValidate>
          <div className="procurement-request-items">
            {items.map((item) => {
              const search = item.search.trim().toLowerCase();
              const matchingProducts = PRODUCTS.filter((product) =>
                !search
                || product.product.toLowerCase().includes(search)
                || product.barcode?.includes(search)
              );

              return (
                <div className="procurement-request-line" key={item.key}>
                  <label className="procurement-request-search">
                    <span>Search product name or barcode</span>
                    <input
                      type="search"
                      value={item.search}
                      onChange={(event) => handleSearch(item, event.target.value)}
                      onKeyDown={(event) => handleSearchKeyDown(event, item)}
                      placeholder="Type a product name or barcode"
                      autoComplete="off"
                    />
                  </label>
                  <div className="procurement-request-line-fields">
                    <label className="procurement-request-product">
                      <span className="procurement-visually-hidden">Select a product</span>
                      <select
                        value={item.productId}
                        onChange={(event) => selectProduct(item.key, event.target.value)}
                        required={Boolean(item.search.trim() || item.quantity)}
                      >
                        <option value="">Select a product</option>
                        {matchingProducts.map((product) => (
                          <option key={product.id} value={product.id}>{product.product}</option>
                        ))}
                      </select>
                    </label>
                    <label className="procurement-request-quantity">
                      <span>Quantity</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={item.quantity}
                        onChange={(event) => updateItem(item.key, { quantity: event.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      className="procurement-request-remove"
                      onClick={() => removeItem(item.key)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <button type="button" className="procurement-request-add" onClick={addItem}>
            + Add another product
          </button>
          <button type="button" className="procurement-request-scan" onClick={() => setShowScanner(true)}>
            Scan barcodes
          </button>

          <label className="procurement-request-note">
            <span>Note for suppliers (optional)</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows="3" />
          </label>

          {error && <p className="procurement-request-error" role="alert">{error}</p>}
          <div className="procurement-request-actions">
            <button type="submit" className="so-btn so-btn-primary">Submit request</button>
            <button type="button" className="so-btn so-btn-outline" onClick={requestClose}>Cancel</button>
          </div>
        </form>
      </section>

      {confirmation === "cancel" && (
        <StoreOwner_ConfirmModal
          variant="danger"
          title="Discard request?"
          question="Are you sure you want to cancel this procurement request? Any information entered will be lost."
          confirmLabel="Yes, discard"
          cancelLabel="Keep editing"
          onConfirm={confirmCancel}
          onCancel={closeConfirmation}
        />
      )}
      {confirmation === "save" && pendingRequest && (
        <StoreOwner_ConfirmModal
          variant="primary"
          title="Submit request?"
          question={`Are you sure you want to submit a request for ${pendingRequest.product}?`}
          confirmLabel="Yes, submit"
          cancelLabel="Keep editing"
          onConfirm={confirmSave}
          onCancel={closeConfirmation}
        />
      )}
    </div>
  );
};

export default StoreOwnerProcurementRequestPopup;
