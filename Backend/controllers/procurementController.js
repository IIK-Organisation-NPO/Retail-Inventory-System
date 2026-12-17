const db = require("../config/db");
const { validateRequestInput, validateAcceptInput } = require("../validators/procurementValidator");
const {
  notifyRequestSubmitted,
  notifySuppliersOfRequest,
  notifyOrderPlaced,
} = require("../services/procurementOwnerNotifications");

// Status the supplier side uses for demand rows that are still open.
// Check this against what your supplier demand-requests controller filters on.
const DEMAND_OPEN_STATUS = "Open";

// A request stays open for this many days
const REQUEST_OPEN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

// A purchase order in one of these states takes no more stores
const CLOSED_ORDER_STATUSES = ["Declined", "Dispatched", "Delivered"];

// What the store owner sees for each purchaseorders.Status the supplier sets
//   Pending    -> Ordered       (waiting for the supplier to confirm)
//   Accepted   -> Confirmed     (supplier confirmed the order)
//   Dispatched -> Dispatched
//   Delivered  -> Delivered
//   Declined   -> Can't supply
const ORDER_STAGE_LABELS = {
  Pending: "Ordered",
  Accepted: "Confirmed",
  Dispatched: "Dispatched",
  Delivered: "Delivered",
  Declined: "Can't supply",
};

// Falls back to "Ordered" when the purchase order row is missing or has an unknown status
const orderStageLabel = (orderStatus) => ORDER_STAGE_LABELS[orderStatus] || "Ordered";

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message, ...err.extra });
    }
    console.error("Procurement error:", err);
    return res.status(500).json({ message: "Server error. Please try again." });
  }
};

const parseId = (value) => {
  const text = String(value ?? "").trim();
  return /^\d+$/.test(text) && Number(text) > 0 ? Number(text) : null;
};

