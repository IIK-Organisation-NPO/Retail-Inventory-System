// Backend/routes/adminSupplierRoutes.js
const express = require('express');
const router = express.Router();
const adminSupplierController = require('../controllers/adminSupplierController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');

// Protect all routes in this file to Admins only
router.use(verifyToken, authorizeRole('ADMIN'));

// GET all suppliers for the admin dashboard
router.get('/', adminSupplierController.getAllSuppliers);

// Approve, Reject, or Suspend a supplier
router.put('/:id/status', adminSupplierController.updateSupplierStatus);

module.exports = router;