const db = require('../config/db');

// aggregateddemand.Status values that suppliers may quote on.
const OPEN_STATUSES = ['Open', 'Pending'];

// GET /api/supplier/demand-requests
// Every open request, plus this supplier's own quotation on it (never others').
exports.list = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT d.Demand_id, d.TotalQuantity, d.UnitOfMeasure,
              DATE_FORMAT(d.CreatedAt, '%Y-%m-%d') AS PostedOn,
              p.ProductName, c.CategoryName,
              q.QuoteID, q.UnitPrice, q.Quantity, q.MinimumOrder, q.TotalAmount,
              q.Status AS QuoteStatus,
              DATE_FORMAT(q.DeliveryDate, '%Y-%m-%d') AS DeliveryDate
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

    return res.status(200).json({
      companyName: supplier ? supplier.CompanyName : '',
      requests: rows.map((r) => ({
        id: r.Demand_id,
        product: r.ProductName,
        category: r.CategoryName,
        units: r.TotalQuantity,
        unit: r.UnitOfMeasure,
        postedOn: r.PostedOn,
        quote: r.QuoteID
          ? {
              id: r.QuoteID,
              unitPrice: Number(r.UnitPrice),
              quantity: r.Quantity,
              minimumOrder: r.MinimumOrder,
              deliveryDate: r.DeliveryDate,
              total: Number(r.TotalAmount),
              status: r.QuoteStatus,
            }
          : null,
      })),
    });
  } catch (err) {
    console.error('SUPPLIER DEMAND LIST ERROR:', err);
    return res.status(500).json({ message: 'Could not load demand requests.' });
  }
};

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const validateQuote = (body, available) => {
  const errors = {};
  const unitPrice = Number(body.unitPrice);
  const quantity = Number(body.quantity);
  const minimumOrder = Number(body.minimumOrder);
  const deliveryDate = String(body.deliveryDate || '');
  const notes = String(body.notes || '').trim();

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
  const parsed = new Date(`${deliveryDate}T00:00:00Z`);
  const realDate =
    /^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().startsWith(deliveryDate);
  if (!realDate || deliveryDate <= today()) {
    errors.deliveryDate = 'Choose a delivery date after today.';
  }
  if (body.confirmed !== true) errors.confirmed = 'Confirm that you can supply this quantity.';
  if (notes.length > 500) errors.notes = 'Notes must be 500 characters or fewer.';

  const total = Math.round(unitPrice * quantity * 100) / 100;
  if (total > 99999999.99) errors.unitPrice = 'The total is too large.';

  return { errors, quote: { unitPrice, quantity, minimumOrder, deliveryDate, notes: notes || null, total } };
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
         (SupplierID, Demand_id, UnitPrice, Quantity, MinimumOrder, DeliveryDate, Notes, TotalAmount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, demand.Demand_id, quote.unitPrice, quote.quantity,
        quote.minimumOrder, quote.deliveryDate, quote.notes, quote.total]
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

    return res.status(201).json({ message: 'Quotation submitted.', quoteId: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'You have already quoted on this request.' });
    }
    console.error('SUPPLIER SUBMIT QUOTE ERROR:', err);
    return res.status(500).json({ message: 'Could not submit your quotation.' });
  }
};