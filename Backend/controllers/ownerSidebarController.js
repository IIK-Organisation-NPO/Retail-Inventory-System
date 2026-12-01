// Backend/controllers/ownerSidebarController.js
const db = require("../config/db");

// Works whether config/db exports a callback pool or a promise pool
const pool = typeof db.promise === "function" ? db.promise() : db;

exports.getSidebarCounts = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const storeId = Number(req.query.storeId);

    // ---------- Unread notifications (owner only, ignoring settings rows) ----------
    // Read the real column name so it works whether it is Owner_id or OwnerID
    const [cols] = await pool.query("SHOW COLUMNS FROM notifications");
    const ownerCol = cols
      .map((c) => c.Field)
      .find((name) => name.toLowerCase().replace(/_/g, "") === "ownerid");

    let unreadNotifications = 0;
    if (ownerCol) {
      const [rows] = await pool.query(
        `SELECT COUNT(*) AS total
           FROM notifications
          WHERE \`${ownerCol}\` = ?
            AND IsRead = 0
            AND (NotificationType IS NULL OR NotificationType NOT LIKE 'SETTING:%')`,
        [ownerId]
      );
      unreadNotifications = rows[0].total;
    }

    // ---------- Low stock for the active store ----------
    let lowStock = 0;
    if (Number.isInteger(storeId) && storeId > 0) {
      // Make sure this store belongs to the signed-in owner
      const [owned] = await pool.query(
        "SELECT StoreID FROM stores WHERE StoreID = ? AND OwnerID = ?",
        [storeId, ownerId]
      );
      if (owned.length === 0) {
        return res.status(403).json({ message: "You do not have access to this store." });
      }

      const [stock] = await pool.query(
        `SELECT COUNT(*) AS total
           FROM inventory
          WHERE StoreID = ?
            AND Quantity <= ReorderLevel`,
        [storeId]
      );
      lowStock = stock[0].total;
    }

    return res.json({ unreadNotifications, lowStock });
  } catch (err) {
    console.error("getSidebarCounts error:", err.message);
    return res.status(500).json({ message: "Could not load sidebar counts." });
  }
};