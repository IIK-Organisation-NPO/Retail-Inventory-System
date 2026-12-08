const db = require('../config/db');

// --- GET MY REQUESTS & QUOTES ---
exports.getMyProcurementData = async (req, res) => {
  const ownerId = req.user.id;
  const rawStoreId = req.query.storeId;
  const requestedStoreId = rawStoreId === undefined ? null : Number(rawStoreId);

  if (
    rawStoreId !== undefined &&
    (!/^[1-9]\d*$/.test(rawStoreId) || !Number.isSafeInteger(requestedStoreId))
  ) {
    return res.status(400).json({ message: "A valid storeId is required." });
  }

  try {
    // 1. Get the owner's approved store
    const storeSql = `SELECT StoreID FROM Stores
      WHERE OwnerID = ? AND Status = 'Approved'
      ${requestedStoreId ? 'AND StoreID = ?' : ''}
      ORDER BY StoreID LIMIT 1`;
    const storeParams = requestedStoreId
      ? [ownerId, requestedStoreId]
      : [ownerId];
    const [stores] = await db.query(storeSql, storeParams);
    
    if (stores.length === 0) {
      return res.status(404).json({ message: "No approved store found for this owner." });
    }
    
    const storeId = stores[0].StoreID;

    // 2. Fetch requests and their items
    const [requests] = await db.query(`
      SELECT 
        pr.RequestID AS id, 
        pri.RequestItem_id AS itemId,
        pr.Status AS status, 
        pr.RequestDate AS requestDate,
        pri.Quantity AS quantity, 
        p.ProductName AS product, 
        u.UnitName AS unit
      FROM PurchaseRequest pr
      JOIN PurchaseRequestItem pri ON pr.RequestID = pri.Request_id
      JOIN Products p ON pri.Product_id = p.ProductID
      LEFT JOIN UnitOfMeasure u ON pri.UnitOfMeasure = u.UnitOfMeasureID
      WHERE pr.StoreID = ?
      ORDER BY pr.RequestDate DESC
    `, [storeId]);

    // 3. Fetch quotes for these requests
    const [quotes] = await db.query(`
      SELECT DISTINCT 
        sq.QuoteID AS id, 
        pr.RequestID AS requestId,
        sq.UnitPrice AS unitPrice, 
        sq.DeliveryDate AS delivery,
        sq.QuoteDate AS quoteDate, 
        sq.Status AS status, 
        s.CompanyName AS supplier,
        p.ProductName AS product
      FROM SupplierQuotes sq
      JOIN AggregatedDemand ad ON sq.RequestID = ad.Demand_id
      JOIN Products p ON ad.Product_id = p.ProductID
      JOIN Supplier s ON sq.SupplierID = s.SupplierID
      JOIN PurchaseRequestItem pri ON pri.Product_id = ad.Product_id
      JOIN PurchaseRequest pr ON pr.RequestID = pri.Request_id
      WHERE pr.StoreID = ?
      ORDER BY sq.QuoteDate DESC
    `, [storeId]);

    // Map data to match what the frontend expects
    const formattedRequests = requests.map(r => ({
      id: r.id,
      itemId: r.itemId,
      product: r.product,
      quantity: r.quantity,
      closes: new Date(r.requestDate).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' }),
      status: r.status || 'Pending',
      unit: r.unit || ''
    }));

    const formattedQuotes = quotes.map(q => ({
      id: q.id,
      requestId: q.requestId,
      product: q.product,
      supplier: q.supplier,
      unitPrice: Number(q.unitPrice),
      delivery: q.delivery
        ? new Date(q.delivery).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Delivery details pending',
      status: q.status || 'New'
    }));

    res.status(200).json({ requests: formattedRequests, quotes: formattedQuotes });
  } catch (error) {
    console.error("PROCUREMENT GET ERROR:", error);
    res.status(500).json({ message: "Database error while loading procurement data." });
  }
};

