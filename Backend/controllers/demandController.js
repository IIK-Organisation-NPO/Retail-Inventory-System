const db = require('../config/db');
const { notifyQuoteReceived } = require('../services/procurementOwnerNotifications');

// aggregateddemand.Status values that suppliers may quote on.
const OPEN_STATUSES = ['Open', 'Pending'];

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const isRealDate = (value) => {
  const text = String(value || '');
  const parsed = new Date(`${text}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().startsWith(text)
  );
};

// GET /api/supplier/demand-requests
// Every open request, plus this supplier's own quotation on it (never others').
// Each request lists the stores in it with their address and units. No contact details here.
exports.list = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT d.Demand_id, d.TotalQuantity, d.UnitOfMeasure,
              DATE_FORMAT(d.CreatedAt, '%Y-%m-%d') AS PostedOn,
              p.ProductName, c.CategoryName,
              q.QuoteID, q.UnitPrice, q.Quantity, q.MinimumOrder, q.TotalAmount,
              q.Status AS QuoteStatus,
              DATE_FORMAT(q.DeliveryDate, '%Y-%m-%d') AS DeliveryDate,
              q.CollectionAvailable, q.CollectionDepot,
              DATE_FORMAT(q.CollectionReadyFrom, '%Y-%m-%d') AS CollectionReadyFrom
         FROM aggregateddemand d
         JOIN products p ON p.ProductID = d.ProductID
         JOIN category c ON c.CategoryID = p.CategoryID
         LEFT JOIN supplierquotes q
                ON q.Demand_id = d.Demand_id AND q.SupplierID = ?
        WHERE (d.Status IN (?) AND d.TotalQuantity > 0) OR q.QuoteID IS NOT NULL
        ORDER BY d.CreatedAt DESC, d.Demand_id DESC`,
      [req.user.id, OPEN_STATUSES]
    );
    const [[supplier]] = await db.query(
      'SELECT CompanyName FROM supplier WHERE SupplierID = ?',
      [req.user.id]
    );

    // Which stores are in each demand, where they are and how many units each wants
    const demandIds = rows.map((r) => r.Demand_id);
    const storesByDemand = {};
    if (demandIds.length > 0) {
      const [storeRows] = await db.query(
        `SELECT pri.Demand_id, s.StoreID, s.StoreName, s.Address, s.Municipality, s.Province,
                SUM(pri.Quantity) AS Units
           FROM purchaserequestitem pri
           JOIN purchaserequest pr ON pr.RequestID = pri.Request_id
           JOIN stores s ON s.StoreID = pr.StoreID
          WHERE pri.Demand_id IN (?)
          GROUP BY pri.Demand_id, s.StoreID, s.StoreName, s.Address, s.Municipality, s.Province
          ORDER BY Units DESC, s.StoreName`,
        [demandIds]
      );
      storeRows.forEach((s) => {
        (storesByDemand[s.Demand_id] = storesByDemand[s.Demand_id] || []).push({
          id: s.StoreID,
          name: s.StoreName,
          address: [s.Address, s.Municipality, s.Province].filter(Boolean).join(', ') || 'Address not recorded',
          units: Number(s.Units),
        });
      });
    }

    return res.status(200).json({
      companyName: supplier ? supplier.CompanyName : '',
      requests: rows.map((r) => {
        const storeList = storesByDemand[r.Demand_id] || [];
        return {
          id: r.Demand_id,
          product: r.ProductName,
          category: r.CategoryName,
          units: r.TotalQuantity,
          unit: r.UnitOfMeasure,
          postedOn: r.PostedOn,
          stores: storeList.length,
          storeList,
          quote: r.QuoteID
            ? {
                id: r.QuoteID,
                unitPrice: Number(r.UnitPrice),
                quantity: r.Quantity,
                minimumOrder: r.MinimumOrder,
                deliveryDate: r.DeliveryDate,
                total: Number(r.TotalAmount),
                status: r.QuoteStatus,
                collectionDepot: r.CollectionAvailable ? r.CollectionDepot : null,
                collectionReadyFrom: r.CollectionAvailable ? r.CollectionReadyFrom : null,
              }
            : null,
        };
      }),
    });
  } catch (err) {
    console.error('SUPPLIER DEMAND LIST ERROR:', err);
    return res.status(500).json({ message: 'Could not load demand requests.' });
  }
};

