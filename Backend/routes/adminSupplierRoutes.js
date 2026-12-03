const express = require('express');
const router = express.Router();
const controller = require('../controllers/adminSupplierController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');

// 'ADMIN' must match the role string in your admin tokens.
router.use(verifyToken, authorizeRole('ADMIN'));

router.get('/', controller.listSuppliers);
router.get('/:id', controller.getSupplier);
router.patch('/:id/approve', controller.approveSupplier);
router.patch('/:id/reject', controller.rejectSupplier);
router.patch('/:id/suspend', controller.suspendSupplier);
router.patch('/:id/reinstate', controller.reinstateSupplier);

module.exports = router;