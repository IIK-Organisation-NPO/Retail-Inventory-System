// Backend/routes/ownerSidebarRoutes.js
const express = require("express");
const router = express.Router();
const { verifyToken, authorizeRole } = require("../middleware/authMiddleware");
const { getSidebarCounts } = require("../controllers/ownerSidebarController");

// GET /api/owner/sidebar-counts?storeId=4
router.get("/sidebar-counts", verifyToken, authorizeRole("OWNER"), getSidebarCounts);

module.exports = router;