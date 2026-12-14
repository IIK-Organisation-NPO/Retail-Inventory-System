const db = require("../config/db");
const { notifyLowStockCrossings } = require("../services/ownerNotificationService");

// Checks the store belongs to the signed-in owner. Returns the store row or null.
const getOwnedStore = async (conn, storeId, ownerId) => {
  const [rows] = await conn.query(
    "SELECT StoreID, Status FROM STORES WHERE StoreID = ? AND OwnerID = ?",
    [storeId, ownerId]
  );
  return rows[0] || null;
};

const roleOf = (user) => String(user?.role || "").trim().toUpperCase();

// An owner's own store, or a store where this staff member is active
const getAuthorizedStore = async (conn, storeId, user) => {
  if (roleOf(user) === "OWNER") return getOwnedStore(conn, storeId, user.id);
  if (roleOf(user) !== "STAFF") return null;
  const [rows] = await conn.query(
    `SELECT s.StoreID, s.Status
     FROM StoreUsers su
     JOIN Stores s ON s.StoreID = su.StoreID
     WHERE su.StoreID = ? AND su.StaffID = ?
       AND su.IsActive = TRUE AND su.Status = 'Active'`,
    [storeId, user.id]
  );
  return rows[0] || null;
};

// --- DATE OF EACH PRODUCT'S LATEST STOCK MOVEMENT ---
// Returns { productId: date }
exports.getLastMovements = async (req, res) => {
  const storeId = Number(req.query.storeId);
  if (!Number.isInteger(storeId) || storeId <= 0)
    return res.status(400).json({ message: "Valid storeId is required" });

  try {
    const store = await getAuthorizedStore(db, storeId, req.user);
    if (!store) return res.status(403).json({ message: "You do not have access to this store" });

    const [rows] = await db.query(
      `SELECT ProductID, MAX(CreatedAt) AS lastDate
       FROM InventoryMovement
       WHERE StoreID = ?
       GROUP BY ProductID`,
      [storeId]
    );
    res.status(200).json(Object.fromEntries(rows.map((r) => [r.ProductID, r.lastDate])));
  } catch (error) {
    console.error("GET LAST MOVEMENTS ERROR:", error);
    res.status(500).json({ message: "Failed to load last movements" });
  }
};

// Turns the supplier's CategoriesJSON (JSON column or text) into a plain array of names.
// Anything missing or broken becomes an empty array.
const parseCategories = (raw) => {
  if (!raw) return [];
  let value = raw;
  if (Buffer.isBuffer(value)) value = value.toString("utf8");
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value)
    ? value.map((v) => String(v).trim()).filter(Boolean)
    : [];
};

