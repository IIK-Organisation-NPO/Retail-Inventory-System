const express = require('express');
const router = express.Router();
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');
const {
  getAdminDashboard,
  getSidebarCounts,
} = require('../controllers/adminDashboardController');

router.get('/', verifyToken, authorizeRole('ADMIN'), getAdminDashboard);
router.get('/sidebar-counts', verifyToken, authorizeRole('ADMIN'), getSidebarCounts);

module.exports = router;