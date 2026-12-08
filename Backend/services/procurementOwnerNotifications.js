// Backend/services/procurementOwnerNotifications.js
//
// Tells the store owner about every procurement movement:
//   request submitted      (owner)     -> notifyRequestSubmitted
//   request submitted      (owner)     -> notifySuppliersOfRequest (tells every approved supplier)
//   quote received         (supplier)  -> notifyQuoteReceived
//   quote accepted         (owner)     -> notifyOrderPlaced
//   order confirmed / declined / dispatched / delivered (supplier) -> notifyOrderStatus
//
// Request, order and delivery updates use the 'procurementUpdates' event, which is mandatory:
// always in the app AND by email (email only goes to a verified email address).
// "New quote" uses the owner's own 'supplierQuote' setting for email, but is always in the app.
//
// notifications.NotificationType is an enum: 'stock','quotes','system','requests','orders'.
//
// Every function here catches its own errors, so a failed notification can never undo a
// saved request, quote or order. Call them AFTER the database transaction has committed.
const db = require('../config/db');
const { notifyOwner } = require('./ownerNotificationService');

// Works whether config/db exports a callback pool or a promise pool
const pool = typeof db.promise === 'function' ? db.promise() : db;

const formatDate = (value) => {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const money = (value) => `R${Number(value).toFixed(2)}`;
const poRef = (id) => `PO-${String(id).padStart(4, '0')}`;
const amount = (quantity, unit) => `${quantity}${unit ? ` ${unit}` : ''}`;

const safely = (label, fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (err) {
    console.error(`${label} NOTIFICATION ERROR:`, err);
  }
};

// Where and when the goods arrive, for one store's part of an order
const fulfilmentText = (r) => {
  if (r.FulfillmentMethod === 'Collection') {
    const from = formatDate(r.CollectionReadyFrom);
    return `${r.DeliveryAddress || 'Collection'}${from ? `, from ${from}` : ''}`;
  }
  return r.DueDate ? `Delivery expected by ${formatDate(r.DueDate)}` : 'Delivery date to be confirmed';
};

// ---------------------------------------------------------------------------
// Owner submits a request
// ---------------------------------------------------------------------------
const notifyRequestSubmitted = safely('REQUEST SUBMITTED', async (requestId) => {
  const [rows] = await pool.query(
    `SELECT s.OwnerID, s.StoreID, s.StoreName, pri.Quantity, p.ProductName, u.UnitName
       FROM purchaserequest pr
       JOIN purchaserequestitem pri ON pri.Request_id = pr.RequestID
       JOIN stores s ON s.StoreID = pr.StoreID
       JOIN products p ON p.ProductID = pri.ProductID
       LEFT JOIN productunits u ON u.Unit_id = pri.UnitOfMeasure
      WHERE pr.RequestID = ?`,
    [requestId]
  );

  for (const r of rows) {
    await notifyOwner(r.OwnerID, 'procurementUpdates', {
      title: `Request submitted: ${r.ProductName}`,
      message: `Your request for ${amount(r.Quantity, r.UnitName)} of ${r.ProductName} for ${r.StoreName} was submitted. Suppliers can now send quotes.`,
      type: 'requests',
      storeId: r.StoreID,
    });
  }
});

// ---------------------------------------------------------------------------
// Owner submits a request: demand requests are open to every approved supplier,
// so every approved and active supplier gets a notification.
// Store names and contact details are not included.
// ---------------------------------------------------------------------------
const notifySuppliersOfRequest = safely('SUPPLIER NEW REQUEST', async (requestId) => {
  const [items] = await pool.query(
    `SELECT pri.Quantity, p.ProductName, u.UnitName
       FROM purchaserequestitem pri
       JOIN products p ON p.ProductID = pri.ProductID
       LEFT JOIN productunits u ON u.Unit_id = pri.UnitOfMeasure
      WHERE pri.Request_id = ?`,
    [requestId]
  );
  if (items.length === 0) return;

  const [suppliers] = await pool.query(
    `SELECT SupplierID
       FROM supplier
      WHERE Status = 'Approved' AND IsActive = 1`
  );
  if (suppliers.length === 0) return;

  const rows = [];
  for (const item of items) {
    for (const s of suppliers) {
      rows.push([
        s.SupplierID,
        `New demand request: ${item.ProductName}`,
        `A store requested ${amount(item.Quantity, item.UnitName)} of ${item.ProductName}. Open Demand requests to send your quotation.`,
        'requests',
      ]);
    }
  }

  await pool.query(
    `INSERT INTO notifications (SupplierID, Title, Message, NotificationType)
     VALUES ?`,
    [rows]
  );
});

// ---------------------------------------------------------------------------
// Supplier sends a quote: every store with an open request in that demand hears about it
// ---------------------------------------------------------------------------
const notifyQuoteReceived = safely('QUOTE RECEIVED', async (demandId, supplierId) => {
  const [[quote]] = await pool.query(
    `SELECT q.UnitPrice, DATE_FORMAT(q.DeliveryDate, '%Y-%m-%d') AS DeliveryDate,
            sup.CompanyName, p.ProductName
       FROM supplierquotes q
       JOIN supplier sup ON sup.SupplierID = q.SupplierID
       JOIN aggregateddemand d ON d.Demand_id = q.Demand_id
       JOIN products p ON p.ProductID = d.ProductID
      WHERE q.Demand_id = ? AND q.SupplierID = ?`,
    [demandId, supplierId]
  );
  if (!quote) return;

  // Only requests that are still open can act on the quote
  const [stores] = await pool.query(
    `SELECT s.OwnerID, s.StoreID, s.StoreName
       FROM purchaserequestitem pri
       JOIN purchaserequest pr ON pr.RequestID = pri.Request_id
       JOIN stores s ON s.StoreID = pr.StoreID
      WHERE pri.Demand_id = ? AND pr.Status = 'Pending'
      GROUP BY s.OwnerID, s.StoreID, s.StoreName`,
    [demandId]
  );

  for (const s of stores) {
    const delivery = quote.DeliveryDate ? `, delivery by ${formatDate(quote.DeliveryDate)}` : '';
    await notifyOwner(s.OwnerID, 'supplierQuote', {
      title: `New quote: ${quote.ProductName}`,
      message: `${quote.CompanyName} quoted ${money(quote.UnitPrice)} per unit for ${quote.ProductName} (${s.StoreName})${delivery}. Open Procurement to compare quotes and accept one.`,
      type: 'quotes',
      storeId: s.StoreID,
      // Always shown in the app; email follows the owner's "New supplier quote" setting
      always: ['app'],
    });
  }
});

// ---------------------------------------------------------------------------
// Owner accepts a quote (order placed)
// ---------------------------------------------------------------------------
const notifyOrderPlaced = safely('ORDER PLACED', async (requestId) => {
  const [rows] = await pool.query(
    `SELECT s.OwnerID, s.StoreID, s.StoreName, pri.Quantity, pri.FulfillmentMethod, pri.DeliveryAddress,
            p.ProductName, u.UnitName, sup.CompanyName,
            DATE_FORMAT(q.DeliveryDate, '%Y-%m-%d') AS DueDate,
            DATE_FORMAT(q.CollectionReadyFrom, '%Y-%m-%d') AS CollectionReadyFrom
       FROM purchaserequest pr
       JOIN purchaserequestitem pri ON pri.Request_id = pr.RequestID
       JOIN stores s ON s.StoreID = pr.StoreID
       JOIN products p ON p.ProductID = pri.ProductID
       JOIN supplierquotes q ON q.QuoteID = pri.AcceptedQuote_id
       JOIN supplier sup ON sup.SupplierID = q.SupplierID
       LEFT JOIN productunits u ON u.Unit_id = pri.UnitOfMeasure
      WHERE pr.RequestID = ?`,
    [requestId]
  );

  for (const r of rows) {
    await notifyOwner(r.OwnerID, 'procurementUpdates', {
      title: `Quote accepted: ${r.ProductName}`,
      message: `You accepted ${r.CompanyName}'s quote for ${amount(r.Quantity, r.UnitName)} of ${r.ProductName} for ${r.StoreName}. ${fulfilmentText(r)}. The supplier will now confirm the order.`,
      type: 'orders',
      storeId: r.StoreID,
    });
  }
});

// ---------------------------------------------------------------------------
// Supplier moves the order: confirmed / declined / dispatched / delivered
// ---------------------------------------------------------------------------

// The stores whose requests were accepted onto this quote. Call this BEFORE the order is
// declined, because declining clears AcceptedQuote_id on those requests.
// conn is the connection of the order transaction.
const loadStoresOnQuote = async (conn, quoteId) => {
  if (!quoteId) return [];
  const [rows] = await conn.query(
    `SELECT s.OwnerID, s.StoreID, s.StoreName, pri.Quantity, pri.FulfillmentMethod,
            pri.DeliveryAddress, u.UnitName,
            DATE_FORMAT(q.CollectionReadyFrom, '%Y-%m-%d') AS CollectionReadyFrom
       FROM purchaserequestitem pri
       JOIN purchaserequest pr ON pr.RequestID = pri.Request_id
       JOIN stores s ON s.StoreID = pr.StoreID
       JOIN supplierquotes q ON q.QuoteID = pri.AcceptedQuote_id
       LEFT JOIN productunits u ON u.Unit_id = pri.UnitOfMeasure
      WHERE pri.AcceptedQuote_id = ?`,
    [quoteId]
  );
  return rows;
};

const describeStatus = (action, c) => {
  switch (action) {
    case 'accept':
      return {
        title: `Order confirmed: ${c.product}`,
        message: `${c.supplier} confirmed order ${c.ref} for ${c.store}: ${c.qty} of ${c.product}. ${c.fulfilment}.`,
      };
    case 'dispatch':
      return c.collection
        ? {
            title: `Ready for collection: ${c.product}`,
            message: `${c.supplier} marked order ${c.ref} (${c.qty} of ${c.product}) ready for collection for ${c.store}. ${c.fulfilment}.`,
          }
        : {
            title: `Order dispatched: ${c.product}`,
            message: `${c.supplier} dispatched order ${c.ref} (${c.qty} of ${c.product}) to ${c.store}. ${c.fulfilment}.`,
          };
    case 'deliver':
      return {
        title: c.collection ? `Order collected: ${c.product}` : `Order delivered: ${c.product}`,
        message: `${c.supplier} marked order ${c.ref} (${c.qty} of ${c.product}) as ${c.collection ? 'collected' : 'delivered'} for ${c.store}. Check the goods and record them as Stock in under Inventory.`,
      };
    case 'decline':
      return {
        title: `Order declined: ${c.product}`,
        message: `${c.supplier} could not fulfil order ${c.ref} (${c.qty} of ${c.product}) for ${c.store}. Your request is open again, so you can choose another quote.`,
      };
    default:
      return null;
  }
};

// stores comes from loadStoresOnQuote
const notifyOrderStatus = safely('ORDER STATUS', async ({ action, orderId, supplierId, product, dueDate, stores }) => {
  if (!stores || stores.length === 0) return;

  const [[supplier]] = await pool.query(
    'SELECT CompanyName FROM supplier WHERE SupplierID = ?',
    [supplierId]
  );

  for (const s of stores) {
    const collection = s.FulfillmentMethod === 'Collection';
    const text = describeStatus(action, {
      supplier: supplier ? supplier.CompanyName : 'Your supplier',
      ref: poRef(orderId),
      product: product || 'your order',
      store: s.StoreName,
      qty: amount(s.Quantity, s.UnitName),
      collection,
      fulfilment: fulfilmentText({ ...s, DueDate: dueDate }),
    });
    if (!text) continue;

    await notifyOwner(s.OwnerID, 'procurementUpdates', {
      ...text,
      type: 'orders',
      storeId: s.StoreID,
    });
  }
});

module.exports = {
  notifyRequestSubmitted,
  notifySuppliersOfRequest,
  notifyQuoteReceived,
  notifyOrderPlaced,
  loadStoresOnQuote,
  notifyOrderStatus,
};