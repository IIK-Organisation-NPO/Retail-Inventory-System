const db = require('../config/db');
const {
  loadStoresOnQuote,
  notifyOrderStatus,
} = require('../services/procurementOwnerNotifications');

// action -> status change a supplier is allowed to make
const ACTIONS = {
  accept:   { from: 'Pending',    to: 'Accepted' },
  decline:  { from: 'Pending',    to: 'Declined' },
  dispatch: { from: 'Accepted',   to: 'Dispatched' },
  deliver:  { from: 'Dispatched', to: 'Delivered' },
};

// purchaseorders has no price or quantity, so they come from this supplier's
// quotation on the same demand. AcceptedUnits is what the stores actually ordered.
const SELECT_ORDERS = `
  SELECT o.PurchaseOrderID, o.Demand_id, o.Status,
         DATE_FORMAT(o.DueDate, '%Y-%m-%d')   AS DueDate,
         DATE_FORMAT(o.CreatedAt, '%Y-%m-%d') AS OrderedOn,
         p.ProductName, d.UnitOfMeasure,
         q.QuoteID, q.UnitPrice, q.Quantity, q.MinimumOrder,
         (SELECT COALESCE(SUM(pri.Quantity), 0)
            FROM purchaserequestitem pri
           WHERE pri.Demand_id = o.Demand_id AND pri.AcceptedQuote_id = q.QuoteID) AS AcceptedUnits
    FROM purchaseorders o
    LEFT JOIN aggregateddemand d ON d.Demand_id = o.Demand_id
    LEFT JOIN products p ON p.ProductID = d.ProductID
    LEFT JOIN supplierquotes q
           ON q.Demand_id = o.Demand_id AND q.SupplierID = o.SupplierID
   WHERE o.SupplierID = ?`;

const number = (value) => (value === null || value === undefined ? null : Number(value));

const formatLong = (value) =>
  value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric',
      })
    : '';

// Units stores accepted. Falls back to the quoted quantity for orders made before stores
// recorded which quote they accepted. A declined order has released its stores.
const orderedUnits = (r) => {
  if (r.Status === 'Declined') return Number(r.AcceptedUnits);
  return Number(r.AcceptedUnits) > 0 ? Number(r.AcceptedUnits) : number(r.Quantity);
};

const toOrder = (r, deliveries = [], others = { stores: 0, units: 0 }) => {
  const unitPrice = number(r.UnitPrice);
  const quantity = orderedUnits(r);
  return {
    id: r.PurchaseOrderID,
    reference: `PO-${String(r.PurchaseOrderID).padStart(4, '0')}`,
    demandId: r.Demand_id,
    quoteId: r.QuoteID,
    product: r.ProductName || null,
    unit: r.UnitOfMeasure || null,
    quantity,
    unitPrice,
    minimumOrder: number(r.MinimumOrder),
    total: unitPrice !== null && quantity !== null ? Math.round(unitPrice * quantity * 100) / 100 : null,
    dueDate: r.DueDate,
    orderedOn: r.OrderedOn,
    status: r.Status,
    // Only stores that accepted this supplier's quote are named
    storesInRequest: deliveries.length + others.stores,
    deliveries,
    // Other stores are never named, only counted
    notInOrder: others.units > 0 ? [{ store: 'Other stores', units: others.units }] : [],
  };
};

