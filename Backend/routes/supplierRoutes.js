const express = require('express');
const router = express.Router();
const supplierController = require('../controllers/supplierController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');
const { validateChangePassword } = require('../validators/supplierValidator');

router.use(verifyToken, authorizeRole('SUPPLIER'));

router.get('/dashboard', supplierController.getDashboard);
router.get('/orders', supplierController.getOrders);
router.put('/orders/:orderId/confirm', supplierController.confirmOrder);
router.put('/orders/:orderId/decline', supplierController.declineOrder);
router.get('/profile', supplierController.getProfile);
router.get('/logo', supplierController.getLogo);
router.put('/profile', supplierController.updateProfile);
router.post('/resend-email-otp', supplierController.resendEmailOTP);
router.get('/demand-requests', supplierController.getDemandRequests);
router.post('/quotes', supplierController.submitQuote);
router.get('/quotations', supplierController.getMyQuotes); 


router.put(
  '/change-password',
  (req, res, next) => {
    const { errors, cleaned } = validateChangePassword(req.body || {});
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: 'Validation failed.', errors });
    }
    req.body = cleaned;
    next();
  },
  supplierController.changePassword
);

router.get('/company-profile', supplierController.getCompanyProfile);
router.put('/company-profile', supplierController.updateCompanyProfile);

// NEW: CIPC and Registration routes
router.post('/verify-cipc', supplierController.verifyCipc);
router.post('/register', supplierController.registerSupplier);

// Settings
router.get('/settings', supplierController.getNotificationPreferences);
router.put('/settings', supplierController.updateNotificationPreferences);

// Notifications
router.get('/notifications', supplierController.getNotifications);
router.put('/notifications/read-all', supplierController.markAllNotificationsAsRead);
router.put('/notifications/:id/read', supplierController.markNotificationAsRead);

module.exports = router;