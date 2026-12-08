import { useEffect, useState } from "react";

const StoreOwnerProcurementRequestPopup = ({ onClose, onSave }) => {
  const [products, setProducts] = useState([]);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const token = localStorage.getItem("token");
        const storeId = localStorage.getItem("activeStoreId") || 1;
        
        const response = await fetch(`http://localhost:5000/api/products?storeId=${storeId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to load products");
        
        setProducts(data);
        if (data.length > 0) {
          setProductId(String(data[0].ProductID));
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, []);

  const submitRequest = async (event) => {
    event.preventDefault();
    setError("");

    if (!productId) {
      setError("Please select a product.");
      return;
    }
    if (!quantity || Number(quantity) <= 0) {
      setError("Please enter a valid quantity greater than zero.");
      return;
    }

    const selectedProduct = products.find((p) => String(p.ProductID) === String(productId));

    setIsSubmitting(true);
    try {
      // Call the onSave function passed from the parent
      const saved = await onSave({
        productId: Number(productId),
        product: selectedProduct?.Name || "Product",
        quantity: Number(quantity),
        // The backend needs the unit of measure to match the request item
        unitOfMeasure: selectedProduct?.Unit || selectedProduct?.UnitName || "units",
        note: note.trim(),
      });

      if (saved === false) {
        setError("Could not save your request. Please try again.");
        return;
      }

      onClose(); // Close the modal only if successful
    } catch (err) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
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

        {loading ? (
          <p style={{ padding: "20px", textAlign: "center" }}>Loading your products...</p>
        ) : (
          <form onSubmit={submitRequest} className="procurement-form">
            <label>
              Product
              <select 
                value={productId} 
                onChange={(event) => setProductId(event.target.value)}
                required
              >
                {products.length === 0 ? (
                  <option value="">No products found in your catalogue</option>
                ) : (
                  products.map((item) => (
                    <option key={item.ProductID} value={item.ProductID}>
                      {item.Name} {item.OnHand !== undefined ? `(${item.OnHand} in stock)` : ""}
                    </option>
                  ))
                )}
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
              <textarea 
                value={note} 
                onChange={(event) => setNote(event.target.value)} 
                rows="2" 
              />
            </label>
            <p className="procurement-modal-note">
              Your request is combined with other stores so suppliers can quote for the total. Suppliers see your store name and address only after their quote is accepted.
            </p>
            {error && <p className="procurement-request-error" role="alert">{error}</p>}
            <div className="procurement-modal-actions">
              <button type="submit" className="so-btn so-btn-primary" disabled={isSubmitting || products.length === 0}>
                {isSubmitting ? "Submitting..." : "Submit request"}
              </button>
              <button type="button" className="so-btn so-btn-outline" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

export default StoreOwnerProcurementRequestPopup;