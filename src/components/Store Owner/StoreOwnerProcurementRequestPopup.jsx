// src/components/Store Owner/StoreOwnerProcurementRequestPopup.jsx
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchProcurementProducts, getActiveStoreId } from "../../data/storeOwnerProcurement";
import StoreOwner_ConfirmModal from "./StoreOwner_ConfirmModal";
import StoreOwner_ScanBarcode_popup from "./StoreOwner_ScanBarcode_popup";

const ERROR_COLOR = "#d32f2f";

const fieldErrorStyle = {
  color: ERROR_COLOR,
  margin: "4px 0 0",
  fontSize: "0.85rem",
};

const errorBorder = (hasError) => (hasError ? { borderColor: ERROR_COLOR } : undefined);

const createEmptyItem = (key) => ({
  key,
  search: "",
  productId: "",
  quantity: "",
});

// Normalise whatever shape the server sends into the field names the form uses.
// `label` is the name with its unit ("Fanta Orange drink · 2l"), so products
// that share a name can be told apart.
const normaliseProduct = (p) => {
  const product = p.name ?? p.product ?? p.ProductName ?? "";
  const unit = p.unit ?? p.UnitName ?? "";
  return {
    id: String(p.id ?? p.productId ?? p.ProductID),
    product,
    unit,
    label: unit ? `${product} · ${unit}` : product,
    barcode: p.barcode ?? p.Barcode ?? "",
  };
};

