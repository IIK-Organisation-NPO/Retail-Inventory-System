const db = require('../config/db');
const cipcService = require('../services/cipcService');

const STATUSES = ['Pending', 'Approved', 'Suspended', 'Rejected'];

const COLUMNS = `SupplierID, CompanyName, Name, Surname, Email, MobileNumber,
  RegistrationNumber, CompanyType, RegistrationDate, CipcStatus,
  RegisteredAddress, ContactPerson, ContactMobile, ContactEmail,
  Website, BusinessAddress, PostalAddress, Province,
  CategoriesJSON, DeliveryAreasJSON, HistoryJSON, LogoUrl, Status, CreatedAt`;

const toArray = (value) => {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const toSupplier = ({ CategoriesJSON, DeliveryAreasJSON, HistoryJSON, ...row }) => ({
  ...row,
  categories: toArray(CategoriesJSON),
  deliveryAreas: toArray(DeliveryAreasJSON),
  history: toArray(HistoryJSON),
});

// GET /api/admin/suppliers?status=Pending
// Only suppliers who submitted a CIPC number are listed.
exports.listSuppliers = async (req, res) => {
  try {
    const { status } = req.query;
    if (status && !STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid status filter.' });
    }

    const [rows] = await db.query(
      `SELECT ${COLUMNS} FROM supplier
        WHERE RegistrationNumber IS NOT NULL ${status ? 'AND Status = ?' : ''}
        ORDER BY SupplierID DESC`,
      status ? [status] : []
    );

    const [totals] = await db.query(
      `SELECT Status, COUNT(*) AS total FROM supplier
        WHERE RegistrationNumber IS NOT NULL GROUP BY Status`
    );
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    totals.forEach((t) => { counts[t.Status] = Number(t.total); });

    return res.status(200).json({ suppliers: rows.map(toSupplier), counts });
  } catch (err) {
    console.error('ADMIN LIST SUPPLIERS ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// GET /api/admin/suppliers/:id
exports.getSupplier = async (req, res) => {
  try {
    const [[row]] = await db.query(
      `SELECT ${COLUMNS} FROM supplier
        WHERE SupplierID = ? AND RegistrationNumber IS NOT NULL`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ message: 'Supplier not found.' });
    let cipcName = null;
    try {
      const company = await cipcService.lookupCompany(row.RegistrationNumber);
      cipcName = company ? company.companyName : null;
    } catch (lookupErr) {
      console.error('ADMIN CIPC LOOKUP ERROR:', lookupErr);
      cipcName = 'Could not check CIPC';
    }
    return res.status(200).json({ supplier: { ...toSupplier(row), cipcName } });
  } catch (err) {
    console.error('ADMIN GET SUPPLIER ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

// Changes the status and records who did it, when and why in HistoryJSON.
const changeStatus = ({ from, to, needsReason, message }) => async (req, res) => {
  try {
    const reason = String((req.body && req.body.reason) || '').trim();
    if (needsReason && !reason) {
      return res.status(400).json({
        message: 'Enter a reason.',
        errors: { reason: 'Enter a reason.' },
      });
    }
    if (reason.length > 255) {
      return res.status(400).json({
        message: 'Reason must be 255 characters or fewer.',
        errors: { reason: 'Reason must be 255 characters or fewer.' },
      });
    }

    const [result] = await db.query(
      `UPDATE supplier
          SET Status = ?,
              HistoryJSON = JSON_ARRAY_APPEND(
                COALESCE(HistoryJSON, JSON_ARRAY()), '$',
                JSON_OBJECT('action', ?, 'reason', ?, 'adminId', ?, 'at', ?))
        WHERE SupplierID = ? AND Status = ? AND RegistrationNumber IS NOT NULL`,
      [to, to, reason || null, req.user.id, new Date().toISOString(), req.params.id, from]
    );

    if (result.affectedRows === 0) {
      return res.status(409).json({ message: `Supplier not found or not ${from}.` });
    }
    return res.status(200).json({ message, status: to });
  } catch (err) {
    console.error(`ADMIN SUPPLIER ${to.toUpperCase()} ERROR:`, err);
    return res.status(500).json({ message: 'Server error.' });
  }
};

exports.approveSupplier = changeStatus({ from: 'Pending', to: 'Approved', message: 'Supplier approved.' });
exports.rejectSupplier = changeStatus({ from: 'Pending', to: 'Rejected', needsReason: true, message: 'Supplier rejected.' });
exports.suspendSupplier = changeStatus({ from: 'Approved', to: 'Suspended', needsReason: true, message: 'Supplier suspended.' });
exports.reinstateSupplier = changeStatus({ from: 'Suspended', to: 'Approved', message: 'Supplier reinstated.' });