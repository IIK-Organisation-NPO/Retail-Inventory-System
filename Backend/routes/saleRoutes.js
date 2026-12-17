// Backend/routes/saleRoutes.js
const express = require("express");
const router = express.Router();
const saleController = require("../controllers/saleController");

const { verifyToken, authorizeRole } = require("../middleware/authMiddleware");
const checkStoreOwnership = require("../middleware/checkStoreOwnership");
const validateSale = require("../middleware/validateSale");

console.log("sale controller exports:", Object.keys(saleController));

// 1. Record a Sale
router.post(
  "/",
  verifyToken,
  authorizeRole("STAFF", "OWNER", "ADMIN"),
  checkStoreOwnership,
  validateSale,
  saleController.recordSale
);

// 2. Get Sales History
router.get(
  "/history",
  verifyToken,
  authorizeRole("STAFF", "OWNER", "ADMIN"),
  checkStoreOwnership,
  saleController.getSalesHistory
);

// 3. Get Today's Sales
router.get(
  "/today",
  verifyToken,
  authorizeRole("STAFF", "OWNER", "ADMIN"),
  checkStoreOwnership,
  saleController.getTodaySales
);

// 4. Update an existing sale (correction)
// Note: no validateSale here — updateSale validates its own body (items, reason, etc.)
router.put(
  "/:id",
  verifyToken,
  authorizeRole("STAFF", "OWNER", "ADMIN"),
  checkStoreOwnership,
  saleController.updateSale
);

module.exports = router;