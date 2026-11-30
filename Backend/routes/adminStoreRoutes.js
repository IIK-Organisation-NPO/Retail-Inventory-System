const express = require('express');
const router = express.Router();
const adminStoreController = require('../controllers/adminStoreController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');

// ==========================================
// STATIC ROUTES (Must go before /:storeId)
// ==========================================
router.get('/sidebar-badges', verifyToken, authorizeRole('ADMIN'), adminStoreController.getSidebarBadges);

// ==========================================
// DYNAMIC ROUTES
// ==========================================
router.get('/', verifyToken, authorizeRole('ADMIN'), adminStoreController.listStores);
router.get('/:storeId', verifyToken, authorizeRole('ADMIN'), adminStoreController.getStore);
router.put('/:storeId/status', verifyToken, authorizeRole('ADMIN'), adminStoreController.updateStoreStatus);

module.exports = router;