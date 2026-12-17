const MAX_QUANTITY = 10000;
const FULFILLMENT_METHODS = ["Delivery", "Collection"];

// Returns { errors: { field: message }, values }
const validateRequestInput = (body = {}) => {
  const errors = {};

  const productText = String(body.productId ?? "").trim();
  const productId = Number(productText);
  if (!productText) errors.productId = "Choose a product.";
  else if (!Number.isInteger(productId) || productId < 1) {
    errors.productId = "Choose a product from the list.";
  }

  const quantityText = String(body.quantity ?? "").trim();
  let quantity = null;
  if (!quantityText) errors.quantity = "Enter the quantity you need.";
  else if (!/^\d+$/.test(quantityText)) errors.quantity = "Enter a whole number, for example 24.";
  else {
    quantity = Number(quantityText);
    if (quantity < 1) errors.quantity = "Quantity must be at least 1.";
    else if (quantity > MAX_QUANTITY) {
      errors.quantity = `Quantity cannot be more than ${MAX_QUANTITY.toLocaleString("en-US")}.`;
    }
  }

  return { errors, values: { productId, quantity } };
};

const validateAcceptInput = (body = {}) => {
  const errors = {};

  if (!FULFILLMENT_METHODS.includes(body.fulfillmentMethod)) {
    errors.fulfillmentMethod = "Choose delivery or collection.";
  }
  if (body.confirmed !== true) errors.confirmed = "Tick the box to confirm your order.";

  return { errors, values: { fulfillmentMethod: body.fulfillmentMethod } };
};

module.exports = { MAX_QUANTITY, FULFILLMENT_METHODS, validateRequestInput, validateAcceptInput };