// Backend/routes/ownerSettingsRoutes.js
// Mounted in server.js at /api/settings
const express = require('express');
const router = express.Router();
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');
const { getSettings, saveSettings } = require('../controllers/ownerSettingsController');

router.get('/', verifyToken, authorizeRole('OWNER'), getSettings);
router.put('/', verifyToken, authorizeRole('OWNER'), saveSettings);

module.exports = router;