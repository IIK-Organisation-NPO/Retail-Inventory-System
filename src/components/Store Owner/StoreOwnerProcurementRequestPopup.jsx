import { useCallback, useState } from "react";
import StoreOwner_ConfirmModal from "./StoreOwner_ConfirmModal";

const PRODUCTS = [
  "Ace Maize Meal 2.5kg",
  "Coca-Cola 500ml",
  "Sprite 500ml",
  "Fanta Orange 500ml",
  "White Star Maize Meal 2.5kg",
  "Sunflower oil 5L",
  "Rice 5kg",
  "Sasko Premium Bread",
];

const StoreOwnerProcurementRequestPopup = ({ onClose, onSave }) => {
  const [product, setProduct] = useState(PRODUCTS[0]);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);

  const closeConfirmation = useCallback(() => setConfirmation(null), []);

  const requestClose = () => setConfirmation("cancel");

  const submitRequest = (event) => {
    event.preventDefault();
    if (!PRODUCTS.includes(product)) {
      setError("Select a product from the suggestions.");
      return;
    }

    setConfirmation("save");
  };

  const confirmSave = useCallback(() => {
    const saved = onSave({
      id: Date.now(),
      product,
      quantity: Number(quantity),
      closes: "In 7 days",
      status: "Pending",
      note: note.trim(),
    });

    if (!saved) {
      setError("Could not save your request. Please try again.");
      setConfirmation(null);
      return;
    }

    setConfirmation(null);
    onClose();
  }, [note, onClose, onSave, product, quantity]);

  const confirmCancel = useCallback(() => {
    setConfirmation(null);
    onClose();
  }, [onClose]);

  return (
    <div
      className="procurement-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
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
          <button type="button" className="procurement-close" aria-label="Close" onClick={requestClose}>×</button>
        </div>
        <form onSubmit={submitRequest} className="procurement-form">
          <label>
            Product
            <input
              type="text"
              list="procurement-product-options"
              value={product}
              onChange={(event) => {
                setProduct(event.target.value);
                setError("");
              }}
              placeholder="Search or select a product"
              autoComplete="off"
              required
            />
            <datalist id="procurement-product-options">
              {PRODUCTS.map((item) => <option key={item} value={item} />)}
            </datalist>
          </label>
          <label>
            Quantity needed
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </label>
          <label>
            Note (optional)
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows="2" />
          </label>
          <p className="procurement-modal-note">
            Your request is combined with other stores so suppliers can quote for the total. Suppliers see your store name and address only after their quote is accepted.
          </p>
          {error && <p className="procurement-request-error" role="alert">{error}</p>}
          <div className="procurement-modal-actions">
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
      {confirmation === "save" && (
        <StoreOwner_ConfirmModal
          variant="primary"
          title="Submit request?"
          question={`Are you sure you want to submit a request for ${product}?`}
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
