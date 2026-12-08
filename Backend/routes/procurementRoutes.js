const express = require('express');
const router = express.Router();
const procurementController = require('../controllers/procurementController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');

// Protect all routes in this file so only logged-in OWNERS can access them
router.use(verifyToken, authorizeRole('OWNER'));

// GET the procurement data (requests, quotes, etc.) for the dashboard
router.get('/', procurementController.getMyProcurementData);

// POST a new procurement request
router.post('/request', procurementController.createRequest);

// PUT to respond to a quote (e.g., accept or decline a supplier's quote)
router.put('/quotes/:quoteId', procurementController.respondToQuote);

module.exports = router;