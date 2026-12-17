// Backend/controllers/supplierCountsController.js
// Badge numbers for the supplier sidebar, in one query.
const db = require('../config/db');

// Same statuses demandController.js treats as open for quoting.
const OPEN_STATUSES = ['Open', 'Pending'];

// Order statuses where the supplier still has something to do
// (accept/decline, dispatch, deliver). Declined and Delivered are finished.
const ACTIVE_ORDER_STATUSES = ['Pending', 'Accepted', 'Dispatched'];

// GET /api/supplier/sidebar-counts
exports.sidebarCounts = async (req, res) => {
  try {
    const id = req.user.id;
    const [[row]] = await db.query(
      `SELECT
         (SELECT COUNT(*) FROM notifications
           WHERE SupplierID = ? AND IsRead = 0) AS unreadNotifications,
         (SELECT COUNT(*) FROM aggregateddemand d
           WHERE d.Status IN (?) AND d.TotalQuantity > 0
             AND NOT EXISTS (SELECT 1 FROM supplierquotes q
                              WHERE q.Demand_id = d.Demand_id AND q.SupplierID = ?)
         ) AS openDemandRequests,
         (SELECT COUNT(*) FROM purchaseorders
           WHERE SupplierID = ? AND Status IN (?)) AS ordersNeedingAction`,
      [id, OPEN_STATUSES, id, id, ACTIVE_ORDER_STATUSES]
    );

    return res.status(200).json({
      unreadNotifications: Number(row.unreadNotifications),
      openDemandRequests: Number(row.openDemandRequests),
      ordersNeedingAction: Number(row.ordersNeedingAction),
    });
  } catch (err) {
    console.error('SUPPLIER SIDEBAR COUNTS ERROR:', err);
    return res.status(500).json({ message: 'Could not load the sidebar counts.' });
  }
};