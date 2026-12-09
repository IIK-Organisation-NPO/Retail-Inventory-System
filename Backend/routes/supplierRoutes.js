const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const router = express.Router();
const supplierController = require('../controllers/supplierController');
const demandController = require('../controllers/demandController');
const quotationController = require('../controllers/quotationController');
const orderController = require('../controllers/orderController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');
const requireApproved = require('../middleware/requireApprovedSupplier');
const { validateChangePassword } = require('../validators/supplierValidator');
const notificationController = require('../controllers/supplierNotificationController');
const countsController = require('../controllers/supplierCountsController');

router.use(verifyToken, authorizeRole('SUPPLIER'));

// --- logo upload (PNG/JPG, max 2 MB) ---------------------------------------
const LOGO_DIR = path.join(__dirname, '..', 'uploads', 'supplier-logos');
fs.mkdirSync(LOGO_DIR, { recursive: true });

const EXTENSIONS = { 'image/png': '.png', 'image/jpeg': '.jpg' };

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, LOGO_DIR),
    filename: (req, file, cb) =>
      cb(null, `supplier-${req.user.id}-${Date.now()}${EXTENSIONS[file.mimetype]}`),
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (EXTENSIONS[file.mimetype]) return cb(null, true);
    return cb(new Error('Logo must be a PNG or JPG image.'));
  },
});

const uploadLogo = (req, res, next) => {
  upload.single('logo')(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Logo must be 2 MB or smaller.'
        : err.message || 'Could not upload the logo.';
    return res.status(400).json({ message, errors: { logo: message } });
  });
};

// --- routes ----------------------------------------------------------------
router.get('/dashboard', supplierController.getDashboard);
router.get('/profile', supplierController.getProfile);
router.put('/profile', supplierController.updateProfile);
router.post('/resend-email-otp', supplierController.resendEmailOTP);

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

// Company registration: step 1-2 (look up the CIPC number), then submit
router.post('/verify-cipc', supplierController.verifyCipc);
router.post('/register', uploadLogo, supplierController.registerSupplier);

// Sidebar badge numbers (available to every supplier, approved or not)
router.get('/sidebar-counts', countsController.sidebarCounts);

// Demand requests and quotations (approved suppliers only)
router.get('/demand-requests', requireApproved, demandController.list);
router.post('/demand-requests/:id/quotes', requireApproved, demandController.submitQuote);

// My quotations
router.get('/quotations', requireApproved, quotationController.list);
router.get('/quotations/:id', requireApproved, quotationController.getOne);
router.patch('/quotations/:id/withdraw', requireApproved, quotationController.withdraw);

// Orders
router.get('/orders', requireApproved, orderController.list);
router.get('/orders/:id', requireApproved, orderController.getOne);
router.patch('/orders/:id/:action', requireApproved, orderController.updateStatus);

// read-all MUST come before the :id route
router.get('/notifications', notificationController.list);
router.patch('/notifications/read-all', notificationController.markAllAsRead);
router.patch('/notifications/:id/read', notificationController.markAsRead);

module.exports = router;