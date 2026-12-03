import { useState } from "react";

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

  const submitRequest = (event) => {
    event.preventDefault();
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
      return;
    }

    onClose();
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
        <form onSubmit={submitRequest} className="procurement-form">
          <label>
            Product
            <select value={product} onChange={(event) => setProduct(event.target.value)}>
              {PRODUCTS.map((item) => <option key={item}>{item}</option>)}
            </select>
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
            <button type="button" className="so-btn so-btn-outline" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default StoreOwnerProcurementRequestPopup;