// --- GET APPROVED SUPPLIERS FOR THE STOCK IN POPUP ---
// The popup filters them by the chosen product's category.
exports.getStockInSuppliers = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT SupplierID, CompanyName, CategoriesJSON
       FROM supplier
       WHERE Status = 'Approved' AND IsActive = 1
       ORDER BY CompanyName`
    );

    res.status(200).json(
      rows.map((s) => ({
        id: s.SupplierID,
        name: s.CompanyName,
        categories: parseCategories(s.CategoriesJSON),
      }))
    );
  } catch (error) {
    console.error("GET STOCK IN SUPPLIERS ERROR:", error);
    res.status(500).json({ message: "Failed to load suppliers" });
  }
};

// --- RECORD A STOCK MOVEMENT ---
exports.recordMovement = async (req, res) => {
  const storeId = Number(req.body.storeId);
  const productId = Number(req.body.productId);
  const { type, details } = req.body;
  const ownerId = roleOf(req.user) === "OWNER" ? req.user.id : null;
  const staffId = roleOf(req.user) === "STAFF" ? req.user.id : null;

  const conn = await db.getConnection();
  try {
    const store = await getAuthorizedStore(conn, storeId, req.user);
    if (!store) return res.status(403).json({ message: "You do not have access to this store" });
    if (store.Status !== "Approved")
      return res.status(403).json({ message: "This store is not approved yet" });

    await conn.beginTransaction();

    // 1. Lock this product's stock row for this store.
    const [rows] = await conn.query(
      "SELECT InventoryID, Quantity FROM Inventory WHERE StoreID = ? AND ProductID = ? FOR UPDATE",
      [storeId, productId]
    );
    
    // If it doesn't exist in Inventory yet, create it with 0 quantity.
    if (rows.length === 0) {
      const [prodRows] = await conn.query("SELECT ProductID FROM Products WHERE ProductID = ?", [productId]);
      if (prodRows.length === 0) {
        await conn.rollback();
        return res.status(404).json({ message: "Product not found" });
      }
      
      await conn.query(
        "INSERT INTO Inventory (StoreID, ProductID, Quantity, ReorderLevel) VALUES (?, ?, 0, 15)",
        [storeId, productId]
      );
      
      const [newRows] = await conn.query(
        "SELECT InventoryID, Quantity FROM Inventory WHERE StoreID = ? AND ProductID = ? FOR UPDATE",
        [storeId, productId]
      );
      rows.push(newRows[0]);
    }

    const current = rows[0].Quantity;

    // 2. Work out the signed change
    const change =
      type === "Adjustment"
        ? Number(req.body.newQuantity) - current
        : Number(req.body.quantityChange);
        
    const newQty = current + change;

    if (!Number.isInteger(change)) {
      await conn.rollback();
      return res.status(400).json({ message: "A valid quantity is required" });
    }
    if (change === 0) {
      await conn.rollback();
      return res.status(400).json({ message: "This would not change the stock level" });
    }
    if (newQty < 0) {
      await conn.rollback();
      return res.status(409).json({ message: `Not enough stock. Only ${current} on hand.` });
    }

    // 3. Update the inventory row
    await conn.query(
      "UPDATE Inventory SET Quantity = ?, UpdatedAt = NOW() WHERE InventoryID = ?",
      [newQty, rows[0].InventoryID]
    );

    // 4. Log the movement.
    const reason = type === "Adjustment" ? `${details} (was ${current})` : details;
    await conn.query(
      `INSERT INTO InventoryMovement
         (StoreID, ProductID, OwnerID, StaffID, MovementType, Quantity, Reason)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [storeId, productId, ownerId, staffId, type, change, reason || null]
    );

    await conn.commit();

    // Tell the owner if this change took the product down to its reorder level.
    // This never blocks or breaks the response.
    notifyLowStockCrossings(storeId, [{ productId, before: current }]).catch((err) =>
      console.error("LOW STOCK NOTIFY ERROR:", err.message)
    );

    res.status(201).json({ message: "Stock movement recorded", newOnHand: newQty });
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error("RECORD MOVEMENT ERROR:", error);
    res.status(500).json({ message: "Failed to update stock" });
  } finally {
    conn.release();
  }
};

// --- GET MOVEMENT HISTORY ---
exports.getMovementHistory = async (req, res) => {
  const storeId = Number(req.query.storeId);
  if (!Number.isInteger(storeId) || storeId <= 0)
    return res.status(400).json({ message: "Valid storeId is required" });

  try {
    // Full history stays owner-only
    const store = roleOf(req.user) === "OWNER" && (await getOwnedStore(db, storeId, req.user.id));
    if (!store) return res.status(403).json({ message: "You do not own this store" });

    // FIXED: Changed 'p.Name' to 'p.ProductName'
    const [movements] = await db.query(
      `SELECT id, date, product, type, \`change\`, onHandAfter, \`by\`, details
       FROM (
         SELECT
           m.MovementID   AS id,
           m.CreatedAt    AS date,
           p.ProductName  AS product, 
           m.MovementType AS type,
           m.Quantity     AS \`change\`,
           COALESCE(i.Quantity, 0)
             - (SUM(m.Quantity) OVER (
                  PARTITION BY m.StoreID, m.ProductID
                  ORDER BY m.CreatedAt DESC, m.MovementID DESC
                ) - m.Quantity) AS onHandAfter,
           COALESCE(CONCAT(o.Name, ' ', o.Surname), CONCAT(s.Name, ' ', s.Surname), 'System') AS \`by\`,
           m.Reason       AS details
         FROM InventoryMovement m
         JOIN Products p ON p.ProductID = m.ProductID
         LEFT JOIN Inventory i ON i.StoreID = m.StoreID AND i.ProductID = m.ProductID
         LEFT JOIN Owner o ON o.OwnerID = m.OwnerID
         LEFT JOIN Staff s ON s.StaffID = m.StaffID
         WHERE m.StoreID = ?
       ) t
       ORDER BY date DESC, id DESC
       LIMIT 200`,
      [storeId]
    );
    res.status(200).json(movements);
  } catch (error) {
    console.error("GET MOVEMENTS ERROR:", error);
    res.status(500).json({ message: "Failed to load movement history" });
  }
};