const StoreOwnerProcurementRequestPopup = ({ onClose, onSave }) => {
  const storeId = getActiveStoreId();
  const rowKey = useRef(2);
  const [items, setItems] = useState([createEmptyItem(0), createEmptyItem(1)]);
  const [note, setNote] = useState("");
  const [rowErrors, setRowErrors] = useState({}); // { [rowKey]: { search, product, quantity } }
  const [error, setError] = useState(""); // form-level / save errors
  const [confirmation, setConfirmation] = useState(null);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [showScanner, setShowScanner] = useState(false);

  // Products come from the server only, and only the ones that exist in the active store.
  // The old static demo list used fake ids ("coca-cola", "rice") that the backend
  // cannot match to real products.
  const [catalogue, setCatalogue] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchProcurementProducts(storeId)
      .then((list) => {
        if (cancelled) return;
        setCatalogue(Array.isArray(list) ? list.map(normaliseProduct) : []);
        setLoadingProducts(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setProductsError(err?.message || "Could not load products.");
        setLoadingProducts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const closeConfirmation = useCallback(() => setConfirmation(null), []);
  const requestClose = () => setConfirmation("cancel");

  const clearRowError = (key, fields) => {
    setRowErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current[key] };
      fields.forEach((field) => delete next[field]);
      const copy = { ...current };
      if (Object.keys(next).length === 0) delete copy[key];
      else copy[key] = next;
      return copy;
    });
  };

  const setRowError = (key, field, message) => {
    setRowErrors((current) => ({
      ...current,
      [key]: { ...(current[key] || {}), [field]: message },
    }));
  };

  const updateItem = (key, updates) => {
    setItems((current) => current.map((item) => (
      item.key === key ? { ...item, ...updates } : item
    )));
    setError("");
  };

  const selectProduct = (key, productId) => {
    const product = catalogue.find((entry) => entry.id === productId);
    updateItem(key, {
      productId,
      search: product?.label ?? "",
    });
    clearRowError(key, ["search", "product"]);
  };

  const handleSearch = (item, value) => {
    const barcodeMatch = catalogue.find(
      (product) => product.barcode && product.barcode === value.trim()
    );
    updateItem(item.key, {
      search: value,
      productId: barcodeMatch?.id ?? "",
    });
    clearRowError(item.key, ["search", "product"]);
  };

  const handleSearchKeyDown = (event, item) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const typed = item.search.trim();
    const query = typed.toLowerCase();

    // A barcode or the full "name · unit" label points at one product.
    // A bare name can point at several products that only differ by unit.
    const matches = catalogue.filter((product) =>
      (product.barcode && product.barcode === typed)
      || product.label.toLowerCase() === query
      || product.product.toLowerCase() === query
    );

    if (matches.length === 0) {
      setRowError(item.key, "search", "No product in this store matches that name or barcode.");
      return;
    }
    if (matches.length > 1) {
      setRowError(item.key, "search", "More than one product has that name. Choose the unit from the list.");
      return;
    }
    selectProduct(item.key, matches[0].id);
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
    clearRowError(key, ["search", "product", "quantity"]);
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

        const product = catalogue.find((entry) => entry.id === productId);
        if (!product) return;
        const emptyIndex = next.findIndex((item) => !item.productId && !item.quantity);
        const scannedItem = {
          key: `scan-${productId}`,
          search: product.label,
          productId,
          quantity: String(qty),
        };
        if (emptyIndex >= 0) next[emptyIndex] = scannedItem;
        else next = [...next, scannedItem];
      });
      return next;
    });
    setShowScanner(false);
    setRowErrors({});
    setError("");
  };

  const buildRequest = () => {
    const filledRows = items.filter(
      (item) => item.productId || item.search.trim() || String(item.quantity).trim()
    );

    // 1. Nothing entered at all
    if (filledRows.length === 0) {
      const firstKey = items[0]?.key;
      setRowErrors(
        firstKey !== undefined ? { [firstKey]: { product: "Select a product." } } : {}
      );
      setError("Add at least one product to your request.");
      return;
    }

    // 2. Per-row validation, with the message shown under the field
    const nextErrors = {};
    filledRows.forEach((item) => {
      const rowProblems = {};
      const product = catalogue.find((entry) => entry.id === item.productId);
      const quantity = Number(item.quantity);

      if (!product) rowProblems.product = "Choose a product from the list.";
      if (!Number.isInteger(quantity) || quantity < 1) {
        rowProblems.quantity = "Enter a whole number of 1 or more.";
      }
      if (Object.keys(rowProblems).length > 0) nextErrors[item.key] = rowProblems;
    });

    if (Object.keys(nextErrors).length > 0) {
      setRowErrors(nextErrors);
      setError("");
      return;
    }

    const selectedItems = filledRows.map((item) => {
      const product = catalogue.find((entry) => entry.id === item.productId);
      const numericId = Number(item.productId);
      return {
        productId: Number.isFinite(numericId) ? numericId : item.productId,
        product: product.label,
        quantity: Number(item.quantity),
      };
    });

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
      // Raw line items so the backend can persist each product.
      rawItems: selectedItems.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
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

    setRowErrors({});
    setError("");
    setPendingRequest(request);
    setConfirmation("save");
  };

  const submitRequest = (event) => {
    event.preventDefault();
    buildRequest();
  };

  // Show each backend rejection under its own row and drop rows that were saved,
  // so submitting again never repeats a product that already went through.
  const applySaveFailures = (err) => {
    const savedIds = new Set((err.savedProductIds || []).map(String));
    const failures = err.failures || [];
    const nextErrors = {};

    items.forEach((item) => {
      const failure = failures.find((f) => String(f.productId) === String(item.productId));
      if (!failure) return;
      const rowProblems = {};
      if (failure.fields?.quantity) rowProblems.quantity = failure.fields.quantity;
      if (failure.fields?.productId || !failure.fields?.quantity) {
        rowProblems.product = failure.fields?.productId || failure.message;
      }
      nextErrors[item.key] = rowProblems;
    });

    if (savedIds.size > 0) {
      const replacement = createEmptyItem(rowKey.current++);
      setItems((current) => {
        const remaining = current.filter((item) => !savedIds.has(String(item.productId)));
        return remaining.length > 0 ? remaining : [replacement];
      });
    }
    setRowErrors(nextErrors);
    setError(failures.length > 0 && savedIds.size === 0 ? "" : err.message);
  };

  // onSave may be sync or async; handle both.
  const confirmSave = useCallback(async () => {
    if (!pendingRequest) return;
    try {
      const saved = await onSave(pendingRequest);
      if (saved === false) {
        setError("Could not save your request. Please try again.");
        setConfirmation(null);
        return;
      }
      setConfirmation(null);
      onClose();
    } catch (err) {
      setConfirmation(null);
      if (
        (Array.isArray(err?.failures) && err.failures.length > 0)
        || (Array.isArray(err?.savedProductIds) && err.savedProductIds.length > 0)
      ) {
        applySaveFailures(err);
        return;
      }
      setError(err?.message || "Could not save your request. Please try again.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, onSave, pendingRequest, items]);

  const confirmCancel = useCallback(() => {
    setConfirmation(null);
    onClose();
  }, [onClose]);

  if (showScanner) {
    // The scanner shows `product`, so give it the name with its unit
    const scanProducts = catalogue.map((product) => ({
      ...product,
      product: product.label,
      onHand: Number.MAX_SAFE_INTEGER,
    }));
    return (
      <StoreOwner_ScanBarcode_popup
        products={scanProducts}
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
        if (event.target === event.currentTarget && !confirmation) requestClose();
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
              const matchingProducts = catalogue.filter((product) =>
                !search
                || product.label.toLowerCase().includes(search)
                || product.barcode?.includes(search)
              );
              const errors = rowErrors[item.key] || {};

              return (
                <div className="procurement-request-line" key={item.key}>
                  <label className="procurement-request-search">
                    <span>Search product name, unit or barcode</span>
                    <input
                      type="search"
                      value={item.search}
                      onChange={(event) => handleSearch(item, event.target.value)}
                      onKeyDown={(event) => handleSearchKeyDown(event, item)}
                      placeholder="Type a product name or barcode"
                      autoComplete="off"
                      style={errorBorder(Boolean(errors.search))}
                    />
                    {errors.search && (
                      <p className="procurement-field-error" role="alert" style={fieldErrorStyle}>
                        {errors.search}
                      </p>
                    )}
                  </label>
                  <div className="procurement-request-line-fields">
                    <label className="procurement-request-product">
                      <span className="procurement-visually-hidden">Select a product</span>
                      <select
                        value={item.productId}
                        onChange={(event) => selectProduct(item.key, event.target.value)}
                        disabled={loadingProducts}
                        style={errorBorder(Boolean(errors.product))}
                      >
                        <option value="">
                          {loadingProducts ? "Loading products..." : "Select a product"}
                        </option>
                        {matchingProducts.map((product) => (
                          <option key={product.id} value={product.id}>{product.label}</option>
                        ))}
                      </select>
                      {errors.product && (
                        <p className="procurement-field-error" role="alert" style={fieldErrorStyle}>
                          {errors.product}
                        </p>
                      )}
                    </label>
                    <label className="procurement-request-quantity">
                      <span>Quantity</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={item.quantity}
                        onChange={(event) => {
                          updateItem(item.key, { quantity: event.target.value });
                          clearRowError(item.key, ["quantity"]);
                        }}
                        style={errorBorder(Boolean(errors.quantity))}
                      />
                      {errors.quantity && (
                        <p className="procurement-field-error" role="alert" style={fieldErrorStyle}>
                          {errors.quantity}
                        </p>
                      )}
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

          {!loadingProducts && !productsError && catalogue.length === 0 && (
            <p className="procurement-field-error" role="alert" style={fieldErrorStyle}>
              This store has no products yet. Add products to this store before creating a request.
            </p>
          )}

          <button type="button" className="procurement-request-add" onClick={addItem}>
            + Add another product
          </button>
          <button
            type="button"
            className="procurement-request-scan"
            onClick={() => setShowScanner(true)}
            disabled={loadingProducts || catalogue.length === 0}
          >
            Scan barcodes
          </button>

          <label className="procurement-request-note">
            <span>Note for suppliers (optional)</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows="3" />
          </label>

          {productsError && (
            <p className="procurement-field-error" role="alert" style={fieldErrorStyle}>
              {productsError}
            </p>
          )}
          {error && (
            <p className="procurement-field-error" role="alert" style={fieldErrorStyle}>
              {error}
            </p>
          )}
          <div className="procurement-request-actions">
            <button
              type="submit"
              className="so-btn so-btn-primary"
              disabled={loadingProducts}
            >
              Submit request
            </button>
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