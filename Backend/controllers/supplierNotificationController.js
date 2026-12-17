// Backend/controllers/supplierNotificationController.js
// Supplier-side notifications. Separate from the owner/staff notificationController.js,
// which is left untouched. Every query is limited to the logged-in supplier's own rows.
const db = require('../config/db');

// GET /api/supplier/notifications
exports.list = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT NotificationID, Title, Message, NotificationType, IsRead, CreatedAt
         FROM notifications
        WHERE SupplierID = ?
        ORDER BY CreatedAt DESC, NotificationID DESC
        LIMIT 200`,
      [req.user.id]
    );

    const [[supplier]] = await db.query(
      'SELECT CompanyName FROM supplier WHERE SupplierID = ?',
      [req.user.id]
    );

    const notifications = rows.map((r) => ({
      id: r.NotificationID,
      type: r.NotificationType,
      title: r.Title,
      message: r.Message,
      read: Boolean(r.IsRead),
      createdAt: r.CreatedAt,
    }));

    return res.status(200).json({
      companyName: supplier ? supplier.CompanyName : '',
      unreadCount: notifications.filter((n) => !n.read).length,
      notifications,
    });
  } catch (err) {
    console.error('SUPPLIER NOTIFICATIONS LIST ERROR:', err);
    return res.status(500).json({ message: 'Could not load your notifications.' });
  }
};

// PATCH /api/supplier/notifications/:id/read
exports.markAsRead = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'A valid notification id is required.' });
  }

  try {
    const [result] = await db.query(
      'UPDATE notifications SET IsRead = 1 WHERE NotificationID = ? AND SupplierID = ?',
      [id, req.user.id]
    );

    if (result.affectedRows === 0) {
      // Either it is not this supplier's notification or it does not exist
      const [[exists]] = await db.query(
        'SELECT NotificationID FROM notifications WHERE NotificationID = ? AND SupplierID = ?',
        [id, req.user.id]
      );
      if (!exists) return res.status(404).json({ message: 'Notification not found.' });
    }
    return res.status(200).json({ message: 'Notification marked as read.' });
  } catch (err) {
    console.error('SUPPLIER NOTIFICATION READ ERROR:', err);
    return res.status(500).json({ message: 'Could not update the notification.' });
  }
};

// PATCH /api/supplier/notifications/read-all
exports.markAllAsRead = async (req, res) => {
  try {
    await db.query(
      'UPDATE notifications SET IsRead = 1 WHERE SupplierID = ? AND IsRead = 0',
      [req.user.id]
    );
    return res.status(200).json({ message: 'All notifications marked as read.' });
  } catch (err) {
    console.error('SUPPLIER NOTIFICATIONS READ ALL ERROR:', err);
    return res.status(500).json({ message: 'Could not update your notifications.' });
  }
};