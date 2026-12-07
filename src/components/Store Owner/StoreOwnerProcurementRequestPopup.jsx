import { useEffect, useState } from "react";
import { fetchProcurementProducts } from "../../data/storeOwnerProcurement";

const MAX_QUANTITY = 10000;

const errorBorder = (message) => (message ? { borderColor: "#b00020" } : undefined);

const FieldError = ({ message }) =>
  message ? (
    <span role="alert" style={{ color: "#b00020", fontSize: "0.875rem" }}>{message}</span>
  ) : null;

// The server checks the same rules again.
const validate = (productId, quantity) => {
  const errors = {};
  if (!productId) errors.productId = "Choose a product.";

  const text = String(quantity).trim();
  if (!text) errors.quantity = "Enter the quantity you need.";
  else if (!/^\d+$/.test(text)) errors.quantity = "Enter a whole number, for example 24.";
  else if (Number(text) < 1) errors.quantity = "Quantity must be at least 1.";
  else if (Number(text) > MAX_QUANTITY) {
    errors.quantity = `Quantity cannot be more than ${MAX_QUANTITY.toLocaleString("en-US")}.`;
  }
  return errors;
};

const StoreOwnerProcurementRequestPopup = ({ onClose, onSave }) => {
  const [products, setProducts] = useState([]);
  const [productsError, setProductsError] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchProcurementProducts()
      .then((list) => { if (!cancelled) setProducts(list); })
      .catch((err) => { if (!cancelled) setProductsError(err.message); });
    return () => { cancelled = true; };
  }, []);

  const selectedProduct = products.find((product) => String(product.id) === String(productId));

  const clearError = (field) => setFieldErrors((current) => ({ ...current, [field]: undefined }));

  const submitRequest = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSubmitError("");

    const found = validate(productId, quantity);
    setFieldErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      await onSave({ productId: Number(productId), quantity: Number(quantity) });
      onClose();
    } catch (err) {
      const fields = err.fields || {};
      setFieldErrors(fields);
      setSubmitError(Object.keys(fields).length > 0 ? "" : err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="procurement-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="procurement-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-procurement-title"
      >
        <div className="procurement-modal-heading">
          <h2 id="new-procurement-title">New procurement request</h2>
          <button type="button" className="procurement-close" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submitRequest} className="procurement-form" noValidate>
          <label>
            Product
            <select
              value={productId}
              style={errorBorder(fieldErrors.productId)}
              aria-invalid={Boolean(fieldErrors.productId)}
              onChange={(event) => {
                setProductId(event.target.value);
                clearError("productId");
              }}
            >
              <option value="">Select a product</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>{product.name}</option>
              ))}
            </select>
            <FieldError message={fieldErrors.productId || productsError} />
          </label>
          <label>
            Quantity needed{selectedProduct?.unit ? ` (${selectedProduct.unit})` : ""}
            <input
              type="number"
              min="1"
              max={MAX_QUANTITY}
              step="1"
              value={quantity}
              style={errorBorder(fieldErrors.quantity)}
              aria-invalid={Boolean(fieldErrors.quantity)}
              onChange={(event) => {
                setQuantity(event.target.value);
                clearError("quantity");
              }}
            />
            <FieldError message={fieldErrors.quantity} />
          </label>
          <p className="procurement-modal-note">
            Your request is combined with other stores so suppliers can quote for the total. Suppliers see your store name and address only after their quote is accepted.
          </p>
          <FieldError message={submitError} />
          <div className="procurement-modal-actions">
            <button type="submit" className="so-btn so-btn-primary" disabled={saving}>
              {saving ? "Submitting..." : "Submit request"}
            </button>
            <button type="button" className="so-btn so-btn-outline" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default StoreOwnerProcurementRequestPopup;