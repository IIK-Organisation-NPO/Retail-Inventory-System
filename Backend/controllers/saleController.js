// Backend/controllers/saleController.js
const db = require("../config/db");
const { notifyLowStockCrossings } = require("../services/ownerNotificationService");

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
  // Sent by the till so the same sale can never be saved twice
  const clientRequestID = req.body.clientRequestID || null;

  const conn = await db.getConnection();
  try {
    const store = await getAuthorizedStore(conn, storeId, req.user);
    if (!store) throw new SaleError(403, "You do not have access to this store");
    if (store.Status !== "Approved") throw new SaleError(403, "This store is not approved yet");

    await conn.beginTransaction();

    const productIds = items.map((i) => i.productId).sort((a, b) => a - b);

    const [stockRows] = await conn.query(
      `SELECT InventoryID, ProductID, Quantity FROM Inventory
       WHERE StoreID = ? AND ProductID IN (?) ORDER BY ProductID FOR UPDATE`,
      [storeId, productIds]
    );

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

      const unitCents = toCents(product.SellingPrice);
      totalCents += unitCents * item.quantity;
      lines.push({
        ...item,
        inventoryId: stock.InventoryID,
        unitPrice: unitCents / 100,
      });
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

    const [saleResult] = await conn.query(
      `INSERT INTO Sales (StoreID, OwnerID, StaffID, TotalAmount, PaymentMethod, AmountPaid, ClientRequestID)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [storeId, ownerId, staffId, totalCents / 100, paymentMethod, amountPaidCents / 100, clientRequestID]
    );
    const saleId = saleResult.insertId;

    await conn.query(
      "INSERT INTO saleitems (SaleID, ProductID, Quantity, UnitPrice, Subtotal) VALUES ?",
      [
        lines.map((l) => [
          saleId,
          l.productId,
          l.quantity,
          l.unitPrice,
          l.unitPrice * l.quantity,
        ]),
      ]
    );

    for (const line of lines) {
      await conn.query(
        "UPDATE Inventory SET Quantity = Quantity - ?, UpdatedAt = NOW() WHERE InventoryID = ?",
        [line.quantity, line.inventoryId]
      );
      await conn.query(
        `INSERT INTO InventoryMovement
           (StoreID, ProductID, OwnerID, StaffID, MovementType, Quantity, Reason)
         VALUES (?, ?, ?, ?, 'Sale', ?, ?)`,
        [
          storeId,
          line.productId,
          ownerId,
          staffId,
          -line.quantity,
          `Sale #${saleId} (${paymentMethod})`,
        ]
      );
    }

    await conn.commit();

    // Tell the store owner if this sale took any product down to its reorder level.
    // This never blocks or breaks the response.
    notifyLowStockCrossings(
      storeId,
      lines.map((l) => ({
        productId: l.productId,
        before: stockOf.get(l.productId).Quantity,
      }))
    ).catch((err) => console.error("LOW STOCK NOTIFY ERROR:", err.message));

    res.status(201).json({
      message: "Sale recorded successfully",
      saleId,
      total: totalCents / 100,
      change: paymentMethod === "Cash" ? (amountPaidCents - totalCents) / 100 : 0,
    });
  } catch (error) {
    await conn.rollback().catch(() => {});
    if (error instanceof SaleError) {
      return res.status(error.status).json({ message: error.message, errors: error.errors });
    }
    // This sale was already saved (for example, it was synced first)
    if (error.code === "ER_DUP_ENTRY" && String(error.sqlMessage).includes("ClientRequestID")) {
      return res.status(409).json({ message: "This sale was already recorded. Check the sales history." });
    }
    console.error("RECORD SALE ERROR:", error);
    res.status(500).json({ message: "Failed to record sale. Nothing was saved." });
  } finally {
    conn.release();
  }
};

