const db = require("../config/db");

class SaleError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

const toCents = (value) => Math.round(Number(value) * 100);
const rand = (cents) => `R${(cents / 100).toFixed(2)}`;

const getAuthorizedStore = async (conn, storeId, user) => {
  if (!user || !user.id || !user.role) return null;
  const role = String(user.role).trim().toUpperCase();

  if (role === "OWNER") {
    const [rows] = await conn.query(
      "SELECT StoreID, Status FROM Stores WHERE StoreID = ? AND OwnerID = ?",
      [storeId, user.id]
    );
    return rows[0] || null;
  }

  if (role === "STAFF") {
    const [rows] = await conn.query(
      `SELECT s.StoreID, s.Status
       FROM StoreUsers su
       JOIN Stores s ON s.StoreID = su.StoreID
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

// --- RECORD A NEW SALE ---
exports.recordSale = async (req, res) => {
  const storeId = Number(req.body.storeId);
  const { paymentMethod } = req.body;
  const { items, amountPaidCents } = req.sale;
  const role = String(req.user.role || "").trim().toUpperCase();
  const ownerId = role === "OWNER" ? req.user.id : null;
  const staffId = role === "STAFF" ? req.user.id : null;

  const conn = await db.getConnection();
  try {
    const store = await getAuthorizedStore(conn, storeId, req.user);
    if (!store) throw new SaleError(403, "You do not have access to this store");
    if (store.Status !== "Approved") throw new SaleError(403, "This store is not approved yet");

    await conn.beginTransaction();

    const productIds = items.map((i) => i.productId).sort((a, b) => a - b);

    // Lock stock rows
    const [stockRows] = await conn.query(
      `SELECT InventoryID, ProductID, Quantity FROM Inventory
       WHERE StoreID = ? AND ProductID IN (?) ORDER BY ProductID FOR UPDATE`,
      [storeId, productIds]
    );

    // Get product prices
    const [productRows] = await conn.query(
      "SELECT ProductID, ProductName AS Name, SellingPrice FROM Products WHERE ProductID IN (?)",
      [productIds]
    );

    const stockOf = new Map(stockRows.map((r) => [r.ProductID, r]));
    const productOf = new Map(productRows.map((r) => [r.ProductID, r]));

    let totalCents = 0;
    const lines = [];

    for (const item of items) {
      const stock = stockOf.get(item.productId);
      const product = productOf.get(item.productId);

      if (!stock || !product)
        throw new SaleError(404, "A product in this sale is not stocked in this store");

      if (item.quantity > stock.Quantity)
        throw new SaleError(
          409,
          `Not enough stock for ${product.Name}. Only ${stock.Quantity} left.`
        );

      totalCents += toCents(product.SellingPrice) * item.quantity;
      lines.push({ ...item, inventoryId: stock.InventoryID });
    }

    if (totalCents <= 0) throw new SaleError(400, "The sale total must be more than R0.00");

    if (paymentMethod === "Cash" && amountPaidCents < totalCents) {
      const msg = `Amount received must be at least ${rand(totalCents)}.`;
      throw new SaleError(400, msg, { amountPaid: msg });
    }
    if (paymentMethod === "Card" && amountPaidCents !== totalCents) {
      const msg = `The card amount must match the sale total of ${rand(totalCents)}.`;
      throw new SaleError(400, msg, { amountPaid: msg });
    }
    if (paymentMethod === "Cash + Card" && amountPaidCents < totalCents) {
      const msg = `Amount received must cover the sale total of ${rand(totalCents)}.`;
      throw new SaleError(400, msg, { amountPaid: msg });
    }

    // Insert into Sales (recording either OwnerID or StaffID)
    const [saleResult] = await conn.query(
      `INSERT INTO Sales (StoreID, OwnerID, StaffID, TotalAmount, PaymentMethod, AmountPaid)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [storeId, ownerId, staffId, totalCents / 100, paymentMethod, amountPaidCents / 100]
    );
    const saleId = saleResult.insertId;

    // Insert into SalesItem
    await conn.query("INSERT INTO SalesItem (SaleID, ProductID, Quantity) VALUES ?", [
      lines.map((l) => [saleId, l.productId, l.quantity]),
    ]);

    // Reduce stock and log movement
    for (const line of lines) {
      await conn.query(
        "UPDATE Inventory SET Quantity = Quantity - ?, UpdatedAt = NOW() WHERE InventoryID = ?",
        [line.quantity, line.inventoryId]
      );
      await conn.query(
        `INSERT INTO InventoryMovement
           (StoreID, ProductID, OwnerID, StaffID, MovementType, Quantity, Reason)
         VALUES (?, ?, ?, ?, 'Sale', ?, ?)`,
        [storeId, line.productId, ownerId, staffId, -line.quantity, `Sale #${saleId} (${paymentMethod})`]
      );
    }

    await conn.commit();
    res.status(201).json({
      message: "Sale recorded successfully",
      saleId,
      total: totalCents / 100,
      change: paymentMethod.includes("Cash") ? (amountPaidCents - totalCents) / 100 : 0,
    });
  } catch (error) {
    await conn.rollback().catch(() => {});
    if (error instanceof SaleError) {
      return res.status(error.status).json({ message: error.message, errors: error.errors });
    }
    console.error("RECORD SALE ERROR:", error);
    res.status(500).json({ message: "Failed to record sale. Nothing was saved." });
  } finally {
    conn.release();
  }
};

