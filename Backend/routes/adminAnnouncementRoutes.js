const express = require('express');
const router = express.Router();
const { verifyToken, authorizeRole } = require('../middleware/authMiddleware');
const {
  listAnnouncements,
  createAnnouncement,
} = require('../controllers/adminAnnouncementController');

router.use(verifyToken, authorizeRole('ADMIN'));
router.get('/', listAnnouncements);
router.post('/', createAnnouncement);

module.exports = router;