// --- UPDATE AN EXISTING SALE (correction) ---
exports.updateSale = async (req, res) => {
  const saleId = Number(req.params.id);
  const storeId = Number(req.body.storeId);
  const { paymentMethod, amountPaid, items: rawItems, reason } = req.body;

  if (!Number.isInteger(saleId) || saleId <= 0)
    return res.status(400).json({ message: "Valid sale id is required" });
  if (!Number.isInteger(storeId) || storeId <= 0)
    return res.status(400).json({ message: "Valid storeId is required" });
  if (!Array.isArray(rawItems) || rawItems.length === 0)
    return res.status(400).json({ message: "At least one item is required" });
  if (!["Cash", "Card", "Cash + Card"].includes(paymentMethod))
    return res.status(400).json({ message: "Payment method must be Cash, Card, or Cash + Card" });
  if (typeof amountPaid !== "number" || amountPaid < 0)
    return res.status(400).json({ message: "Valid amountPaid is required" });
  if (!reason || String(reason).trim().length === 0)
    return res.status(400).json({ message: "A reason for the update is required" });

  const role = String(req.user.role || "").trim().toUpperCase();
  const ownerId = role === "OWNER" ? req.user.id : null;
  const staffId = role === "STAFF" ? req.user.id : null;

  const conn = await db.getConnection();
  try {
    const store = await getAuthorizedStore(conn, storeId, req.user);
    if (!store) throw new SaleError(403, "You do not have access to this store");

    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      "SELECT SaleID, StoreID, TotalAmount, PaymentMethod, AmountPaid FROM Sales WHERE SaleID = ? AND StoreID = ? FOR UPDATE",
      [saleId, storeId]
    );
    if (existingRows.length === 0)
      throw new SaleError(404, "Sale not found in this store");
    const existing = existingRows[0];

    const [oldItems] = await conn.query(
      "SELECT SaleItemID, ProductID, Quantity FROM saleitems WHERE SaleID = ? FOR UPDATE",
      [saleId]
    );

    for (const old of oldItems) {
      await conn.query(
        "UPDATE Inventory SET Quantity = Quantity + ?, UpdatedAt = NOW() WHERE StoreID = ? AND ProductID = ?",
        [old.Quantity, storeId, old.ProductID]
      );
    }

    await conn.query("DELETE FROM saleitems WHERE SaleID = ?", [saleId]);

    const productIds = rawItems
      .map((i) => Number(i.productId))
      .sort((a, b) => a - b);

    const [productRows] = await conn.query(
      "SELECT ProductID, ProductName AS Name, SellingPrice FROM Products WHERE ProductID IN (?)",
      [productIds]
    );
    const productOf = new Map(productRows.map((r) => [r.ProductID, r]));

    const [stockRows] = await conn.query(
      "SELECT InventoryID, ProductID, Quantity FROM Inventory WHERE StoreID = ? AND ProductID IN (?) FOR UPDATE",
      [storeId, productIds]
    );
    const stockOf = new Map(stockRows.map((r) => [r.ProductID, r]));

    let totalCents = 0;
    const lines = [];

    for (const item of rawItems) {
      const pid = Number(item.productId);
      const qty = Number(item.quantity);
      if (!Number.isInteger(pid) || pid <= 0)
        throw new SaleError(400, "Invalid productId in items");
      if (!Number.isInteger(qty) || qty <= 0)
        throw new SaleError(400, "Invalid quantity in items");

      const product = productOf.get(pid);
      const stock = stockOf.get(pid);
      if (!product || !stock)
        throw new SaleError(404, `Product ${pid} is not stocked in this store`);
      if (qty > stock.Quantity)
        throw new SaleError(
          409,
          `Not enough stock for ${product.Name}. Only ${stock.Quantity} left.`
        );

      const unitCents = toCents(product.SellingPrice);
      totalCents += unitCents * qty;
      lines.push({
        productId: pid,
        quantity: qty,
        inventoryId: stock.InventoryID,
        unitPrice: unitCents / 100,
      });
    }

    if (totalCents <= 0)
      throw new SaleError(400, "The sale total must be more than R0.00");

    const amountPaidCents = toCents(amountPaid);
    if (paymentMethod === "Cash" && amountPaidCents < totalCents)
      throw new SaleError(400, `Amount received must be at least ${rand(totalCents)}.`);
    if (paymentMethod === "Card" && amountPaidCents !== totalCents)
      throw new SaleError(400, `The card amount must match the sale total of ${rand(totalCents)}.`);

    await conn.query(
      "INSERT INTO saleitems (SaleID, ProductID, Quantity, UnitPrice, Subtotal) VALUES ?",
      [
        lines.map((l) => [
          saleId,
          l.productId,
          l.quantity,
          l.unitPrice,
          l.unitPrice * l.quantity,
        ]),
      ]
    );

    for (const line of lines) {
      await conn.query(
        "UPDATE Inventory SET Quantity = Quantity - ?, UpdatedAt = NOW() WHERE InventoryID = ?",
        [line.quantity, line.inventoryId]
      );
      await conn.query(
        `INSERT INTO InventoryMovement
           (StoreID, ProductID, OwnerID, StaffID, MovementType, Quantity, Reason)
         VALUES (?, ?, ?, ?, 'Sale correction', ?, ?)`,
        [
          storeId,
          line.productId,
          ownerId,
          staffId,
          -line.quantity,
          `Correction on sale #${saleId}: ${reason}`,
        ]
      );
    }

    await conn.query(
      "UPDATE Sales SET TotalAmount = ?, PaymentMethod = ?, AmountPaid = ? WHERE SaleID = ?",
      [totalCents / 100, paymentMethod, amountPaidCents / 100, saleId]
    );

    await conn.commit();
    res.status(200).json({
      message: "Sale updated successfully",
      saleId,
      total: totalCents / 100,
      change: paymentMethod === "Cash" ? (amountPaidCents - totalCents) / 100 : 0,
      originalTotal: Number(existing.TotalAmount),
    });
  } catch (error) {
    await conn.rollback().catch(() => {});
    if (error instanceof SaleError) {
      return res.status(error.status).json({ message: error.message, errors: error.errors });
    }
    console.error("UPDATE SALE ERROR:", error);
    res.status(500).json({ message: "Failed to update sale. Nothing was saved." });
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

    // Staff see only their own sales. Owners see every sale in the store.
    const isStaff = String(req.user.role).trim().toUpperCase() === "STAFF";

    const [sales] = await db.query(
      `SELECT s.SaleID AS id,
              DATE_FORMAT(s.SaleDate, '%Y-%m-%d') AS date,
              DATE_FORMAT(s.SaleDate, '%H:%i') AS time,
              s.PaymentMethod AS payment,
              s.TotalAmount AS total,
              s.AmountPaid AS amountPaid,
              COALESCE(CONCAT(st.Name, ' ', st.Surname), CONCAT(o.Name, ' ', o.Surname)) AS cashier
       FROM Sales s
       LEFT JOIN Staff st ON st.StaffID = s.StaffID
       LEFT JOIN Owner o ON o.OwnerID = s.OwnerID
       WHERE s.StoreID = ?${isStaff ? " AND s.StaffID = ?" : ""}
       ORDER BY s.SaleDate DESC, s.SaleID DESC
       LIMIT 500`,
      isStaff ? [storeId, req.user.id] : [storeId]
    );

    if (sales.length === 0) return res.status(200).json([]);

    const [itemRows] = await db.query(
      `SELECT si.SaleID, si.ProductID, p.ProductName, si.Quantity, si.UnitPrice
       FROM saleitems si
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
        price: Number(row.UnitPrice),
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