const express = require('express');
const router = express.Router();
const adminAnnouncementController = require('../controllers/adminAnnouncementController');
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');

router.use(verifyToken, authorizeRole('ADMIN'));

router.get('/', adminAnnouncementController.getAnnouncements);
router.post('/', adminAnnouncementController.createAnnouncement);

module.exports = router;