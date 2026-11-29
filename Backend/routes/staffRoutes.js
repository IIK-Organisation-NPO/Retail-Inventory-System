const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staffController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');
const requireActiveStore = require('../middleware/requireActiveStore');

// ==========================================
// STAFF PROFILE ROUTES (For logged-in staff)
// ==========================================
router.get('/profile', verifyToken, authorizeRole('STAFF'), staffController.getMyProfile);
router.put('/profile', verifyToken, authorizeRole('STAFF'), staffController.updateMyProfile);

// ==========================================
// OWNER MANAGEMENT ROUTES
// ==========================================

// Get the list of available sub-roles for the dropdown (e.g., Cashier, Manager)
router.get('/roles', verifyToken, authorizeRole('OWNER'), staffController.getStaffRoles);

// Staff list (?storeId=) and add staff (storeId in the body) only work for an Approved store.
router.get('/', verifyToken, authorizeRole('OWNER'), requireActiveStore, staffController.getStaff);
router.post('/', verifyToken, authorizeRole('OWNER'), requireActiveStore, staffController.addStaff);

// Edit staff details (Name, Role, new code, etc.)
router.put('/:staffId', verifyToken, authorizeRole('OWNER'), staffController.updateStaff);

// Toggle active/disabled status
router.put('/:staffId/status', verifyToken, authorizeRole('OWNER'), staffController.toggleStaffStatus);

module.exports = router;