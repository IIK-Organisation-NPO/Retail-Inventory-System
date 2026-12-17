// Backend/controllers/notificationController.js
const db = require('../config/db');
const {
  getNotificationColumns,
  syncLowStockNotifications,
} = require('../services/ownerNotificationService');

// Works whether config/db exports a callback pool or a promise pool
const pool = typeof db.promise === 'function' ? db.promise() : db;

// Saved notification settings are stored as hidden rows whose Title starts with SETTING:
// Never show or count them.
const NOT_A_SETTING = "(Title IS NULL OR Title NOT LIKE 'SETTING:%')";

const roleOf = (user) => String(user?.role || '').trim().toUpperCase();

// Which column of the notifications table holds this user's id (owner, staff, admin or supplier)
const getUserColumn = async (user) => {
  const { roleColumns } = await getNotificationColumns();
  return roleColumns[roleOf(user)] || null;
};

// --- GET NOTIFICATIONS ---
exports.getNotifications = async (req, res) => {
  try {
    const userColumn = await getUserColumn(req.user);
    if (!userColumn) {
      return res.status(403).json({ message: 'Notifications are not available for this account.' });
    }

    // Owners: first add notifications for products that are already low (once per product)
    if (roleOf(req.user) === 'OWNER') {
      try {
        await syncLowStockNotifications(req.user.id);
      } catch (err) {
        console.error('LOW STOCK SYNC ERROR:', err.message);
      }
    }

    const { idColumn } = await getNotificationColumns();
    const [notifications] = await pool.query(
      `SELECT *, \`${idColumn}\` AS NotificationID
         FROM notifications
        WHERE \`${userColumn}\` = ? AND ${NOT_A_SETTING}
        ORDER BY CreatedAt DESC, \`${idColumn}\` DESC`,
      [req.user.id]
    );
    res.status(200).json(notifications);
  } catch (error) {
    console.error('GET NOTIFICATIONS ERROR:', error);
    res.status(500).json({ message: 'Could not load notifications.' });
  }
};

// --- MARK ONE AS READ ---
exports.markAsRead = async (req, res) => {
  const notificationId = Number(req.params.notificationId);
  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    return res.status(400).json({ message: 'A valid notification id is required.' });
  }

  try {
    const userColumn = await getUserColumn(req.user);
    if (!userColumn) {
      return res.status(403).json({ message: 'Notifications are not available for this account.' });
    }

    const { idColumn } = await getNotificationColumns();
    const [result] = await pool.query(
      `UPDATE notifications SET IsRead = 1
        WHERE \`${idColumn}\` = ? AND \`${userColumn}\` = ?`,
      [notificationId, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Notification not found.' });
    }
    res.status(200).json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('MARK ONE READ ERROR:', error);
    res.status(500).json({ message: 'Could not update the notification.' });
  }
};

// --- MARK ALL AS READ ---
exports.markAllAsRead = async (req, res) => {
  try {
    const userColumn = await getUserColumn(req.user);
    if (!userColumn) {
      return res.status(403).json({ message: 'Notifications are not available for this account.' });
    }

    await pool.query(
      `UPDATE notifications SET IsRead = 1
        WHERE \`${userColumn}\` = ? AND IsRead = 0 AND ${NOT_A_SETTING}`,
      [req.user.id]
    );
    res.status(200).json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('MARK ALL READ ERROR:', error);
    res.status(500).json({ message: 'Could not update the notifications.' });
  }
};