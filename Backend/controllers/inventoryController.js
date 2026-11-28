const db = require("../config/db");

const getAuthorizedStore = async (conn, storeId, user) => {
  const role = String(user.role || "").trim().toUpperCase();
  if (role === "OWNER") {
    const [rows] = await conn.query(
      "SELECT StoreID, Status FROM stores WHERE StoreID = ? AND OwnerID = ?",
      [storeId, user.id]
    );
    return rows[0] || null;
  }
  if (role === "STAFF") {
    const [rows] = await conn.query(
      `SELECT s.StoreID, s.Status
         FROM storeusers su
         JOIN stores s ON s.StoreID = su.StoreID
        WHERE su.StoreID = ?
          AND su.StaffID = ?
          AND su.IsActive = TRUE
          AND su.Status = 'Active'`,
      [storeId, user.id]
    );
    return rows[0] || null;
  }
  return null;
};

// --- RECORD A STOCK MOVEMENT ---
exports.recordMovement = async (req, res) => {
  const storeId = Number(req.body.storeId);
  const productId = Number(req.body.productId);
  const { type, details } = req.body;
  const clientRequestId = req.body.clientRequestId || null;
  const role = String(req.user.role || "").trim().toUpperCase();
  const ownerId = role === "OWNER" ? req.user.id : null;
  const staffId = role === "STAFF" ? req.user.id : null;

  const conn = await db.getConnection();
  try {
    const store = await getAuthorizedStore(conn, storeId, req.user);
    if (!store) return res.status(403).json({ message: "You do not have access to this store" });
    if (store.Status !== "Approved")
      return res.status(403).json({ message: "This store is not approved yet" });

    await conn.beginTransaction();

    if (clientRequestId) {
      const [existingMovements] = await conn.query(
        `SELECT MovementID, StoreID, ProductID FROM inventorymovement
          WHERE ClientRequestID = ?`,
        [clientRequestId]
      );
      if (existingMovements[0]) {
        await conn.rollback();
        if (
          Number(existingMovements[0].StoreID) !== storeId ||
          Number(existingMovements[0].ProductID) !== productId
        ) {
          return res.status(409).json({ message: "This request identifier was used for another stock movement." });
        }
        const [inventoryRows] = await conn.query(
          "SELECT Quantity FROM Inventory WHERE StoreID = ? AND ProductID = ?",
          [storeId, productId]
        );
        return res.status(200).json({
          message: "Stock movement was already recorded",
          alreadyRecorded: true,
          newOnHand: Number(inventoryRows[0]?.Quantity || 0),
        });
      }
    }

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

    if (
      type === "Adjustment" &&
      req.body.baseQuantity !== undefined &&
      Number(req.body.baseQuantity) !== Number(current)
    ) {
      await conn.rollback();
      return res.status(409).json({
        message: "Stock changed after this count was taken. Refresh the stock level before adjusting it.",
        code: "STOCK_CONFLICT",
        currentQuantity: Number(current),
      });
    }

    // 2. Work out the signed change
    const change =
      type === "Adjustment"
        ? Number(req.body.newQuantity) - current
        : Number(req.body.quantityChange);
        
    const newQty = current + change;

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
         (StoreID, ProductID, ClientRequestID, OwnerID, StaffID, MovementType, Quantity, Reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [storeId, productId, clientRequestId, ownerId, staffId, type, change, reason || null]
    );

    await conn.commit();
    res.status(201).json({
      message: "Stock movement recorded",
      newOnHand: newQty,
      clientRequestId,
    });
  } catch (error) {
    await conn.rollback().catch(() => {});
    if (error.code === "ER_DUP_ENTRY" && clientRequestId) {
      try {
        const [existingMovements] = await db.query(
          `SELECT StoreID, ProductID FROM inventorymovement WHERE ClientRequestID = ?`,
          [clientRequestId]
        );
        const existing = existingMovements[0];
        if (
          existing &&
          Number(existing.StoreID) === storeId &&
          Number(existing.ProductID) === productId
        ) {
          const [inventoryRows] = await db.query(
            "SELECT Quantity FROM Inventory WHERE StoreID = ? AND ProductID = ?",
            [storeId, productId]
          );
          return res.status(200).json({
            message: "Stock movement was already recorded",
            alreadyRecorded: true,
            newOnHand: Number(inventoryRows[0]?.Quantity || 0),
          });
        }
        if (existing) {
          return res.status(409).json({ message: "This request identifier was used for another stock movement." });
        }
      } catch (lookupError) {
        console.error("MOVEMENT IDEMPOTENCY LOOKUP ERROR:", lookupError);
      }
    }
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
    const store = await getOwnedStore(db, storeId, req.user.id);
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