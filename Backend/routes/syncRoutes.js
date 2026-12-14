// Backend/routes/syncRoutes.js
// Receives sales that were made OFFLINE and saves them like an online sale:
// Sales + saleitems + Inventory + InventoryMovement.
const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { notifyLowStockCrossings } = require("../services/ownerNotificationService");
const { verifyToken, authorizeRole } = require("../middleware/authMiddleware");

const PAYMENT_METHODS = ["Cash", "Card", "Cash + Card"];
const toCents = (value) => Math.round(Number(value) * 100);

class SyncError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Same access rule as saleController: an owner's own store, or an active staff member
const getAuthorizedStore = async (conn, storeId, userId, role) => {
  const sql =
    role === "OWNER"
      ? "SELECT StoreID, Status FROM Stores WHERE StoreID = ? AND OwnerID = ?"
      : `SELECT s.StoreID, s.Status
         FROM StoreUsers su
         JOIN Stores s ON s.StoreID = su.StoreID
         WHERE su.StoreID = ? AND su.StaffID = ?
           AND su.IsActive = TRUE AND su.Status = 'Active'`;
  const [rows] = await conn.query(sql, [storeId, userId]);
  return rows[0] || null;
};

// POST /api/sync
router.post("/", verifyToken, authorizeRole("STAFF", "OWNER"), async (req, res) => {
  const { action, clientRequestID, data } = req.body || {};
  const sale = data?.sale;
  const details = data?.details;

  // 1. Check the request before touching the database
  if (action !== "CREATE_SALE") {
    return res.status(400).json({ message: "Unknown sync action" });
  }
  if (!clientRequestID || !sale || !Array.isArray(details) || details.length === 0) {
    return res.status(400).json({ message: "Missing clientRequestID, sale or details" });
  }

  const storeId = Number(sale.StoreID);
  const paymentMethod = sale.PaymentMethod;
  if (!Number.isInteger(storeId) || storeId <= 0) {
    return res.status(400).json({ message: "Valid StoreID is required" });
  }
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    return res.status(400).json({ message: "Invalid payment method" });
  }

  // UnitPrice is the price the customer actually paid while offline
  const lines = details.map((d) => ({
    productId: Number(d.ProductID),
    quantity: Number(d.Quantity),
    unitCents: toCents(d.UnitPrice),
  }));
  const badLine = lines.some(
    (l) =>
      !Number.isInteger(l.productId) || l.productId <= 0 ||
      !Number.isInteger(l.quantity) || l.quantity <= 0 ||
      !Number.isFinite(l.unitCents) || l.unitCents <= 0
  );
  if (badLine) {
    return res.status(400).json({ message: "Invalid product, quantity or price" });
  }

  const totalCents = lines.reduce((sum, l) => sum + l.unitCents * l.quantity, 0);
  const amountPaidCents = sale.AmountPaid == null ? totalCents : toCents(sale.AmountPaid);
  if (!Number.isFinite(amountPaidCents) || amountPaidCents < totalCents) {
    return res.status(400).json({ message: "Amount paid is less than the sale total" });
  }

  // Keep the time the sale HAPPENED, not the time it was synced
  const given = new Date(sale.SaleDate);
  const saleDate = Number.isNaN(given.getTime()) || given > new Date() ? new Date() : given;

  // Who is syncing comes from the login token, never from the browser data
  const role = String(req.user.role || "").trim().toUpperCase();
  const ownerId = role === "OWNER" ? req.user.id : null;
  const staffId = role === "STAFF" ? req.user.id : null;

  let conn;
  try {
    conn = await db.getConnection();

    const store = await getAuthorizedStore(conn, storeId, req.user.id, role);
    if (!store) throw new SyncError(403, "You do not have access to this store");
    if (store.Status !== "Approved") throw new SyncError(403, "This store is not approved yet");

    await conn.beginTransaction();

    // 2. Prevent duplicates: have we saved this sale before?
    const [existing] = await conn.query(
      "SELECT SaleID FROM Sales WHERE ClientRequestID = ?",
      [clientRequestID]
    );
    if (existing.length > 0) {
      await conn.rollback();
      return res.status(200).json({ message: "Already synced", saleId: existing[0].SaleID });
    }

    // 3. Lock the stock rows while we work on them
    const productIds = lines.map((l) => l.productId).sort((a, b) => a - b);
    const [stockRows] = await conn.query(
      `SELECT InventoryID, ProductID, Quantity FROM Inventory
       WHERE StoreID = ? AND ProductID IN (?) ORDER BY ProductID FOR UPDATE`,
      [storeId, productIds]
    );
    const stockOf = new Map(stockRows.map((r) => [r.ProductID, r]));
    if (lines.some((l) => !stockOf.has(l.productId))) {
      throw new SyncError(400, "A product in this sale is not stocked in this store");
    }

    // 4. Insert the sale
    const [saleResult] = await conn.query(
      `INSERT INTO Sales
         (StoreID, OwnerID, StaffID, TotalAmount, PaymentMethod, AmountPaid, SaleDate, ClientRequestID)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [storeId, ownerId, staffId, totalCents / 100, paymentMethod, amountPaidCents / 100, saleDate, clientRequestID]
    );
    const saleId = saleResult.insertId;

    // 5. Insert the items
    await conn.query(
      "INSERT INTO saleitems (SaleID, ProductID, Quantity, UnitPrice, Subtotal) VALUES ?",
      [
        lines.map((l) => [
          saleId,
          l.productId,
          l.quantity,
          l.unitCents / 100,
          (l.unitCents * l.quantity) / 100,
        ]),
      ]
    );

    // 6. Reduce stock. The goods already left the shop, so we do not reject the
    //    sale if stock is short. Stock stops at 0 and the shortfall is noted.
    const remaining = new Map(stockRows.map((r) => [r.ProductID, r.Quantity]));
    for (const line of lines) {
      const before = remaining.get(line.productId);
      const removed = Math.min(before, line.quantity);
      const short = line.quantity - removed;
      remaining.set(line.productId, before - removed);

      await conn.query(
        "UPDATE Inventory SET Quantity = Quantity - ?, UpdatedAt = NOW() WHERE InventoryID = ?",
        [removed, stockOf.get(line.productId).InventoryID]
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
          -removed,
          `Offline sale #${saleId} (${paymentMethod})${short ? `, short by ${short}` : ""}`,
        ]
      );
    }

    await conn.commit();

    // Tell the owner about low stock. This never blocks the response.
    notifyLowStockCrossings(
      storeId,
      stockRows.map((r) => ({ productId: r.ProductID, before: r.Quantity }))
    ).catch((err) => console.error("LOW STOCK NOTIFY ERROR:", err.message));

    return res.status(201).json({ message: "Sale synced successfully", saleId });
  } catch (error) {
    if (conn) await conn.rollback().catch(() => {});
    if (error instanceof SyncError) {
      return res.status(error.status).json({ message: error.message });
    }
    // The same sale arrived twice at the same moment
    if (error.code === "ER_DUP_ENTRY" && String(error.sqlMessage).includes("ClientRequestID")) {
      return res.status(200).json({ message: "Already synced" });
    }
    console.error("SYNC SALE ERROR:", error);
    return res.status(500).json({ message: "Failed to sync sale. Nothing was saved." });
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;