const formatShort = (date) =>
  new Date(date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

const formatLong = (date) =>
  new Date(date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const closesAt = (requestDate) => new Date(new Date(requestDate).getTime() + REQUEST_OPEN_DAYS * DAY_MS);

const isQuoteClosed = (quote) =>
  quote.QuoteStatus === "Declined" || CLOSED_ORDER_STATUSES.includes(quote.OrderStatus);

// The store must belong to the signed-in owner and be approved
const getActiveOwnedStoreId = async (storeIdRaw, ownerId) => {
  const storeId = parseId(storeIdRaw);
  if (!storeId) throw new HttpError(400, "Choose a store first.");

  const [rows] = await db.query(
    "SELECT StoreID, Status FROM stores WHERE StoreID = ? AND OwnerID = ?",
    [storeId, ownerId]
  );
  if (rows.length === 0) throw new HttpError(404, "Store not found.");
  if (String(rows[0].Status).toLowerCase() !== "approved") {
    throw new HttpError(403, "This store is not active.", { code: "STORE_NOT_ACTIVE" });
  }
  return storeId;
};

// purchaserequestitem.UnitOfMeasure points at productunits.Unit_id, which is not the
// same table as products.UnitOfMeasure (unitofmeasure). Find the productunits row with
// the product's unit name, or add it the first time that unit is used.
const getProcurementUnitId = async (conn, unitName) => {
  const name = String(unitName || "").trim();
  if (!name) {
    throw new HttpError(400, "Check the fields marked in red.", {
      errors: { productId: "This product has no unit of measure set yet." },
    });
  }

  const find = async () => {
    const [rows] = await conn.query(
      "SELECT Unit_id FROM productunits WHERE UnitName = ? LIMIT 1",
      [name]
    );
    return rows.length > 0 ? rows[0].Unit_id : null;
  };

  let unitId = await find();
  if (unitId) return unitId;

  // Abbreviation is required, unique and at most 10 characters
  await conn.query(
    "INSERT IGNORE INTO productunits (UnitName, Abbreviation) VALUES (?, ?)",
    [name.slice(0, 50), name.slice(0, 10)]
  );

  unitId = await find();
  if (!unitId) {
    // The insert was ignored because the abbreviation clashed with another unit
    throw new HttpError(400, "Check the fields marked in red.", {
      errors: { productId: "This product's unit could not be set up. Ask an admin to add it." },
    });
  }
  return unitId;
};

// Only for old rows saved before purchaserequestitem.Demand_id existed:
// the newest demand row for that product created on or before the request.
const DEMAND_FOR_REQUEST_SQL = `
  (SELECT ad.Demand_id FROM aggregateddemand ad
    WHERE ad.ProductID = pri.ProductID AND ad.CreatedAt <= pr.RequestDate
    ORDER BY ad.CreatedAt DESC, ad.Demand_id DESC LIMIT 1)`;

const DEMAND_ID_SQL = `COALESCE(pri.Demand_id, ${DEMAND_FOR_REQUEST_SQL})`;

// GET /api/procurement/products?storeId=
// Only the products that exist in the selected store (they have an inventory row for it).
const listProducts = handle(async (req, res) => {
  const storeId = await getActiveOwnedStoreId(req.query.storeId, req.user.id);

  const [rows] = await db.query(
    `SELECT p.ProductID AS id, p.ProductName AS name, u.UnitName AS unit
       FROM products p
       LEFT JOIN unitofmeasure u ON u.UnitOfMeasureID = p.UnitOfMeasure
      WHERE EXISTS (
              SELECT 1 FROM inventory i
               WHERE i.ProductID = p.ProductID AND i.StoreID = ?
            )
      ORDER BY p.ProductName`,
    [storeId]
  );
  res.json({ products: rows });
});

// GET /api/procurement?storeId=  -> { requests, quotes }
const getOverview = handle(async (req, res) => {
  const storeId = await getActiveOwnedStoreId(req.query.storeId, req.user.id);

  const [rows] = await db.query(
    `SELECT pr.RequestID, pr.RequestDate, pr.Status, pri.ProductID, pri.Quantity,
            pri.AcceptedQuote_id, p.ProductName, pu.UnitName AS UnitName,
            ${DEMAND_ID_SQL} AS DemandID
       FROM purchaserequest pr
       JOIN purchaserequestitem pri ON pri.Request_id = pr.RequestID
       JOIN products p ON p.ProductID = pri.ProductID
       LEFT JOIN productunits pu ON pu.Unit_id = pri.UnitOfMeasure
      WHERE pr.StoreID = ?
      ORDER BY pr.RequestDate DESC, pr.RequestID DESC`,
    [storeId]
  );

  const demandIds = [...new Set(rows.map((row) => row.DemandID).filter(Boolean))];
  let quoteRows = [];
  if (demandIds.length > 0) {
    [quoteRows] = await db.query(
      `SELECT q.QuoteID, q.SupplierID, q.Demand_id, q.UnitPrice, q.DeliveryDate,
              q.CollectionAvailable, q.CollectionDepot, q.CollectionReadyFrom,
              q.Status AS QuoteStatus, o.Status AS OrderStatus, s.CompanyName
         FROM supplierquotes q
         JOIN supplier s ON s.SupplierID = q.SupplierID
         LEFT JOIN purchaseorders o
                ON o.SupplierID = q.SupplierID AND o.Demand_id = q.Demand_id
        WHERE q.Demand_id IN (?) AND q.UnitPrice IS NOT NULL`,
      [demandIds]
    );
  }

  const now = Date.now();
  const requests = rows.map((row) => {
    const closes = closesAt(row.RequestDate);
    let status = "Pending";
    if (row.Status === "Ordered") status = "Ordered";
    else if (row.Status !== "Pending" || closes.getTime() < now) status = "Closed";
    else if (quoteRows.some((quote) => quote.Demand_id === row.DemandID && !isQuoteClosed(quote))) {
      status = "Quoted";
    }

    // Where the order is now (Ordered / Confirmed / Dispatched / Delivered / Can't supply),
    // read from the purchase order of the quote this request accepted
    let orderStage = null;
    if (status === "Ordered") {
      const accepted = quoteRows.find((quote) => quote.QuoteID === row.AcceptedQuote_id);
      orderStage = orderStageLabel(accepted ? accepted.OrderStatus : null);
    }

    return {
      id: row.RequestID,
      product: row.ProductName,
      unit: row.UnitName || "",
      quantity: row.Quantity,
      closes: formatShort(closes),
      status,
      orderStage,
    };
  });

  const quotes = [];
  rows.forEach((row, index) => {
    const request = requests[index];
    quoteRows
      .filter((quote) => quote.Demand_id === row.DemandID)
      .forEach((quote) => {
        let status = "New";
        if (request.status === "Ordered") {
          // The accepted quote follows the supplier's order stage
          status = row.AcceptedQuote_id === quote.QuoteID
            ? orderStageLabel(quote.OrderStatus)
            : "Not selected";
        } else if (isQuoteClosed(quote)) {
          status = "Unavailable";
        } else if (request.status === "Closed") {
          status = "Closed";
        }

        const collectionAvailable = Boolean(quote.CollectionAvailable) && Boolean(quote.CollectionDepot);

        quotes.push({
          id: `${request.id}-${quote.QuoteID}`,
          quoteId: quote.QuoteID,
          requestId: request.id,
          product: request.product,
          unit: request.unit,
          supplier: quote.CompanyName,
          unitPrice: Number(quote.UnitPrice),
          delivery: quote.DeliveryDate ? `Delivery ${formatShort(quote.DeliveryDate)}` : "Delivery date to be confirmed",
          deliveryDate: quote.DeliveryDate ? formatLong(quote.DeliveryDate) : "the agreed date",
          collectionAvailable,
          collectionDepot: collectionAvailable ? quote.CollectionDepot : "",
          collectionDate: collectionAvailable && quote.CollectionReadyFrom
            ? formatLong(quote.CollectionReadyFrom)
            : "",
          status,
        });
      });
  });

  res.json({ requests, quotes });
});

// POST /api/procurement/requests  { storeId, productId, quantity }
const createRequest = handle(async (req, res) => {
  const storeId = await getActiveOwnedStoreId(req.body.storeId, req.user.id);

  const { errors, values } = validateRequestInput(req.body);
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, "Check the fields marked in red.", { errors });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [products] = await conn.query(
      `SELECT p.ProductID, p.ProductName, p.UnitOfMeasure, u.UnitName
         FROM products p
         LEFT JOIN unitofmeasure u ON u.UnitOfMeasureID = p.UnitOfMeasure
        WHERE p.ProductID = ?`,
      [values.productId]
    );
    if (products.length === 0) {
      throw new HttpError(400, "Check the fields marked in red.", {
        errors: { productId: "Choose a product from the list." },
      });
    }
    const product = products[0];

    // The product must exist in this store, not only in another store
    const [inStore] = await conn.query(
      "SELECT 1 FROM inventory WHERE StoreID = ? AND ProductID = ? LIMIT 1",
      [storeId, product.ProductID]
    );
    if (inStore.length === 0) {
      throw new HttpError(400, "Check the fields marked in red.", {
        errors: { productId: "This product does not exist in this store. Choose a product from the list." },
      });
    }

    // The unit id the procurement tables expect (productunits.Unit_id)
    const procurementUnitId = await getProcurementUnitId(conn, product.UnitName);

    // One open request per product per store
    const [duplicates] = await conn.query(
      `SELECT pr.RequestID
         FROM purchaserequest pr
         JOIN purchaserequestitem pri ON pri.Request_id = pr.RequestID
        WHERE pr.StoreID = ? AND pri.ProductID = ? AND pr.Status = 'Pending'
          AND pr.RequestDate > DATE_SUB(NOW(), INTERVAL ${REQUEST_OPEN_DAYS} DAY)`,
      [storeId, values.productId]
    );
    if (duplicates.length > 0) {
      throw new HttpError(409, "Check the fields marked in red.", {
        errors: { productId: "You already have an open request for this product." },
      });
    }

    // Join the newest open demand for this product that has no quotes yet.
    // Once a supplier has quoted, the total must not change, so a new demand row starts.
    const [openDemand] = await conn.query(
      `SELECT ad.Demand_id
         FROM aggregateddemand ad
        WHERE ad.ProductID = ? AND ad.Status = ?
          AND NOT EXISTS (SELECT 1 FROM supplierquotes q WHERE q.Demand_id = ad.Demand_id)
        ORDER BY ad.CreatedAt DESC, ad.Demand_id DESC
        LIMIT 1
        FOR UPDATE`,
      [product.ProductID, DEMAND_OPEN_STATUS]
    );

    // The demand row closes when its latest request closes (request date + REQUEST_OPEN_DAYS)
    let demandId;
    if (openDemand.length > 0) {
      demandId = openDemand[0].Demand_id;
      await conn.query(
        `UPDATE aggregateddemand
            SET TotalQuantity = TotalQuantity + ?,
                ClosesAt = GREATEST(
                  COALESCE(ClosesAt, CURDATE()),
                  DATE_ADD(CURDATE(), INTERVAL ${REQUEST_OPEN_DAYS} DAY)
                )
          WHERE Demand_id = ?`,
        [values.quantity, demandId]
      );
    } else {
      const [demandResult] = await conn.query(
        `INSERT INTO aggregateddemand (ProductID, UnitOfMeasure, TotalQuantity, Status, ClosesAt)
         VALUES (?, ?, ?, ?, DATE_ADD(CURDATE(), INTERVAL ${REQUEST_OPEN_DAYS} DAY))`,
        [product.ProductID, product.UnitName || "", values.quantity, DEMAND_OPEN_STATUS]
      );
      demandId = demandResult.insertId;
    }

    const [requestResult] = await conn.query(
      "INSERT INTO purchaserequest (StoreID, Status) VALUES (?, 'Pending')",
      [storeId]
    );
    const requestId = requestResult.insertId;

    await conn.query(
      `INSERT INTO purchaserequestitem (Request_id, ProductID, Quantity, UnitOfMeasure, Demand_id)
       VALUES (?, ?, ?, ?, ?)`,
      [requestId, product.ProductID, values.quantity, procurementUnitId, demandId]
    );

    await conn.commit();

    // Tell the owner (in the app and by email), then every matching supplier.
    // Neither blocks or undoes the request.
    notifyRequestSubmitted(requestId);
    notifySuppliersOfRequest(requestId);

    res.status(201).json({
      message: "Request submitted.",
      request: {
        id: requestId,
        product: product.ProductName,
        quantity: values.quantity,
        closes: formatShort(closesAt(new Date())),
        status: "Pending",
        orderStage: null,
      },
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

// POST /api/procurement/quotes/:quoteId/accept
// body: { storeId, requestId, fulfillmentMethod: "Delivery" | "Collection", confirmed }
const acceptQuote = handle(async (req, res) => {
  const storeId = await getActiveOwnedStoreId(req.body.storeId, req.user.id);

  const quoteId = parseId(req.params.quoteId);
  const requestId = parseId(req.body.requestId);
  if (!quoteId || !requestId) throw new HttpError(400, "Choose a quote to accept.");

  const { errors, values } = validateAcceptInput(req.body);
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, "Check the fields marked in red.", { errors });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [requests] = await conn.query(
      `SELECT pr.RequestID, pr.RequestDate, pr.Status, pri.RequestItem_id, pri.Quantity,
              ${DEMAND_ID_SQL} AS DemandID
         FROM purchaserequest pr
         JOIN purchaserequestitem pri ON pri.Request_id = pr.RequestID
        WHERE pr.RequestID = ? AND pr.StoreID = ?
        FOR UPDATE`,
      [requestId, storeId]
    );
    if (requests.length === 0) throw new HttpError(404, "Request not found.");

    const request = requests[0];
    if (request.Status !== "Pending") {
      throw new HttpError(409, "This request has already been ordered or closed.");
    }
    if (closesAt(request.RequestDate).getTime() < Date.now()) {
      throw new HttpError(409, "This request has closed.");
    }

    // FOR UPDATE makes stores accepting the same quote take turns
    const [quotes] = await conn.query(
      `SELECT QuoteID, SupplierID, Demand_id, DeliveryDate, Quantity, Status,
              CollectionAvailable, CollectionDepot
         FROM supplierquotes
        WHERE QuoteID = ? AND Demand_id = ? AND UnitPrice IS NOT NULL
        FOR UPDATE`,
      [quoteId, request.DemandID]
    );
    if (quotes.length === 0) {
      throw new HttpError(404, "That quote is not available for this request.");
    }
    const quote = quotes[0];

    // One purchase order per supplier and demand, shared by every store that accepts
    const [existingOrders] = await conn.query(
      "SELECT PurchaseOrderID, Status FROM purchaseorders WHERE SupplierID = ? AND Demand_id = ? FOR UPDATE",
      [quote.SupplierID, quote.Demand_id]
    );
    if (
      quote.Status === "Declined" ||
      existingOrders.some((order) => CLOSED_ORDER_STATUSES.includes(order.Status))
    ) {
      throw new HttpError(409, "This quote is no longer available.");
    }

    // Stores together cannot accept more than the supplier quoted
    if (quote.Quantity !== null) {
      const [[taken]] = await conn.query(
        `SELECT COALESCE(SUM(Quantity), 0) AS Units
           FROM purchaserequestitem
          WHERE AcceptedQuote_id = ?
          FOR UPDATE`,
        [quoteId]
      );
      const left = Math.max(0, quote.Quantity - Number(taken.Units));
      if (request.Quantity > left) {
        throw new HttpError(409, `This supplier only has ${left} units left, and you requested ${request.Quantity}.`);
      }
    }

    if (
      values.fulfillmentMethod === "Collection" &&
      !(quote.CollectionAvailable && quote.CollectionDepot)
    ) {
      throw new HttpError(400, "Check the fields marked in red.", {
        errors: { fulfillmentMethod: "This supplier does not offer collection. Choose delivery." },
      });
    }

    // Copy the address now, so the supplier's list does not change if the store edits it later
    let deliveryAddress;
    if (values.fulfillmentMethod === "Collection") {
      deliveryAddress = `Collect from ${quote.CollectionDepot}`;
    } else {
      const [stores] = await conn.query(
        "SELECT Address, Municipality, Province FROM stores WHERE StoreID = ?",
        [storeId]
      );
      const store = stores[0] || {};
      deliveryAddress = [store.Address, store.Municipality, store.Province]
        .filter(Boolean)
        .join(", ");
    }
    deliveryAddress = deliveryAddress.slice(0, 255);

    await conn.query("UPDATE purchaserequest SET Status = 'Ordered' WHERE RequestID = ?", [requestId]);

    await conn.query(
      `UPDATE purchaserequestitem
          SET AcceptedQuote_id = ?, FulfillmentMethod = ?, ConfirmedAt = NOW(), DeliveryAddress = ?
        WHERE RequestItem_id = ?`,
      [quoteId, values.fulfillmentMethod, deliveryAddress, request.RequestItem_id]
    );

    if (existingOrders.length === 0) {
      await conn.query(
        `INSERT INTO purchaseorders (SupplierID, Demand_id, DueDate, Status)
         VALUES (?, ?, ?, 'Pending')`,
        [quote.SupplierID, quote.Demand_id, quote.DeliveryDate]
      );
    }

    await conn.query("UPDATE supplierquotes SET Status = 'Accepted' WHERE QuoteID = ?", [quoteId]);

    await conn.commit();

    // Tell the owner the order was placed (in the app and by email). Never blocks the order.
    notifyOrderPlaced(requestId);

    res.json({ message: "Order confirmed.", requestId });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = { listProducts, getOverview, createRequest, acceptQuote };