const validateQuote = (body, available) => {
  const errors = {};
  const unitPrice = Number(body.unitPrice);
  const quantity = Number(body.quantity);
  const minimumOrder = Number(body.minimumOrder);
  const deliveryDate = String(body.deliveryDate || '');
  const notes = String(body.notes || '').trim();
  const collectionAvailable = body.collectionAvailable === true;
  const collectionDepot = String(body.collectionDepot || '').trim();
  const collectionReadyFrom = String(body.collectionReadyFrom || '');

  if (!(unitPrice >= 0.01)) errors.unitPrice = 'Enter a unit price above zero.';
  else if (Math.abs(unitPrice * 100 - Math.round(unitPrice * 100)) > 1e-6) {
    errors.unitPrice = 'Use no more than 2 decimal places.';
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > available) {
    errors.quantity = `Enter a whole number from 1 to ${available}.`;
  }
  if (!Number.isInteger(minimumOrder) || minimumOrder < 1 || minimumOrder > quantity) {
    errors.minimumOrder = 'Enter a whole number no larger than your quantity.';
  }
  if (!isRealDate(deliveryDate) || deliveryDate <= today()) {
    errors.deliveryDate = 'Choose a delivery date after today.';
  }

  if (collectionAvailable) {
    if (!collectionDepot) errors.collectionDepot = 'Choose a collection depot.';
    else if (collectionDepot.length > 100) errors.collectionDepot = 'Depot must be 100 characters or fewer.';
    if (!isRealDate(collectionReadyFrom) || collectionReadyFrom < today()) {
      errors.collectionReadyFrom = 'Choose a date from today onward.';
    }
  }

  if (body.confirmed !== true) errors.confirmed = 'Confirm that you can supply this quantity.';
  if (notes.length > 500) errors.notes = 'Notes must be 500 characters or fewer.';

  const total = Math.round(unitPrice * quantity * 100) / 100;
  if (total > 99999999.99) errors.unitPrice = 'The total is too large.';

  return {
    errors,
    quote: {
      unitPrice, quantity, minimumOrder, deliveryDate, notes: notes || null, total,
      collectionAvailable: collectionAvailable ? 1 : 0,
      collectionDepot: collectionAvailable ? collectionDepot : null,
      collectionReadyFrom: collectionAvailable ? collectionReadyFrom : null,
    },
  };
};

// POST /api/supplier/demand-requests/:id/quotes
exports.submitQuote = async (req, res) => {
  try {
    const [[demand]] = await db.query(
      `SELECT d.Demand_id, d.TotalQuantity, p.ProductName
         FROM aggregateddemand d
         JOIN products p ON p.ProductID = d.ProductID
        WHERE d.Demand_id = ? AND d.Status IN (?)`,
      [req.params.id, OPEN_STATUSES]
    );
    if (!demand) return res.status(404).json({ message: 'This request is no longer open.' });

    const { errors, quote } = validateQuote(req.body || {}, demand.TotalQuantity);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: 'Validation failed.', errors });
    }

    const [result] = await db.query(
      `INSERT INTO supplierquotes
         (SupplierID, Demand_id, UnitPrice, Quantity, MinimumOrder, DeliveryDate, Notes, TotalAmount,
          CollectionAvailable, CollectionDepot, CollectionReadyFrom)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, demand.Demand_id, quote.unitPrice, quote.quantity,
        quote.minimumOrder, quote.deliveryDate, quote.notes, quote.total,
        quote.collectionAvailable, quote.collectionDepot, quote.collectionReadyFrom]
    );

    // A failed notification must not undo a saved quotation.
    try {
      await db.query(
        `INSERT INTO notifications (SupplierID, Title, Message, NotificationType)
         VALUES (?, ?, ?, 'quotes')`,
        [req.user.id, 'Quotation submitted',
          `Your quotation for ${demand.ProductName} was submitted.`]
      );
    } catch (noteErr) {
      console.error('SUPPLIER QUOTE NOTIFICATION ERROR:', noteErr);
    }

    // Tell every store owner with an open request on this demand that a quote arrived.
    // It never blocks or undoes the quotation.
    notifyQuoteReceived(demand.Demand_id, req.user.id);

    return res.status(201).json({ message: 'Quotation submitted.', quoteId: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'You have already quoted on this request.' });
    }
    console.error('SUPPLIER SUBMIT QUOTE ERROR:', err);
    return res.status(500).json({ message: 'Could not submit your quotation.' });
  }
};