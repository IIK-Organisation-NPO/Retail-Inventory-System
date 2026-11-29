const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { verifyToken } = require('../middleware/authMiddleware');

// --- Registration ---
router.post('/register/owner', authController.registerOwner);
router.post('/register/supplier', authController.registerSupplier);

// --- Login ---
router.post('/login', authController.login);

// --- Email Verification ---
router.post('/verify-email', authController.verifyEmail);
router.post('/resend-otp', authController.resendOTP); // <-- NEW ROUTE

// --- Forgot Password ---
router.post('/forgot-password/request-otp', authController.requestOTP);
router.post('/forgot-password/reset', authController.resetPassword);

router.post('/logout', verifyToken, authController.logout);


module.exports = router;