// --- GET SALES HISTORY ---
exports.getSalesHistory = async (req, res) => {
  const storeId = Number(req.query.storeId);
  if (!Number.isInteger(storeId) || storeId <= 0)
    return res.status(400).json({ message: "Valid storeId is required" });

  try {
    const store = await getAuthorizedStore(db, storeId, req.user);
    if (!store)
      return res.status(403).json({ message: "You do not have access to this store" });

    const staffOnly = String(req.user.role || "").trim().toUpperCase() === "STAFF";
    const staffCondition = staffOnly ? "AND s.StaffID = ?" : "";
    const queryParams = staffOnly ? [storeId, req.user.id] : [storeId];
    
    const [sales] = await db.query(
      `SELECT s.SaleID AS id,
              s.StoreID AS storeId,
              s.StaffID AS staffId,
              s.AmountPaid AS amountPaid,
              DATE_FORMAT(s.SaleDate, '%Y-%m-%d') AS date,
              DATE_FORMAT(s.SaleDate, '%H:%i') AS time,
              s.PaymentMethod AS payment,
              s.TotalAmount AS total,
              str.StoreName AS storeName,
              str.RegistrationNumber AS storeRegistration,
              str.Address AS storeAddress,
              str.ContactNumber AS storePhone,
              str.Email AS storeEmail,
              COALESCE(CONCAT(st.Name, ' ', st.Surname), CONCAT(o.Name, ' ', o.Surname)) AS cashier
       FROM Sales s
       JOIN Stores str ON str.StoreID = s.StoreID
       LEFT JOIN Staff st ON st.StaffID = s.StaffID
       LEFT JOIN Owner o ON o.OwnerID = s.OwnerID
       WHERE s.StoreID = ? ${staffCondition}
       ORDER BY s.SaleDate DESC, s.SaleID DESC
       LIMIT 500`,
      queryParams
    );

    if (sales.length === 0) return res.status(200).json([]);

    const [itemRows] = await db.query(
      `SELECT si.SaleID, si.ProductID, p.ProductName, si.Quantity
       FROM SalesItem si
       JOIN Products p ON p.ProductID = si.ProductID
       WHERE si.SaleID IN (?)`,
      [sales.map((s) => s.id)]
    );

    const itemsBySale = new Map();
    for (const row of itemRows) {
      if (!itemsBySale.has(row.SaleID)) itemsBySale.set(row.SaleID, []);
      itemsBySale.get(row.SaleID).push({
        productId: row.ProductID,
        name: row.ProductName,
        quantity: row.Quantity,
      });
    }

    res.status(200).json(
      sales.map((s) => {
        const items = itemsBySale.get(s.id) || [];
        return {
          ...s,
          total: Number(s.total),
          items,
          itemsText: items.map((i) => `${i.name} ×${i.quantity}`).join(", "),
        };
      })
    );
  } catch (error) {
    console.error("GET SALES HISTORY ERROR:", error);
    res.status(500).json({ message: "Failed to load sales" });
  }
};

// --- GET TODAY'S SALES ---
exports.getTodaySales = async (req, res) => {
  const storeId = Number(req.query.storeId);
  if (!Number.isInteger(storeId) || storeId <= 0)
    return res.status(400).json({ message: "Valid storeId is required" });

  try {
    const store = await getAuthorizedStore(db, storeId, req.user);
    if (!store)
      return res.status(403).json({ message: "You do not have access to this store" });

    const [sales] = await db.query(
      `SELECT SaleID AS id, SaleDate AS dateTime, PaymentMethod AS payment, TotalAmount AS total
       FROM Sales
       WHERE StoreID = ? AND DATE(SaleDate) = CURDATE()
       ORDER BY SaleDate DESC`,
      [storeId]
    );
    res.status(200).json(sales);
  } catch (error) {
    console.error("GET TODAY'S SALES ERROR:", error);
    res.status(500).json({ message: "Failed to load today's sales" });
  }
};

