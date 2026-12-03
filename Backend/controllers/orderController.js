const db = require('../config/db');

// action -> status change a supplier is allowed to make
const ACTIONS = {
  accept:   { from: 'Pending',    to: 'Accepted' },
  decline:  { from: 'Pending',    to: 'Declined' },
  dispatch: { from: 'Accepted',   to: 'Dispatched' },
  deliver:  { from: 'Dispatched', to: 'Delivered' },
};

// purchaseorders has no price or quantity, so they come from this supplier's
// quotation on the same demand.
const SELECT_ORDERS = `
  SELECT o.PurchaseOrderID, o.Demand_id, o.Status,
         DATE_FORMAT(o.DueDate, '%Y-%m-%d')   AS DueDate,
         DATE_FORMAT(o.CreatedAt, '%Y-%m-%d') AS OrderedOn,
         p.ProductName, d.UnitOfMeasure,
         q.QuoteID, q.UnitPrice, q.Quantity, q.MinimumOrder, q.TotalAmount
    FROM purchaseorders o
    LEFT JOIN aggregateddemand d ON d.Demand_id = o.Demand_id
    LEFT JOIN products p ON p.ProductID = d.ProductID
    LEFT JOIN supplierquotes q
           ON q.Demand_id = o.Demand_id AND q.SupplierID = o.SupplierID
   WHERE o.SupplierID = ?`;

const number = (value) => (value === null || value === undefined ? null : Number(value));

const toOrder = (r) => ({
  id: r.PurchaseOrderID,
  reference: `PO-${String(r.PurchaseOrderID).padStart(4, '0')}`,
  demandId: r.Demand_id,
  quoteId: r.QuoteID,
  product: r.ProductName || null,
  unit: r.UnitOfMeasure || null,
  quantity: number(r.Quantity),
  unitPrice: number(r.UnitPrice),
  minimumOrder: number(r.MinimumOrder),
  total: number(r.TotalAmount),
  dueDate: r.DueDate,
  orderedOn: r.OrderedOn,
  status: r.Status,
});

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
    return res.status(200).json({
      companyName: supplier ? supplier.CompanyName : '',
      orders: rows.map(toOrder),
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
    return res.status(200).json({ order: toOrder(row) });
  } catch (err) {
    console.error('SUPPLIER ORDER GET ERROR:', err);
    return res.status(500).json({ message: 'Could not load the order.' });
  }
};

// PATCH /api/supplier/orders/:id/:action
exports.updateStatus = async (req, res) => {
  try {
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

    const [result] = await db.query(
      `UPDATE purchaseorders SET Status = ?
        WHERE PurchaseOrderID = ? AND SupplierID = ? AND Status = ?`,
      [to, id, req.user.id, from]
    );
    if (result.affectedRows === 0) {
      return res.status(409).json({ message: `Only a ${from} order can be marked ${to}.` });
    }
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
    console.error('SUPPLIER ORDER UPDATE ERROR:', err);
    return res.status(500).json({ message: 'Could not update the order.' });
  }
};