// --- CREATE A NEW REQUEST ---
exports.createRequest = async (req, res) => {
  const ownerId = req.user.id;
  const body = req.body || {};
  const productId = Number(body.productId);
  const quantity = Number(body.quantity);
  const rawStoreId = body.storeId;
  const requestedStoreId = rawStoreId === undefined || rawStoreId === null || rawStoreId === ""
    ? null
    : Number(rawStoreId);

  if (!Number.isSafeInteger(productId) || productId < 1 ||
      !Number.isSafeInteger(quantity) || quantity < 1) {
    return res.status(400).json({ message: "Product and quantity are required." });
  }
  if (
    requestedStoreId !== null &&
    (!/^[1-9]\d*$/.test(String(rawStoreId)) || !Number.isSafeInteger(requestedStoreId))
  ) {
    return res.status(400).json({ message: "A valid storeId is required." });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    // 1. Verify the selected store belongs to this owner.
    const storeSql = `SELECT StoreID FROM Stores
      WHERE OwnerID = ? AND Status = 'Approved'
      ${requestedStoreId ? 'AND StoreID = ?' : ''}
      ORDER BY StoreID LIMIT 1`;
    const storeParams = requestedStoreId
      ? [ownerId, requestedStoreId]
      : [ownerId];
    const [stores] = await conn.query(storeSql, storeParams);
    if (stores.length === 0) {
      await conn.rollback();
      return res.status(404).json({ message: "No approved store found for this owner." });
    }
    const storeId = stores[0].StoreID;

    // 2. Confirm the product is in this store's catalogue and get its unit.
    const [[product]] = await conn.query(
      `SELECT p.UnitOfMeasure AS unitOfMeasureId, u.UnitName AS unitName
         FROM Products p
         JOIN Inventory i ON i.ProductID = p.ProductID AND i.StoreID = ?
         LEFT JOIN UnitOfMeasure u ON u.UnitOfMeasureID = p.UnitOfMeasure
        WHERE p.ProductID = ?
        LIMIT 1`,
      [storeId, productId]
    );
    if (!product) {
      await conn.rollback();
      return res.status(404).json({ message: "Product not found in the selected store." });
    }

    const unitOfMeasureId = Number(product.unitOfMeasureId);
    if (!Number.isSafeInteger(unitOfMeasureId) || unitOfMeasureId < 1) {
      await conn.rollback();
      return res.status(409).json({ message: "The selected product has no valid unit of measure." });
    }
    const unitName = product.unitName || "units";

    // 3. Create the store request and its item.
    const [requestResult] = await conn.query(
      'INSERT INTO PurchaseRequest (StoreID, RequestDate, Status) VALUES (?, NOW(), "Pending")',
      [storeId]
    );
    const requestId = requestResult.insertId;

    await conn.query(
      'INSERT INTO PurchaseRequestItem (Request_id, Product_id, Quantity, UnitOfMeasure) VALUES (?, ?, ?, ?)',
      [requestId, productId, quantity, unitOfMeasureId]
    );

    const [demand] = await conn.query(
      `SELECT Demand_id FROM AggregatedDemand
        WHERE Product_id = ? AND UnitOfMeasure = ? AND Status = 'Open'
        ORDER BY Demand_id LIMIT 1 FOR UPDATE`,
      [productId, unitName]
    );

    if (demand.length > 0) {
      await conn.query(
        'UPDATE AggregatedDemand SET TotalQuantity = TotalQuantity + ? WHERE Demand_id = ?',
        [quantity, demand[0].Demand_id]
      );
    } else {
      await conn.query(
        `INSERT INTO AggregatedDemand
          (Product_id, UnitOfMeasure, TotalQuantity, Status, ClosingDate)
         VALUES (?, ?, ?, 'Open', DATE_ADD(NOW(), INTERVAL 7 DAY))`,
        [productId, unitName, quantity]
      );
    }

    await conn.commit();
    res.status(201).json({ message: "Request submitted successfully", requestId });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (rollbackError) {
        console.error("CREATE REQUEST ROLLBACK ERROR:", rollbackError);
      }
    }
    console.error("CREATE REQUEST ERROR:", error);
    res.status(500).json({ message: error.message || "Failed to create request" });
  } finally {
    if (conn) conn.release();
  }
};

// --- CONFIRM OR DECLINE A QUOTE ---
exports.respondToQuote = async (req, res) => {
  const { quoteId: rawQuoteId } = req.params;
  const quoteId = Number(rawQuoteId);
  const { action } = req.body || {};

  if (!/^[1-9]\d*$/.test(rawQuoteId) || !Number.isSafeInteger(quoteId)) {
    return res.status(400).json({ message: "A valid quote ID is required." });
  }
  if (!['accept', 'decline'].includes(action)) {
    return res.status(400).json({ message: "Action must be 'accept' or 'decline'." });
  }

  let conn;

  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [[quote]] = await conn.query(
      `SELECT QuoteID, SupplierID, RequestID AS DemandID, DeliveryDate, Status
         FROM SupplierQuotes
        WHERE QuoteID = ?
        FOR UPDATE`,
      [quoteId]
    );
    if (!quote) {
      await conn.rollback();
      return res.status(404).json({ message: "Quote not found." });
    }

    if (!['Pending', 'New'].includes(quote.Status)) {
      await conn.rollback();
      return res.status(409).json({ message: "This quote has already been processed." });
    }

    if (action === 'accept') {
      const [[demand]] = await conn.query(
        `SELECT Demand_id, Status
           FROM AggregatedDemand
          WHERE Demand_id = ?
          FOR UPDATE`,
        [quote.DemandID]
      );
      if (!demand || !['Open', 'Pending'].includes(demand.Status)) {
        await conn.rollback();
        return res.status(409).json({ message: "This demand is no longer open for ordering." });
      }

      await conn.query(
        `UPDATE SupplierQuotes
            SET Status = 'Ordered'
          WHERE QuoteID = ?`,
        [quoteId]
      );
      await conn.query(
        `UPDATE SupplierQuotes
            SET Status = 'Declined'
          WHERE RequestID = ? AND QuoteID <> ? AND Status IN ('Pending', 'New')`,
        [quote.DemandID, quoteId]
      );
      await conn.query(
        `UPDATE AggregatedDemand
            SET Status = 'Closed'
          WHERE Demand_id = ?`,
        [quote.DemandID]
      );
      await conn.query(
        `INSERT INTO PurchaseOrders (SupplierID, Demand_id, DueDate, Status)
         VALUES (?, ?, ?, 'Pending')`,
        [quote.SupplierID, quote.DemandID, quote.DeliveryDate]
      );
    } else {
      await conn.query(
        `UPDATE SupplierQuotes
            SET Status = 'Declined'
          WHERE QuoteID = ?`,
        [quoteId]
      );
    }

    await conn.commit();
    res.status(200).json({ message: `Quote ${action}ed successfully.`, quoteId });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (rollbackError) {
        console.error("RESPOND QUOTE ROLLBACK ERROR:", rollbackError);
      }
    }
    console.error("RESPOND QUOTE ERROR:", error);
    res.status(500).json({ message: "Failed to update quote status." });
  } finally {
    if (conn) conn.release();
  }
};