// --- GET A SINGLE SALE BY ID ---
exports.getSaleById = async (req, res) => {
  const { saleId } = req.params;

  try {
    const [sales] = await db.query(
      `SELECT s.*, 
              DATE_FORMAT(s.SaleDate, '%Y-%m-%d') as date,
              DATE_FORMAT(s.SaleDate, '%H:%i') as time,
              str.StoreName AS storeName,
              str.RegistrationNumber AS storeRegistration,
              str.Address AS storeAddress,
              str.ContactNumber AS storePhone,
              str.Email AS storeEmail
       FROM Sales s
       JOIN Stores str ON str.StoreID = s.StoreID
       WHERE s.SaleID = ?`,
      [saleId]
    );

    if (sales.length === 0) {
      return res.status(404).json({ message: "Sale not found" });
    }

    // Verify the user has access to the store this sale belongs to
    const store = await getAuthorizedStore(db, sales[0].StoreID, req.user);
    if (!store) {
      return res.status(403).json({ message: "You do not have access to this store" });
    }

    const [items] = await db.query(
      `SELECT si.*, p.ProductName as name, p.SellingPrice as price
       FROM SalesItem si
       JOIN Products p ON p.ProductID = si.ProductID
       WHERE si.SaleID = ?`,
      [saleId]
    );

    res.status(200).json({ sale: sales[0], items });
  } catch (error) {
    console.error("GET SALE BY ID ERROR:", error);
    res.status(500).json({ message: "Database error" });
  }
};

// --- UPDATE A SALE ---
exports.updateSale = async (req, res) => {
  const { saleId } = req.params;
  const { paymentMethod, amountPaid, items, reason } = req.body;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Verify the sale exists and get its store
    const [sales] = await conn.query(
      `SELECT StoreID, TotalAmount FROM Sales WHERE SaleID = ?`,
      [saleId]
    );
    if (sales.length === 0) {
      throw new SaleError(404, "Sale not found");
    }
    
    const storeId = sales[0].StoreID;
    const oldTotal = Number(sales[0].TotalAmount);

    // 2. Verify authorization
    const store = await getAuthorizedStore(conn, storeId, req.user);
    if (!store) throw new SaleError(403, "You do not have access to this store");

    // 3. Get old items and restore inventory stock
    const [oldItems] = await conn.query(
      "SELECT ProductID, Quantity FROM SalesItem WHERE SaleID = ?", 
      [saleId]
    );
    for (const item of oldItems) {
      await conn.query(
        "UPDATE Inventory SET Quantity = Quantity + ? WHERE StoreID = ? AND ProductID = ?", 
        [item.Quantity, storeId, item.ProductID]
      );
    }

    // 4. Delete old sale items
    await conn.query("DELETE FROM SalesItem WHERE SaleID = ?", [saleId]);

    // 5. Process new items
    let newTotalCents = 0;
    const productIds = items.map(i => i.productId);

    // Fetch product prices and current stock
    const [productRows] = await conn.query(
      "SELECT ProductID, ProductName AS Name, SellingPrice FROM Products WHERE ProductID IN (?)",
      [productIds]
    );
    const [stockRows] = await conn.query(
      "SELECT ProductID, Quantity FROM Inventory WHERE StoreID = ? AND ProductID IN (?)",
      [storeId, productIds]
    );

    const productOf = new Map(productRows.map(r => [r.ProductID, r]));
    const stockOf = new Map(stockRows.map(r => [r.ProductID, r]));

    for (const item of items) {
      const product = productOf.get(item.productId);
      const stock = stockOf.get(item.productId);

      if (!product || !stock) throw new SaleError(404, "Product not found in this store");
      if (item.quantity > stock.Quantity) {
        throw new SaleError(409, `Not enough stock for ${product.Name}. Only ${stock.Quantity} available.`);
      }

      newTotalCents += toCents(product.SellingPrice) * item.quantity;

      // Insert new SaleItem (Fixed table name from SaleItem to SalesItem)
      await conn.query(
        "INSERT INTO SalesItem (SaleID, ProductID, Quantity) VALUES (?, ?, ?)", 
        [saleId, item.productId, item.quantity]
      );

      // Deduct new stock
      await conn.query(
        "UPDATE Inventory SET Quantity = Quantity - ? WHERE StoreID = ? AND ProductID = ?", 
        [item.quantity, storeId, item.productId]
      );

      // Log inventory movement for the update
      await conn.query(
        `INSERT INTO InventoryMovement
           (StoreID, ProductID, OwnerID, StaffID, MovementType, Quantity, Reason)
         VALUES (?, ?, ?, ?, 'Adjustment', ?, ?)`,
        [storeId, item.productId, req.user.id, null, -item.quantity, `Sale #${saleId} updated (${reason || 'No reason provided'})`]
      );
    }

    // 6. Update the Sales table with the new totals
    await conn.query(
      `UPDATE Sales SET TotalAmount = ?, PaymentMethod = ?, AmountPaid = ? WHERE SaleID = ?`,
      [newTotalCents / 100, paymentMethod, amountPaid, saleId]
    );

    await conn.commit();
    res.status(200).json({ 
      message: "Sale updated successfully", 
      newTotal: newTotalCents / 100,
      oldTotal 
    });

  } catch (error) {
    await conn.rollback().catch(() => {});
    if (error instanceof SaleError) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error("UPDATE SALE ERROR:", error);
    res.status(500).json({ message: "Failed to update sale. Nothing was saved." });
  } finally {
    conn.release();
  }
};