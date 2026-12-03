const db = require('../config/db');

// Use after verifyToken + authorizeRole('SUPPLIER'). The status is read from
// the database on every request, so a suspension takes effect immediately.
module.exports = async (req, res, next) => {
  try {
    const [[row]] = await db.query(
      'SELECT Status, RegistrationNumber, IsActive FROM supplier WHERE SupplierID = ?',
      [req.user.id]
    );
    if (row && row.IsActive && row.RegistrationNumber && row.Status === 'Approved') {
      return next();
    }
    return res.status(403).json({
      message:
        row && row.Status === 'Suspended'
          ? 'Your account is suspended. Contact IIK.'
          : 'This is available after IIK approves your company.',
    });
  } catch (err) {
    console.error('SUPPLIER APPROVAL CHECK ERROR:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
};