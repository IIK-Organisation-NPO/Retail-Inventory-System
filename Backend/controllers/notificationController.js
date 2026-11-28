const db = require('../config/db');

const getNotificationScope = async (req) => {
  const { role, id } = req.user;

  if (role === 'OWNER') {
    return { clause: 'OwnerID = ?', values: [id] };
  }
  if (role === 'SUPPLIER') {
    return { clause: 'SupplierID = ?', values: [id] };
  }
  if (role === 'STAFF') {
    const storeId = Number(req.query.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      return { error: 'Store ID is required for staff notifications.', status: 400 };
    }

    const [assignments] = await db.query(
      `SELECT 1 FROM StoreUsers
        WHERE StoreID = ? AND StaffID = ? AND IsActive = TRUE AND Status = 'Active'
        LIMIT 1`,
      [storeId, id]
    );
    if (assignments.length === 0) {
      return { error: 'You do not have access to this store.', status: 403 };
    }
    return {
      clause: '(StoreID = ? AND (StaffID IS NULL OR StaffID = ?))',
      values: [storeId, id],
    };
  }

  return { error: 'Notifications are not available for this account.', status: 403 };
};

// --- GET NOTIFICATIONS ---
exports.getNotifications = async (req, res) => {
  try {
    const scope = await getNotificationScope(req);
    if (scope.error) return res.status(scope.status).json({ message: scope.error });

    const [notifications] = await db.query(
      `SELECT * FROM Notifications
        WHERE ${scope.clause}
          AND (NotificationType IS NULL OR NotificationType NOT LIKE 'SETTING:%')
        ORDER BY CreatedAt DESC`,
      scope.values
    );
    return res.status(200).json(notifications);
  } catch (error) {
    console.error("GET NOTIFICATIONS ERROR:", error);
    return res.status(500).json({ message: "Database error" });
  }
};

// --- MARK ONE AS READ ---
exports.markAsRead = async (req, res) => {
  try {
    const body = req.body || {};
    const isRead = body.isRead === undefined ? true : body.isRead;
    if (typeof isRead !== 'boolean') {
      return res.status(400).json({ message: 'isRead must be true or false.' });
    }

    const scope = await getNotificationScope(req);
    if (scope.error) return res.status(scope.status).json({ message: scope.error });

    const [result] = await db.query(
      `UPDATE Notifications SET IsRead = ?
        WHERE NotificationID = ? AND ${scope.clause}`,
      [isRead, req.params.notificationId, ...scope.values]
    );
    if (result.affectedRows === 0) {
      const [[notification]] = await db.query(
        `SELECT NotificationID FROM Notifications
          WHERE NotificationID = ? AND ${scope.clause}`,
        [req.params.notificationId, ...scope.values]
      );
      if (!notification) return res.status(404).json({ message: 'Notification not found.' });
    }
    return res.status(200).json({
      message: `Notification marked as ${isRead ? 'read' : 'unread'}.`,
    });
  } catch (error) {
    console.error("MARK ONE READ ERROR:", error);
    return res.status(500).json({ message: "Database error" });
  }
};

// --- MARK ALL AS READ ---
exports.markAllAsRead = async (req, res) => {
  try {
    const scope = await getNotificationScope(req);
    if (scope.error) return res.status(scope.status).json({ message: scope.error });

    await db.query(
      `UPDATE Notifications SET IsRead = TRUE WHERE ${scope.clause} AND IsRead = FALSE`,
      scope.values
    );
    return res.status(200).json({ message: "All notifications marked as read" });
  } catch (error) {
    console.error("MARK ALL READ ERROR:", error);
    return res.status(500).json({ message: "Database error" });
  }
};