// Delivery lists and "not in this order" totals for a set of orders
const loadStoreDetails = async (supplierId, orderIds) => {
  const deliveries = {};
  const others = {};
  if (orderIds.length === 0) return { deliveries, others };

  const [accepted] = await db.query(
    `SELECT o.PurchaseOrderID, s.StoreName, pri.DeliveryAddress, pri.FulfillmentMethod,
            pri.Quantity, s.ContactNumber, ow.Name AS OwnerName, ow.Surname AS OwnerSurname,
            DATE_FORMAT(q.CollectionReadyFrom, '%Y-%m-%d') AS CollectionReadyFrom
       FROM purchaseorders o
       JOIN supplierquotes q ON q.Demand_id = o.Demand_id AND q.SupplierID = o.SupplierID
       JOIN purchaserequestitem pri ON pri.Demand_id = o.Demand_id AND pri.AcceptedQuote_id = q.QuoteID
       JOIN purchaserequest pr ON pr.RequestID = pri.Request_id
       JOIN stores s ON s.StoreID = pr.StoreID
       LEFT JOIN owner ow ON ow.OwnerID = s.OwnerID
      WHERE o.SupplierID = ? AND o.PurchaseOrderID IN (?)
      ORDER BY pri.ConfirmedAt, pri.RequestItem_id`,
    [supplierId, orderIds]
  );
  accepted.forEach((a) => {
    const collection = a.FulfillmentMethod === 'Collection';
    const readyFrom = formatLong(a.CollectionReadyFrom);
    let address = a.DeliveryAddress || '';
    if (collection && readyFrom) address = `${address}, from ${readyFrom}`;
    else if (!collection && address) address = `Deliver to ${address}`;

    (deliveries[a.PurchaseOrderID] = deliveries[a.PurchaseOrderID] || []).push({
      store: a.StoreName,
      address,
      fulfillment: collection ? 'collection' : 'delivery',
      collectionReadyFrom: collection ? a.CollectionReadyFrom : null,
      contact: [a.OwnerName, a.OwnerSurname].filter(Boolean).join(' '),
      phone: a.ContactNumber || '',
      units: a.Quantity,
    });
  });

  const [notIn] = await db.query(
    `SELECT o.PurchaseOrderID, COUNT(DISTINCT pr.StoreID) AS Stores, SUM(pri.Quantity) AS Units
       FROM purchaseorders o
       JOIN supplierquotes q ON q.Demand_id = o.Demand_id AND q.SupplierID = o.SupplierID
       JOIN purchaserequestitem pri ON pri.Demand_id = o.Demand_id
            AND (pri.AcceptedQuote_id IS NULL OR pri.AcceptedQuote_id <> q.QuoteID)
       JOIN purchaserequest pr ON pr.RequestID = pri.Request_id
      WHERE o.SupplierID = ? AND o.PurchaseOrderID IN (?)
      GROUP BY o.PurchaseOrderID`,
    [supplierId, orderIds]
  );
  notIn.forEach((n) => {
    others[n.PurchaseOrderID] = { stores: Number(n.Stores), units: Number(n.Units) };
  });

  return { deliveries, others };
};

// GET /api/supplier/orders
exports.list = async (req, res) => {
  try {
    const [rows] = await db.query(
      `${SELECT_ORDERS} ORDER BY o.CreatedAt DESC, o.PurchaseOrderID DESC`,
      [req.user.id]
    );
    const [[supplier]] = await db.query(
      'SELECT CompanyName FROM supplier WHERE SupplierID = ?',
      [req.user.id]
    );
    const { deliveries, others } = await loadStoreDetails(
      req.user.id,
      rows.map((r) => r.PurchaseOrderID)
    );
    return res.status(200).json({
      companyName: supplier ? supplier.CompanyName : '',
      orders: rows.map((r) => toOrder(r, deliveries[r.PurchaseOrderID], others[r.PurchaseOrderID])),
    });
  } catch (err) {
    console.error('SUPPLIER ORDERS LIST ERROR:', err);
    return res.status(500).json({ message: 'Could not load your orders.' });
  }
};

// GET /api/supplier/orders/:id
exports.getOne = async (req, res) => {
  try {
    const [[row]] = await db.query(`${SELECT_ORDERS} AND o.PurchaseOrderID = ?`, [
      req.user.id,
      req.params.id,
    ]);
    if (!row) return res.status(404).json({ message: 'Order not found.' });
    const { deliveries, others } = await loadStoreDetails(req.user.id, [row.PurchaseOrderID]);
    return res.status(200).json({
      order: toOrder(row, deliveries[row.PurchaseOrderID], others[row.PurchaseOrderID]),
    });
  } catch (err) {
    console.error('SUPPLIER ORDER GET ERROR:', err);
    return res.status(500).json({ message: 'Could not load the order.' });
  }
};

