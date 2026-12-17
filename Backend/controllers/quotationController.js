const db = require('../config/db');

const SELECT_QUOTES = `
  SELECT q.QuoteID, q.Demand_id, q.RequestID, q.UnitPrice, q.Quantity,
         q.MinimumOrder, q.TotalAmount, q.Status, q.Notes,
         DATE_FORMAT(q.QuoteDate, '%Y-%m-%d')    AS SubmittedOn,
         DATE_FORMAT(q.DeliveryDate, '%Y-%m-%d') AS DeliveryDate,
         d.TotalQuantity, d.UnitOfMeasure, p.ProductName, c.CategoryName
    FROM supplierquotes q
    LEFT JOIN aggregateddemand d ON d.Demand_id = q.Demand_id
    LEFT JOIN products p ON p.ProductID = d.ProductID
    LEFT JOIN category c ON c.CategoryID = p.CategoryID
   WHERE q.SupplierID = ?`;

// Older quotes may lack the new columns, so those values come back as null.
const toQuote = (r) => ({
  id: r.QuoteID,
  reference: `Q-${String(r.QuoteID).padStart(4, '0')}`,
  demandId: r.Demand_id,
  requestId: r.RequestID,
  product: r.ProductName || null,
  category: r.CategoryName || null,
  demandUnits: r.TotalQuantity,
  unit: r.UnitOfMeasure || null,
  unitPrice: r.UnitPrice === null ? null : Number(r.UnitPrice),
  quantity: r.Quantity,
  minimumOrder: r.MinimumOrder,
  total: Number(r.TotalAmount),
  deliveryDate: r.DeliveryDate,
  submittedOn: r.SubmittedOn,
  notes: r.Notes,
  status: r.Status,
});

// GET /api/supplier/quotations
exports.list = async (req, res) => {
  try {
    const [rows] = await db.query(
      `${SELECT_QUOTES} ORDER BY q.QuoteDate DESC, q.QuoteID DESC`,
      [req.user.id]
    );
    const [[supplier]] = await db.query(
      'SELECT CompanyName FROM supplier WHERE SupplierID = ?',
      [req.user.id]
    );
    return res.status(200).json({
      companyName: supplier ? supplier.CompanyName : '',
      quotations: rows.map(toQuote),
    });
  } catch (err) {
    console.error('SUPPLIER QUOTATIONS LIST ERROR:', err);
    return res.status(500).json({ message: 'Could not load your quotations.' });
  }
};

// GET /api/supplier/quotations/:id
exports.getOne = async (req, res) => {
  try {
    const [[row]] = await db.query(`${SELECT_QUOTES} AND q.QuoteID = ?`, [
      req.user.id,
      req.params.id,
    ]);
    if (!row) return res.status(404).json({ message: 'Quotation not found.' });
    return res.status(200).json({ quotation: toQuote(row) });
  } catch (err) {
    console.error('SUPPLIER QUOTATION GET ERROR:', err);
    return res.status(500).json({ message: 'Could not load the quotation.' });
  }
};

// PATCH /api/supplier/quotations/:id/withdraw  (only while still Pending)
exports.withdraw = async (req, res) => {
  try {
    const [result] = await db.query(
      `UPDATE supplierquotes SET Status = 'Withdrawn'
        WHERE QuoteID = ? AND SupplierID = ? AND Status = 'Pending'`,
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(409).json({ message: 'Only your pending quotations can be withdrawn.' });
    }
    return res.status(200).json({ message: 'Quotation withdrawn.', status: 'Withdrawn' });
  } catch (err) {
    console.error('SUPPLIER QUOTATION WITHDRAW ERROR:', err);
    return res.status(500).json({ message: 'Could not withdraw the quotation.' });
  }
};