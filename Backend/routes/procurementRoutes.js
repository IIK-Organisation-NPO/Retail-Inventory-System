const express = require("express");
const { verifyToken, authorizeRole } = require("../middleware/authMiddleware");
const {
  listProducts,
  getOverview,
  createRequest,
  acceptQuote,
} = require("../controllers/procurementController");

const router = express.Router();

router.use(verifyToken, authorizeRole("OWNER"));

router.get("/products", listProducts);
router.get("/", getOverview);
router.post("/requests", createRequest);
router.post("/quotes/:quoteId/accept", acceptQuote);

module.exports = router;