// PATCH /api/supplier/orders/:id/:action
exports.updateStatus = async (req, res) => {
  const { action, id } = req.params;
  if (!Object.hasOwn(ACTIONS, action)) {
    return res.status(404).json({ message: 'Unknown order action.' });
  }
  const { from, to } = ACTIONS[action];

  const reason = String((req.body && req.body.reason) || '').trim().slice(0, 100);
  const note = String((req.body && req.body.note) || '').trim().slice(0, 500);
  if (action === 'decline' && !reason) {
    return res.status(400).json({ message: 'Choose a reason.' });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const fail = async (status, message) => {
      await conn.rollback();
      return res.status(status).json({ message });
    };

    // Lock the order and its quote so a store cannot accept while this runs
    await conn.query(
      `SELECT q.QuoteID
         FROM purchaseorders o
         JOIN supplierquotes q ON q.Demand_id = o.Demand_id AND q.SupplierID = o.SupplierID
        WHERE o.PurchaseOrderID = ? AND o.SupplierID = ?
        FOR UPDATE`,
      [id, req.user.id]
    );
    const [[row]] = await conn.query(`${SELECT_ORDERS} AND o.PurchaseOrderID = ?`, [req.user.id, id]);
    if (!row) return await fail(404, 'Order not found.');
    if (row.Status !== from) return await fail(409, `Only a ${from} order can be marked ${to}.`);

    // The order only goes ahead once stores have accepted at least the supplier's minimum
    if (action === 'accept') {
      const units = orderedUnits(row);
      const minimum = number(row.MinimumOrder);
      if (minimum !== null && units !== null && units < minimum) {
        return await fail(409, `Only ${units} of ${minimum} units accepted so far. Your minimum order is ${minimum}.`);
      }
    }

    // The stores on this order, to tell their owners afterwards. This must be read BEFORE
    // the updates below: declining clears AcceptedQuote_id on the stores' requests.
    const storesOnOrder = await loadStoresOnQuote(conn, row.QuoteID);

    await conn.query('UPDATE purchaseorders SET Status = ? WHERE PurchaseOrderID = ?', [to, id]);

    if (action === 'decline' && row.QuoteID) {
      await conn.query("UPDATE supplierquotes SET Status = 'Declined' WHERE QuoteID = ?", [row.QuoteID]);
      // Reopen the stores' requests with a fresh 7 days
      await conn.query(
        `UPDATE purchaserequestitem pri
           JOIN purchaserequest pr ON pr.RequestID = pri.Request_id
            SET pr.Status = 'Pending', pr.RequestDate = NOW(),
                pri.AcceptedQuote_id = NULL, pri.FulfillmentMethod = NULL,
                pri.ConfirmedAt = NULL, pri.DeliveryAddress = NULL
          WHERE pri.AcceptedQuote_id = ?`,
        [row.QuoteID]
      );
    }

    await conn.commit();

    // Tell every store owner on this order (in the app and by email).
    // It never blocks or undoes the status change. The supplier's reason and note are not shared.
    notifyOrderStatus({
      action,
      orderId: id,
      supplierId: req.user.id,
      product: row.ProductName,
      dueDate: row.DueDate,
      stores: storesOnOrder,
    });

    // purchaseorders has no reason column, so it is kept in a notification.
    if (action === 'decline') {
      try {
        await db.query(
          `INSERT INTO notifications (SupplierID, Title, Message, NotificationType)
           VALUES (?, ?, ?, 'orders')`,
          [req.user.id, `Order PO-${String(id).padStart(4, '0')} declined`,
            note ? `Reason: ${reason}. ${note}` : `Reason: ${reason}.`]
        );
      } catch (noteErr) {
        console.error('SUPPLIER ORDER NOTIFICATION ERROR:', noteErr);
      }
    }

    return res.status(200).json({ message: `Order marked ${to}.`, status: to });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    console.error('SUPPLIER ORDER UPDATE ERROR:', err);
    return res.status(500).json({ message: 'Could not update the order.' });
  } finally {
    if (conn) conn.release();
  }
};